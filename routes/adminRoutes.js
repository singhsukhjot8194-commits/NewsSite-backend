const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const { authAdmin } = require('../controllers/adminController');

// Strict rate limiter specifically for admin login brute-force protection
const adminLoginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // 5 failed login attempts per IP per 15 minutes
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
        const resetTime = req.rateLimit && req.rateLimit.resetTime
            ? Math.max(1, Math.ceil((new Date(req.rateLimit.resetTime).getTime() - Date.now()) / 60000))
            : 15;
        return res.status(429).json({
            message: `Too many failed login attempts from this IP. Please try again in ${resetTime} minute(s).`
        });
    }
});

router.post('/login', adminLoginLimiter, authAdmin);

module.exports = router;
