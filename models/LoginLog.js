const mongoose = require('mongoose');

const loginLogSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    ipAddress: { type: String, required: true },
    deviceInfo: { type: String },
    browserInfo: { type: String },
    location: { type: String },
    loginTime: { type: Date, default: Date.now },
    isNewDevice: { type: Boolean, default: false }
});

module.exports = mongoose.model('LoginLog', loginLogSchema);
