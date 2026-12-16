const axios = require('axios');
const crypto = require('crypto');
const { encrypt, decrypt } = require('../../lib/mailCrypto');

const GRAPH = 'https://graph.microsoft.com/v1.0';
const SCOPES = ['offline_access', 'User.Read', 'Mail.ReadWrite', 'Mail.Send', 'Contacts.Read', 'Calendars.Read'];
const SMALL_ATTACHMENT_LIMIT = 3 * 1024 * 1024;
const UPLOAD_CHUNK = 320 * 1024 * 12;
const MESSAGE_SELECT = 'id,subject,from,toRecipients,receivedDateTime,bodyPreview,isRead,hasAttachments,flag,importance';

const refreshing = new Map();

function config() {
    const tenant = process.env.MS_TENANT_ID || 'common';
    return {
        clientId: process.env.MS_CLIENT_ID,
        clientSecret: process.env.MS_CLIENT_SECRET,
        tenant,
        redirectUri: process.env.MS_REDIRECT_URI || 'http://localhost:3001/mail/oauth/callback',
        authBase: `https://login.microsoftonline.com/${tenant}/oauth2/v2.0`
    };
}

function isConfigured() {
    const c = config();
    return !!(c.clientId && c.clientSecret);
}

function buildAuthUrl(state, codeChallenge) {
    const c = config();
    const params = new URLSearchParams({
        client_id: c.clientId,
        response_type: 'code',
        redirect_uri: c.redirectUri,
        response_mode: 'query',
        scope: SCOPES.join(' '),
        state,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        prompt: 'select_account'
    });
    return `${c.authBase}/authorize?${params}`;
}

function createPkce() {
    const verifier = crypto.randomBytes(48).toString('base64url');
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    return { verifier, challenge };
}

async function tokenRequest(body) {
    const c = config();
    try {
        const res = await axios.post(`${c.authBase}/token`, new URLSearchParams({
            client_id: c.clientId,
            client_secret: c.clientSecret,
            scope: SCOPES.join(' '),
            ...body
        }).toString(), { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
        return res.data;
    } catch (err) {
        const detail = err.response?.data?.error_description || err.message;
        throw new Error(`Microsoft sign-in failed: ${detail.split('\r\n')[0]}`);
    }
}

async function exchangeCode(code, codeVerifier) {
    return tokenRequest({
        grant_type: 'authorization_code',
        code,
        redirect_uri: config().redirectUri,
        code_verifier: codeVerifier
    });
}

function applyTokens(account, tokens) {
    account.graph = account.graph || {};
    account.graph.accessTokenEnc = encrypt(tokens.access_token);
    if (tokens.refresh_token) account.graph.refreshTokenEnc = encrypt(tokens.refresh_token);
    account.graph.expiresAt = new Date(Date.now() + (tokens.expires_in || 3600) * 1000);
}

async function getAccessToken(account) {
    const expiresAt = account.graph?.expiresAt ? account.graph.expiresAt.getTime() : 0;
    if (account.graph?.accessTokenEnc && expiresAt - Date.now() > 2 * 60 * 1000) {
        return decrypt(account.graph.accessTokenEnc);
    }

    const key = String(account._id);
    if (!refreshing.has(key)) {
        const job = (async () => {
            const refreshToken = decrypt(account.graph?.refreshTokenEnc);
            if (!refreshToken) throw new Error('Microsoft session expired. Please reconnect this account.');
            const tokens = await tokenRequest({ grant_type: 'refresh_token', refresh_token: refreshToken });
            applyTokens(account, tokens);
            account.lastError = undefined;
            await account.save();
            return tokens.access_token;
        })().finally(() => refreshing.delete(key));
        refreshing.set(key, job);
    }
    return refreshing.get(key);
}

async function fetchProfile(accessToken) {
    const res = await axios.get(`${GRAPH}/me?$select=displayName,mail,userPrincipalName`, {
        headers: { Authorization: `Bearer ${accessToken}` }
    });
    return {
        displayName: res.data.displayName,
        email: (res.data.mail || res.data.userPrincipalName || '').toLowerCase()
    };
}

function recipient(r) {
    const e = r?.emailAddress || {};
    return { name: e.name || '', address: e.address || '' };
}

function toListItem(m, folder) {
    return {
        id: m.id,
        folder,
        subject: m.subject || '(no subject)',
        from: recipient(m.from),
        to: (m.toRecipients || []).map(recipient),
        date: m.receivedDateTime,
        preview: m.bodyPreview || '',
        isRead: !!m.isRead,
        hasAttachments: !!m.hasAttachments,
        isFlagged: m.flag?.flagStatus === 'flagged',
        importance: m.importance
    };
}

function toGraphRecipients(list) {
    return (list || []).filter(a => a && a.address).map(a => ({ emailAddress: { address: a.address, name: a.name || undefined } }));
}

class GraphProvider {
    constructor(account) {
        this.account = account;
    }

    async request(method, path, { data, params, headers, responseType } = {}, attempt = 0) {
        const token = await getAccessToken(this.account);
        try {
            return await axios({
                method,
                url: path.startsWith('http') ? path : `${GRAPH}${path}`,
                data,
                params,
                responseType,
                headers: { Authorization: `Bearer ${token}`, ...headers },
                maxBodyLength: Infinity,
                maxContentLength: Infinity
            });
        } catch (err) {
            if (err.response?.status === 429 && attempt < 2) {
                const wait = Math.min(parseInt(err.response.headers['retry-after'] || '2', 10), 10) * 1000;
                await new Promise(r => setTimeout(r, wait));
                return this.request(method, path, { data, params, headers, responseType }, attempt + 1);
            }
            const msg = err.response?.data?.error?.message || err.message;
            const wrapped = new Error(msg);
            wrapped.status = err.response?.status;
            throw wrapped;
        }
    }

    async listFolders() {
        const all = [];
        let url = '/me/mailFolders?$top=100&$select=id,displayName,unreadItemCount,totalItemCount,parentFolderId,childFolderCount';
        while (url) {
            const res = await this.request('get', url);
            all.push(...res.data.value);
            url = res.data['@odata.nextLink'];
        }

        const wellKnown = {};
        const names = ['inbox', 'drafts', 'sentitems', 'deleteditems', 'junkemail', 'archive'];
        await Promise.all(names.map(async n => {
            try {
                const r = await this.request('get', `/me/mailFolders/${n}?$select=id`);
                wellKnown[r.data.id] = n;
            } catch (e) { /* folder may not exist (e.g. archive) */ }
        }));

        const result = all.map(f => ({
            id: f.id,
            name: f.displayName,
            unread: f.unreadItemCount || 0,
            total: f.totalItemCount || 0,
            role: wellKnown[f.id] || null,
            parentId: f.parentFolderId
        }));

        for (const f of all.filter(f => f.childFolderCount > 0)) {
            const kids = await this.request('get', `/me/mailFolders/${f.id}/childFolders?$top=100&$select=id,displayName,unreadItemCount,totalItemCount,parentFolderId`);
            for (const k of kids.data.value) {
                result.push({
                    id: k.id,
                    name: k.displayName,
                    unread: k.unreadItemCount || 0,
                    total: k.totalItemCount || 0,
                    role: null,
                    parentId: k.parentFolderId,
                    depth: 1
                });
            }
        }
        return result;
    }

    async listMessages({ folder, page = 0, pageSize = 30, query, unreadOnly, attachmentsOnly }) {
        const folderPath = folder ? `/me/mailFolders/${folder}` : '/me';
        const params = { $select: MESSAGE_SELECT };
        const headers = {};

        if (query) {
            params.$search = `"${String(query).replace(/"/g, '')}"`;
            params.$top = 50;
            headers.ConsistencyLevel = 'eventual';
        } else {
            params.$top = pageSize + 1;
            params.$skip = page * pageSize;
            params.$orderby = 'receivedDateTime desc';
            const filters = [];
            if (unreadOnly || attachmentsOnly) filters.push('receivedDateTime ge 1900-01-01T00:00:00Z');
            if (unreadOnly) filters.push('isRead eq false');
            if (attachmentsOnly) filters.push('hasAttachments eq true');
            if (filters.length) params.$filter = filters.join(' and ');
        }

        const res = await this.request('get', `${folderPath}/messages`, { params, headers });
        let items = res.data.value;
        let hasMore = false;
        if (!query && items.length > pageSize) {
            hasMore = true;
            items = items.slice(0, pageSize);
        }
        let messages = items.map(m => toListItem(m, folder));
        if (query && unreadOnly) messages = messages.filter(m => !m.isRead);
        if (query && attachmentsOnly) messages = messages.filter(m => m.hasAttachments);
        return { messages, hasMore };
    }

    async getMessage(id) {
        const res = await this.request('get', `/me/messages/${encodeURIComponent(id)}`, {
            params: {
                $select: `${MESSAGE_SELECT},ccRecipients,bccRecipients,body,webLink,internetMessageId,conversationId,parentFolderId,replyTo`,
                $expand: 'attachments($select=id,name,contentType,size,isInline,contentId)'
            },
            headers: { Prefer: 'outlook.body-content-type="html"' }
        });
        const m = res.data;
        return {
            ...toListItem(m, m.parentFolderId),
            cc: (m.ccRecipients || []).map(recipient),
            bcc: (m.bccRecipients || []).map(recipient),
            replyTo: (m.replyTo || []).map(recipient),
            bodyHtml: m.body?.contentType === 'html' ? m.body.content : null,
            bodyText: m.body?.contentType === 'text' ? m.body.content : null,
            webLink: m.webLink,
            messageId: m.internetMessageId,
            conversationId: m.conversationId,
            attachments: (m.attachments || []).map(a => ({
                id: a.id,
                name: a.name,
                contentType: a.contentType,
                size: a.size,
                isInline: !!a.isInline,
                contentId: a.contentId ? String(a.contentId).replace(/^<|>$/g, '') : null
            }))
        };
    }

    async getAttachmentStream(messageId, attachmentId) {
        const meta = await this.request('get', `/me/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}`, {
            params: { $select: 'name,contentType,size' }
        });
        const res = await this.request('get', `/me/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}/$value`, {
            responseType: 'stream'
        });
        return {
            name: meta.data.name,
            contentType: meta.data.contentType || 'application/octet-stream',
            size: meta.data.size,
            stream: res.data
        };
    }

    async addAttachment(draftId, file) {
        const base = `/me/messages/${draftId}/attachments`;
        const contentType = file.contentType || 'application/octet-stream';
        if (file.buffer.length <= SMALL_ATTACHMENT_LIMIT) {
            await this.request('post', base, {
                data: {
                    '@odata.type': '#microsoft.graph.fileAttachment',
                    name: file.filename,
                    contentType,
                    contentBytes: file.buffer.toString('base64')
                }
            });
            return;
        }

        const session = await this.request('post', `${base}/createUploadSession`, {
            data: { AttachmentItem: { attachmentType: 'file', name: file.filename, size: file.buffer.length, contentType } }
        });
        const uploadUrl = session.data.uploadUrl;
        const total = file.buffer.length;
        for (let start = 0; start < total; start += UPLOAD_CHUNK) {
            const end = Math.min(start + UPLOAD_CHUNK, total);
            await axios.put(uploadUrl, file.buffer.subarray(start, end), {
                headers: {
                    'Content-Length': end - start,
                    'Content-Range': `bytes ${start}-${end - 1}/${total}`,
                    'Content-Type': 'application/octet-stream'
                },
                maxBodyLength: Infinity
            });
        }
    }

    async send({ to, cc, bcc, subject, html, attachments = [], mode = 'new', referenceId }) {
        let draft;
        if (mode === 'new') {
            const created = await this.request('post', '/me/messages', {
                data: {
                    subject,
                    body: { contentType: 'HTML', content: html },
                    toRecipients: toGraphRecipients(to),
                    ccRecipients: toGraphRecipients(cc),
                    bccRecipients: toGraphRecipients(bcc)
                }
            });
            draft = created.data;
        } else {
            const action = { reply: 'createReply', replyAll: 'createReplyAll', forward: 'createForward' }[mode];
            const created = await this.request('post', `/me/messages/${encodeURIComponent(referenceId)}/${action}`, { data: {} });
            const existing = created.data;
            const quoted = existing.body?.content || '';
            const merged = quoted.match(/<body[^>]*>/i)
                ? quoted.replace(/<body([^>]*)>/i, `<body$1><div>${html}</div><br>`)
                : `<div>${html}</div><br>${quoted}`;
            const patched = await this.request('patch', `/me/messages/${existing.id}`, {
                data: {
                    subject: subject || existing.subject,
                    body: { contentType: 'HTML', content: merged },
                    toRecipients: toGraphRecipients(to),
                    ccRecipients: toGraphRecipients(cc),
                    bccRecipients: toGraphRecipients(bcc)
                }
            });
            draft = patched.data;
        }

        try {
            for (const file of attachments) await this.addAttachment(draft.id, file);
            await this.request('post', `/me/messages/${draft.id}/send`);
        } catch (err) {
            await this.request('delete', `/me/messages/${draft.id}`).catch(() => {});
            throw err;
        }
    }

    async setRead(ids, read) {
        await this.each(ids, id => this.request('patch', `/me/messages/${encodeURIComponent(id)}`, { data: { isRead: !!read } }));
    }

    async setFlag(ids, flagged) {
        await this.each(ids, id => this.request('patch', `/me/messages/${encodeURIComponent(id)}`, {
            data: { flag: { flagStatus: flagged ? 'flagged' : 'notFlagged' } }
        }));
    }

    async move(ids, destination) {
        await this.each(ids, id => this.request('post', `/me/messages/${encodeURIComponent(id)}/move`, { data: { destinationId: destination } }));
    }

    async remove(ids, folder, { permanent }) {
        if (permanent) {
            await this.each(ids, id => this.request('delete', `/me/messages/${encodeURIComponent(id)}`));
        } else {
            await this.move(ids, 'deleteditems');
        }
    }

    async each(ids, fn) {
        for (let i = 0; i < ids.length; i += 5) {
            await Promise.all(ids.slice(i, i + 5).map(fn));
        }
    }

    async searchContacts(q) {
        const people = await this.request('get', '/me/people', {
            params: { $search: `"${String(q).replace(/"/g, '')}"`, $top: 8, $select: 'displayName,scoredEmailAddresses' }
        }).catch(() => ({ data: { value: [] } }));
        const out = [];
        for (const p of people.data.value) {
            const addr = p.scoredEmailAddresses?.[0]?.address;
            if (addr) out.push({ name: p.displayName, address: addr });
        }
        return out;
    }

    async agenda(days = 14) {
        const start = new Date();
        const end = new Date(Date.now() + days * 86400000);
        const res = await this.request('get', '/me/calendarView', {
            params: {
                startDateTime: start.toISOString(),
                endDateTime: end.toISOString(),
                $orderby: 'start/dateTime',
                $top: 50,
                $select: 'subject,start,end,location,isAllDay,webLink,organizer,onlineMeeting'
            },
            headers: { Prefer: 'outlook.timezone="UTC"' }
        });
        return res.data.value.map(e => ({
            subject: e.subject,
            start: `${e.start.dateTime}Z`,
            end: `${e.end.dateTime}Z`,
            isAllDay: e.isAllDay,
            location: e.location?.displayName || '',
            webLink: e.webLink,
            organizer: e.organizer?.emailAddress?.name || '',
            joinUrl: e.onlineMeeting?.joinUrl || null
        }));
    }
}

module.exports = {
    GraphProvider,
    isConfigured,
    config,
    buildAuthUrl,
    createPkce,
    exchangeCode,
    applyTokens,
    fetchProfile
};
