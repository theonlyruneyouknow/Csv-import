const crypto = require('crypto');

function getKey() {
    const secret = process.env.MAIL_ENCRYPTION_KEY || process.env.SESSION_SECRET || 'your-secret-key-change-this-in-production';
    return crypto.createHash('sha256').update(secret).digest();
}

function encrypt(plain) {
    if (plain === undefined || plain === null || plain === '') return '';
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
    const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return ['v1', iv.toString('base64'), tag.toString('base64'), enc.toString('base64')].join(':');
}

function decrypt(payload) {
    if (!payload) return '';
    const [version, iv, tag, data] = String(payload).split(':');
    if (version !== 'v1' || !iv || !tag || !data) {
        throw new Error('Stored credentials are unreadable. Please reconnect this account.');
    }
    try {
        const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), Buffer.from(iv, 'base64'));
        decipher.setAuthTag(Buffer.from(tag, 'base64'));
        return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
    } catch (err) {
        throw new Error('Stored credentials could not be decrypted (the encryption key changed). Please reconnect this account.');
    }
}

module.exports = { encrypt, decrypt };
