const express = require('express');
const multer = require('multer');
const mongoose = require('mongoose');
const crypto = require('crypto');

const MailAccount = require('../models/MailAccount');
const { encrypt } = require('../lib/mailCrypto');
const graph = require('../services/mail/graphProvider');
const { ImapProvider, testConnection, PRESETS } = require('../services/mail/imapProvider');

const router = express.Router();

const MAX_FILE_BYTES = 150 * 1024 * 1024;
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_BYTES, files: 25 }
});

const SAFE_INLINE_TYPES = new Set([
    'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp', 'application/pdf', 'text/plain'
]);

const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(err => {
    console.error('Mail error:', err.message);
    if (res.headersSent) return;
    const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 502;
    res.status(status).json({ error: err.message || 'Mail request failed' });
});

function publicAccount(a) {
    return {
        id: String(a._id),
        label: a.label || a.email,
        email: a.email,
        type: a.type,
        isDefault: !!a.isDefault,
        signature: a.signature || '',
        lastError: a.lastError || null
    };
}

function providerFor(account) {
    return account.type === 'graph' ? new graph.GraphProvider(account) : new ImapProvider(account);
}

function parseAddresses(value) {
    if (Array.isArray(value)) value = value.join(',');
    const out = [];
    const re = /(?:"([^"]*)"|([^,;<]*?))\s*<([^>]+)>|([^\s,;<>]+@[^\s,;<>]+)/g;
    let m;
    while ((m = re.exec(String(value || ''))) !== null) {
        const address = (m[3] || m[4] || '').trim();
        const name = (m[1] || m[2] || '').trim();
        out.push({ name, address });
    }
    return out;
}

async function loadAccount(req, res, next) {
    const id = req.params.acct;
    if (!mongoose.isValidObjectId(id)) return res.status(404).json({ error: 'Account not found' });
    const account = await MailAccount.findOne({ _id: id, user: req.user._id });
    if (!account) return res.status(404).json({ error: 'Account not found' });
    req.account = account;
    req.provider = providerFor(account);
    next();
}

// ---------- Pages ----------

router.get('/', (req, res) => {
    res.render('mail/index', { title: 'Mail', user: req.user });
});

router.get('/accounts', (req, res) => {
    res.render('mail/accounts', {
        title: 'Mail Accounts',
        user: req.user,
        graphConfigured: graph.isConfigured(),
        redirectUri: graph.config().redirectUri,
        presets: PRESETS,
        notice: req.query.notice || '',
        error: req.query.error || ''
    });
});

// ---------- Microsoft OAuth ----------

router.get('/oauth/connect', (req, res) => {
    if (!graph.isConfigured()) return res.redirect('/mail/accounts?error=' + encodeURIComponent('Microsoft sign-in is not configured yet (MS_CLIENT_ID / MS_CLIENT_SECRET missing).'));
    const state = crypto.randomBytes(24).toString('base64url');
    const pkce = graph.createPkce();
    req.session.mailOAuth = { state, verifier: pkce.verifier, at: Date.now() };
    req.session.save(() => res.redirect(graph.buildAuthUrl(state, pkce.challenge)));
});

router.get('/oauth/callback', wrap(async (req, res) => {
    const pending = req.session.mailOAuth;
    delete req.session.mailOAuth;
    const fail = msg => res.redirect('/mail/accounts?error=' + encodeURIComponent(msg));

    if (req.query.error) return fail(req.query.error_description || req.query.error);
    if (!pending || pending.state !== req.query.state || Date.now() - pending.at > 15 * 60 * 1000) {
        return fail('Sign-in session expired or was invalid. Please try connecting again.');
    }

    const tokens = await graph.exchangeCode(req.query.code, pending.verifier);
    const profile = await graph.fetchProfile(tokens.access_token);
    if (!profile.email) return fail('Could not read the email address of that Microsoft account.');

    let account = await MailAccount.findOne({ user: req.user._id, email: profile.email, type: 'graph' });
    if (!account) {
        const hasAny = await MailAccount.exists({ user: req.user._id });
        account = new MailAccount({
            user: req.user._id,
            email: profile.email,
            type: 'graph',
            label: profile.displayName || profile.email,
            isDefault: !hasAny
        });
    }
    account.graph = { ...(account.graph?.toObject?.() || {}), displayName: profile.displayName };
    graph.applyTokens(account, tokens);
    account.lastError = undefined;
    await account.save();
    res.redirect('/mail?account=' + account._id);
}));

// ---------- Account management ----------

router.get('/api/accounts', wrap(async (req, res) => {
    const accounts = await MailAccount.find({ user: req.user._id }).sort({ isDefault: -1, createdAt: 1 });
    res.json({ accounts: accounts.map(publicAccount), graphConfigured: graph.isConfigured() });
}));

router.post('/accounts/imap', wrap(async (req, res) => {
    const b = req.body || {};
    const email = String(b.email || '').trim().toLowerCase();
    const password = String(b.password || '');
    const preset = PRESETS[b.provider] || PRESETS.custom;
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (!password) return res.status(400).json({ error: 'Password (or app password) is required.' });

    const imap = {
        host: String(b.imapHost || preset.imap.host || '').trim(),
        port: parseInt(b.imapPort, 10) || preset.imap.port,
        secure: b.imapSecure === undefined ? preset.imap.secure : (b.imapSecure === true || b.imapSecure === 'true'),
        username: String(b.username || email).trim()
    };
    const smtp = {
        host: String(b.smtpHost || preset.smtp.host || '').trim(),
        port: parseInt(b.smtpPort, 10) || preset.smtp.port,
        secure: b.smtpSecure === undefined ? preset.smtp.secure : (b.smtpSecure === true || b.smtpSecure === 'true'),
        username: String(b.username || email).trim()
    };
    if (!imap.host || !smtp.host) return res.status(400).json({ error: 'IMAP and SMTP server names are required.' });

    try {
        await testConnection({ imap, smtp, password });
    } catch (err) {
        return res.status(400).json({ error: `Could not sign in: ${err.message}. For Outlook.com/Microsoft 365, basic passwords are usually blocked: use an app password, or use "Sign in with Microsoft" instead.` });
    }

    const hasAny = await MailAccount.exists({ user: req.user._id });
    const passwordEnc = encrypt(password);
    let account = await MailAccount.findOne({ user: req.user._id, email, type: 'imap' });
    if (!account) {
        account = new MailAccount({ user: req.user._id, email, type: 'imap', isDefault: !hasAny });
    }
    account.label = String(b.label || '').trim() || email;
    account.imap = { ...imap, passwordEnc };
    account.smtp = { ...smtp, passwordEnc };
    account.saveToSent = b.saveToSent === undefined ? preset.saveToSent : (b.saveToSent === true || b.saveToSent === 'true');
    account.lastError = undefined;
    await account.save();
    res.json({ account: publicAccount(account) });
}));

router.post('/accounts/:acct/default', wrap(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.acct)) return res.status(404).json({ error: 'Account not found' });
    const account = await MailAccount.findOne({ _id: req.params.acct, user: req.user._id });
    if (!account) return res.status(404).json({ error: 'Account not found' });
    await MailAccount.updateMany({ user: req.user._id }, { isDefault: false });
    account.isDefault = true;
    await account.save();
    res.json({ ok: true });
}));

router.post('/accounts/:acct/signature', wrap(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.acct)) return res.status(404).json({ error: 'Account not found' });
    const account = await MailAccount.findOne({ _id: req.params.acct, user: req.user._id });
    if (!account) return res.status(404).json({ error: 'Account not found' });
    account.signature = String(req.body.signature || '')
        .replace(/<\s*(script|iframe|object|embed)[\s\S]*?(<\/\s*\1\s*>|$)/gi, '')
        .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
        .replace(/javascript:/gi, '')
        .slice(0, 20000);
    await account.save();
    res.json({ ok: true });
}));

router.post('/accounts/:acct/delete', wrap(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.acct)) return res.status(404).json({ error: 'Account not found' });
    const removed = await MailAccount.findOneAndDelete({ _id: req.params.acct, user: req.user._id });
    if (!removed) return res.status(404).json({ error: 'Account not found' });
    if (removed.isDefault) {
        const next = await MailAccount.findOne({ user: req.user._id }).sort({ createdAt: 1 });
        if (next) { next.isDefault = true; await next.save(); }
    }
    res.json({ ok: true });
}));

// ---------- Mail API ----------

router.get('/api/:acct/folders', loadAccount, wrap(async (req, res) => {
    res.json({ folders: await req.provider.listFolders() });
}));

router.get('/api/:acct/messages', loadAccount, wrap(async (req, res) => {
    const q = req.query;
    const result = await req.provider.listMessages({
        folder: q.folder || undefined,
        page: Math.max(parseInt(q.page, 10) || 0, 0),
        pageSize: Math.min(Math.max(parseInt(q.pageSize, 10) || 30, 5), 100),
        query: (q.q || '').trim().slice(0, 200) || undefined,
        unreadOnly: q.unread === '1',
        attachmentsOnly: q.attachments === '1'
    });
    res.json(result);
}));

router.get('/api/:acct/message', loadAccount, wrap(async (req, res) => {
    const { id, folder } = req.query;
    if (!id) return res.status(400).json({ error: 'Message id required' });
    const message = await req.provider.getMessage(id, folder);
    if (req.query.markRead === '1' && !message.isRead) {
        req.provider.setRead([id], true, folder || message.folder).catch(err => console.warn('Mail: mark read failed:', err.message));
        message.isRead = true;
    }
    res.json({ message });
}));

router.get('/api/:acct/attachment', loadAccount, wrap(async (req, res) => {
    const { id, att, folder } = req.query;
    if (!id || att === undefined) return res.status(400).json({ error: 'Message and attachment ids required' });
    const file = await req.provider.getAttachmentStream(id, att, folder);

    const type = String(file.contentType || 'application/octet-stream').split(';')[0].trim().toLowerCase();
    const inline = req.query.inline === '1' && SAFE_INLINE_TYPES.has(type);
    const safeName = String(file.name || 'attachment').replace(/[\r\n"]/g, '_');

    res.setHeader('Content-Type', inline ? type : (SAFE_INLINE_TYPES.has(type) ? type : 'application/octet-stream'));
    res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${safeName.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(file.name || 'attachment')}`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');

    file.stream.on('error', err => {
        console.error('Mail attachment stream error:', err.message);
        res.destroy(err);
    });
    file.stream.pipe(res);
}));

router.post('/api/:acct/send', loadAccount, upload.array('files', 25), wrap(async (req, res) => {
    const b = req.body || {};
    const to = parseAddresses(b.to);
    const cc = parseAddresses(b.cc);
    const bcc = parseAddresses(b.bcc);
    const all = [...to, ...cc, ...bcc];
    if (!all.length) return res.status(400).json({ error: 'Add at least one recipient.' });
    const bad = all.find(a => !EMAIL_RE.test(a.address));
    if (bad) return res.status(400).json({ error: `"${bad.address}" is not a valid email address.` });

    const mode = ['new', 'reply', 'replyAll', 'forward'].includes(b.mode) ? b.mode : 'new';
    if (mode !== 'new' && !b.referenceId) return res.status(400).json({ error: 'Original message is required for replies and forwards.' });

    const subject = String(b.subject || '').replace(/[\r\n]+/g, ' ').trim();
    const files = (req.files || []).map(f => ({
        filename: Buffer.from(f.originalname, 'latin1').toString('utf8'),
        contentType: f.mimetype,
        buffer: f.buffer
    }));

    await req.provider.send({
        to, cc, bcc,
        subject,
        html: String(b.html || ''),
        attachments: files,
        mode,
        referenceId: b.referenceId,
        referenceFolder: b.referenceFolder || undefined
    });
    res.json({ ok: true });
}));

router.post('/api/:acct/action', loadAccount, wrap(async (req, res) => {
    const { action, folder, dest, trash, permanent } = req.body || {};
    const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).map(String).slice(0, 200);
    if (!ids.length) return res.status(400).json({ error: 'No messages selected.' });
    const p = req.provider;

    switch (action) {
        case 'read': await p.setRead(ids, true, folder); break;
        case 'unread': await p.setRead(ids, false, folder); break;
        case 'flag': await p.setFlag(ids, true, folder); break;
        case 'unflag': await p.setFlag(ids, false, folder); break;
        case 'move':
            if (!dest) return res.status(400).json({ error: 'Destination folder required.' });
            await p.move(ids, dest, folder);
            break;
        case 'delete':
            await p.remove(ids, folder, { permanent: !!permanent, trashFolder: trash });
            break;
        default:
            return res.status(400).json({ error: 'Unknown action.' });
    }
    res.json({ ok: true });
}));

router.get('/api/:acct/contacts', loadAccount, wrap(async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (q.length < 2 || !req.provider.searchContacts) return res.json({ contacts: [] });
    res.json({ contacts: await req.provider.searchContacts(q) });
}));

router.get('/api/:acct/agenda', loadAccount, wrap(async (req, res) => {
    if (!req.provider.agenda) return res.json({ events: [], supported: false });
    res.json({ events: await req.provider.agenda(14), supported: true });
}));

module.exports = router;
