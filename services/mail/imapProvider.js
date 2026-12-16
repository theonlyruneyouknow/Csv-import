const Imap = require('imap');
const nodemailer = require('nodemailer');
const MailComposer = require('nodemailer/lib/mail-composer');
const { simpleParser } = require('mailparser');
const { Readable } = require('stream');
const { decrypt } = require('../../lib/mailCrypto');

const TIMEOUT = 20000;
const SCAN_LIMIT = 300;

const PRESETS = {
    outlook: { imap: { host: 'outlook.office365.com', port: 993, secure: true }, smtp: { host: 'smtp.office365.com', port: 587, secure: false }, saveToSent: false },
    gmail: { imap: { host: 'imap.gmail.com', port: 993, secure: true }, smtp: { host: 'smtp.gmail.com', port: 465, secure: true }, saveToSent: false },
    yahoo: { imap: { host: 'imap.mail.yahoo.com', port: 993, secure: true }, smtp: { host: 'smtp.mail.yahoo.com', port: 465, secure: true }, saveToSent: false },
    icloud: { imap: { host: 'imap.mail.me.com', port: 993, secure: true }, smtp: { host: 'smtp.mail.me.com', port: 587, secure: false }, saveToSent: true },
    custom: { imap: { port: 993, secure: true }, smtp: { port: 587, secure: false }, saveToSent: true }
};

function imapOptions(cfg, password) {
    return {
        user: cfg.username,
        password,
        host: cfg.host,
        port: cfg.port || 993,
        tls: cfg.secure !== false,
        tlsOptions: { servername: cfg.host },
        authTimeout: TIMEOUT,
        connTimeout: TIMEOUT,
        keepalive: false
    };
}

function connect(options) {
    return new Promise((resolve, reject) => {
        const imap = new Imap(options);
        let ready = false;
        imap.once('ready', () => { ready = true; resolve(imap); });
        imap.on('error', err => { if (!ready) reject(err); });
        imap.connect();
    });
}

async function withImap(cfg, password, fn) {
    const imap = await connect(imapOptions(cfg, password));
    try {
        return await fn(imap);
    } finally {
        try { imap.end(); } catch (e) { /* already closed */ }
    }
}

const call = (imap, method, ...args) => new Promise((resolve, reject) => {
    imap[method](...args, (err, result) => (err ? reject(err) : resolve(result)));
});

const openBox = (imap, name, readOnly = true) => call(imap, 'openBox', name, readOnly);

function fetchMessages(imap, uids, options) {
    return new Promise((resolve, reject) => {
        if (!uids.length) return resolve([]);
        const out = [];
        const f = imap.fetch(uids, options);
        f.on('message', msg => {
            const item = { chunks: [] };
            msg.on('body', stream => {
                const parts = [];
                stream.on('data', d => parts.push(d));
                stream.once('end', () => item.chunks.push(Buffer.concat(parts)));
            });
            msg.once('attributes', attrs => { item.attrs = attrs; });
            msg.once('end', () => out.push(item));
        });
        f.once('error', reject);
        f.once('end', () => resolve(out));
    });
}

function structHasAttachment(struct) {
    const walk = parts => parts.some(p => {
        if (Array.isArray(p)) return walk(p);
        return String(p.disposition?.type || '').toLowerCase() === 'attachment';
    });
    return Array.isArray(struct) ? walk(struct) : false;
}

function addr(list) {
    return (list?.value || []).map(a => ({ name: a.name || '', address: a.address || '' }));
}

function folderRole(attribs, name) {
    const a = (attribs || []).map(x => x.toLowerCase());
    if (name.toUpperCase() === 'INBOX') return 'inbox';
    if (a.includes('\\sent')) return 'sentitems';
    if (a.includes('\\trash')) return 'deleteditems';
    if (a.includes('\\drafts')) return 'drafts';
    if (a.includes('\\junk')) return 'junkemail';
    if (a.includes('\\archive') || a.includes('\\all')) return 'archive';
    const n = name.toLowerCase();
    if (/^(sent( items| mail| messages)?)$/.test(n)) return 'sentitems';
    if (/^(trash|deleted( items| messages)?)$/.test(n)) return 'deleteditems';
    if (/^drafts?$/.test(n)) return 'drafts';
    if (/^(junk|spam)( e-?mail)?$/.test(n)) return 'junkemail';
    if (/^archive$/.test(n)) return 'archive';
    return null;
}

function flattenBoxes(boxes, prefix = '', depth = 0, out = []) {
    for (const [name, box] of Object.entries(boxes)) {
        const delimiter = box.delimiter || '/';
        const path = prefix ? `${prefix}${delimiter}${name}` : name;
        const selectable = !(box.attribs || []).some(a => a.toLowerCase() === '\\noselect');
        if (selectable) out.push({ id: path, name, role: folderRole(box.attribs, name), depth, attribs: box.attribs });
        if (box.children) flattenBoxes(box.children, path + '', depth + 1, out);
    }
    return out;
}

function quoteBlock(original) {
    const when = original.date ? new Date(original.date).toLocaleString() : '';
    const who = original.from?.name ? `${original.from.name} &lt;${original.from.address}&gt;` : (original.from?.address || '');
    const body = original.bodyHtml || `<pre>${(original.bodyText || '').replace(/</g, '&lt;')}</pre>`;
    return `<br><div style="border-left:2px solid #ccc;margin-left:4px;padding-left:10px;color:#555">On ${when}, ${who} wrote:<br>${body}</div>`;
}

class ImapProvider {
    constructor(account) {
        this.account = account;
        this.password = decrypt(account.imap?.passwordEnc);
    }

    run(fn) {
        return withImap(this.account.imap, this.password, fn);
    }

    async listFolders() {
        return this.run(async imap => {
            const boxes = await call(imap, 'getBoxes');
            const folders = flattenBoxes(boxes);
            for (const f of folders) {
                try {
                    const s = await call(imap, 'status', f.id);
                    f.total = s.messages?.total || 0;
                    f.unread = s.messages?.unseen || 0;
                } catch (e) {
                    f.total = 0;
                    f.unread = 0;
                }
                delete f.attribs;
            }
            return folders;
        });
    }

    async listMessages({ folder = 'INBOX', page = 0, pageSize = 30, query, unreadOnly, attachmentsOnly }) {
        return this.run(async imap => {
            await openBox(imap, folder, true);
            const criteria = [];
            if (unreadOnly) criteria.push('UNSEEN');
            if (query) {
                criteria.push(['OR', ['OR', ['SUBJECT', query], ['FROM', query]], ['BODY', query]]);
            }
            if (!criteria.length) criteria.push('ALL');

            const uids = (await call(imap, 'search', criteria)).sort((a, b) => b - a);
            const options = { bodies: 'HEADER', struct: true };

            let rows;
            let hasMore;
            if (attachmentsOnly) {
                rows = [];
                const window = uids.slice(0, SCAN_LIMIT);
                for (let i = 0; i < window.length && rows.length < pageSize; i += 100) {
                    const fetched = await fetchMessages(imap, window.slice(i, i + 100), options);
                    rows.push(...fetched.filter(m => structHasAttachment(m.attrs.struct)));
                }
                rows = rows.slice(0, pageSize);
                hasMore = false;
            } else {
                const slice = uids.slice(page * pageSize, page * pageSize + pageSize);
                hasMore = uids.length > (page + 1) * pageSize;
                rows = await fetchMessages(imap, slice, options);
            }

            rows.sort((a, b) => b.attrs.uid - a.attrs.uid);
            const messages = [];
            for (const r of rows) {
                const parsed = await simpleParser(r.chunks[0] || Buffer.alloc(0));
                messages.push({
                    id: String(r.attrs.uid),
                    folder,
                    subject: parsed.subject || '(no subject)',
                    from: addr(parsed.from)[0] || { name: '', address: '' },
                    to: addr(parsed.to),
                    date: (parsed.date || r.attrs.date || new Date()).toISOString(),
                    preview: '',
                    isRead: r.attrs.flags.includes('\\Seen'),
                    hasAttachments: structHasAttachment(r.attrs.struct),
                    isFlagged: r.attrs.flags.includes('\\Flagged')
                });
            }
            return { messages, hasMore };
        });
    }

    async fetchParsed(imap, folder, uid) {
        await openBox(imap, folder, true);
        const rows = await fetchMessages(imap, [Number(uid)], { bodies: '' });
        if (!rows.length) throw new Error('Message not found. It may have been moved or deleted.');
        const parsed = await simpleParser(rows[0].chunks[0]);
        return { parsed, flags: rows[0].attrs.flags };
    }

    normalize(parsed, flags, folder, uid) {
        const attachments = parsed.attachments.map((a, i) => ({
            id: String(i),
            name: a.filename || `attachment-${i + 1}`,
            contentType: a.contentType,
            size: a.size,
            isInline: a.contentDisposition === 'inline' && !!a.cid,
            contentId: a.cid ? String(a.cid).replace(/^<|>$/g, '') : null
        }));
        return {
            id: String(uid),
            folder,
            subject: parsed.subject || '(no subject)',
            from: addr(parsed.from)[0] || { name: '', address: '' },
            to: addr(parsed.to),
            cc: addr(parsed.cc),
            bcc: addr(parsed.bcc),
            replyTo: addr(parsed.replyTo),
            date: (parsed.date || new Date()).toISOString(),
            bodyHtml: parsed.html || null,
            bodyText: parsed.html ? null : (parsed.text || ''),
            isRead: flags.includes('\\Seen'),
            isFlagged: flags.includes('\\Flagged'),
            hasAttachments: attachments.some(a => !a.isInline),
            messageId: parsed.messageId,
            references: parsed.references,
            attachments,
            webLink: null
        };
    }

    async getMessage(id, folder = 'INBOX') {
        return this.run(async imap => {
            const { parsed, flags } = await this.fetchParsed(imap, folder, id);
            return this.normalize(parsed, flags, folder, id);
        });
    }

    async getAttachmentStream(messageId, attachmentId, folder = 'INBOX') {
        return this.run(async imap => {
            const { parsed } = await this.fetchParsed(imap, folder, messageId);
            const att = parsed.attachments[Number(attachmentId)];
            if (!att) throw new Error('Attachment not found.');
            return {
                name: att.filename || `attachment-${Number(attachmentId) + 1}`,
                contentType: att.contentType || 'application/octet-stream',
                size: att.size,
                stream: Readable.from(att.content)
            };
        });
    }

    transport() {
        const smtp = this.account.smtp;
        return nodemailer.createTransport({
            host: smtp.host,
            port: smtp.port || 587,
            secure: !!smtp.secure,
            requireTLS: !smtp.secure,
            auth: { user: smtp.username || this.account.imap.username, pass: decrypt(smtp.passwordEnc) || this.password },
            connectionTimeout: TIMEOUT,
            greetingTimeout: TIMEOUT
        });
    }

    async send({ to, cc, bcc, subject, html, attachments = [], mode = 'new', referenceId, referenceFolder }) {
        const fromAddr = this.account.email;
        const mail = {
            from: this.account.label ? { name: this.account.label, address: fromAddr } : fromAddr,
            to: (to || []).map(a => a.address),
            cc: (cc || []).map(a => a.address),
            bcc: (bcc || []).map(a => a.address),
            subject,
            html,
            attachments: attachments.map(f => ({ filename: f.filename, content: f.buffer, contentType: f.contentType }))
        };

        if (mode !== 'new') {
            const original = await this.getMessage(referenceId, referenceFolder);
            mail.html = `${html}${quoteBlock(original)}`;
            if (original.messageId) {
                mail.inReplyTo = original.messageId;
                const refs = [].concat(original.references || []);
                mail.references = [...refs, original.messageId];
            }
            if (mode === 'forward') {
                const keep = original.attachments.filter(a => !a.isInline);
                for (const a of keep) {
                    const att = await this.getAttachmentStream(referenceId, a.id, referenceFolder);
                    const chunks = [];
                    for await (const c of att.stream) chunks.push(c);
                    mail.attachments.push({ filename: att.name, content: Buffer.concat(chunks), contentType: att.contentType });
                }
            }
        }

        const raw = await new Promise((resolve, reject) => {
            new MailComposer(mail).compile().build((err, msg) => (err ? reject(err) : resolve(msg)));
        });

        await this.transport().sendMail({
            envelope: { from: fromAddr, to: [...mail.to, ...mail.cc, ...mail.bcc] },
            raw
        });

        if (this.account.saveToSent) {
            try {
                await this.run(async imap => {
                    const boxes = flattenBoxes(await call(imap, 'getBoxes'));
                    const sent = boxes.find(b => b.role === 'sentitems');
                    if (sent) await call(imap, 'append', raw, { mailbox: sent.id, flags: ['\\Seen'] });
                });
            } catch (e) {
                console.warn('Mail: message sent but could not be copied to Sent folder:', e.message);
            }
        }
    }

    async setFlagState(ids, folder, flag, on) {
        await this.run(async imap => {
            await openBox(imap, folder, false);
            await call(imap, on ? 'addFlags' : 'delFlags', ids.map(Number), flag);
        });
    }

    setRead(ids, read, folder) { return this.setFlagState(ids, folder, '\\Seen', read); }

    setFlag(ids, flagged, folder) { return this.setFlagState(ids, folder, '\\Flagged', flagged); }

    async move(ids, destination, folder) {
        await this.run(async imap => {
            await openBox(imap, folder, false);
            await call(imap, 'move', ids.map(Number), destination);
        });
    }

    async remove(ids, folder, { permanent, trashFolder }) {
        if (!permanent && trashFolder) return this.move(ids, trashFolder, folder);
        await this.run(async imap => {
            await openBox(imap, folder, false);
            await call(imap, 'addFlags', ids.map(Number), '\\Deleted');
            await new Promise(resolve => imap.expunge(() => resolve()));
        });
    }
}

async function testConnection({ imap, smtp, password, smtpPassword }) {
    await withImap(imap, password, async conn => { await openBox(conn, 'INBOX', true); });
    const transporter = nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port,
        secure: !!smtp.secure,
        requireTLS: !smtp.secure,
        auth: { user: smtp.username || imap.username, pass: smtpPassword || password },
        connectionTimeout: TIMEOUT,
        greetingTimeout: TIMEOUT
    });
    await transporter.verify();
}

module.exports = { ImapProvider, testConnection, PRESETS };
