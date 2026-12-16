const mongoose = require('mongoose');

const serverSchema = new mongoose.Schema({
    host: String,
    port: Number,
    secure: { type: Boolean, default: true },
    username: String,
    passwordEnc: String
}, { _id: false });

const mailAccountSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    label: { type: String, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    type: { type: String, enum: ['graph', 'imap'], required: true },
    isDefault: { type: Boolean, default: false },
    signature: { type: String, default: '' },

    graph: {
        accessTokenEnc: String,
        refreshTokenEnc: String,
        expiresAt: Date,
        displayName: String
    },

    imap: serverSchema,
    smtp: serverSchema,
    saveToSent: { type: Boolean, default: false },

    lastError: String
}, { timestamps: true });

mailAccountSchema.index({ user: 1, email: 1, type: 1 }, { unique: true });

module.exports = mongoose.models.MailAccount || mongoose.model('MailAccount', mailAccountSchema);
