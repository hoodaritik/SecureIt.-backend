const LoginLog = require('../models/LoginLog');

exports.getUserLoginLogs = async (req, res) => {
    try {
        const logs = await LoginLog.find({ user: req.user.id })
            .sort({ loginTime: -1 })
            .limit(10);

        res.json({ success: true, logs });
    } catch (error) {ffffff
        console.error(error);
        res.status(500).json({ success: false, message: 'Error fetching login logs' });
    }
};