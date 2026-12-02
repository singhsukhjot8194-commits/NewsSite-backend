const Admin = require("../models/Admin");

const syncAdminFromEnv = async () => {
    const rawEmail = process.env.ADMIN_EMAIL;
    const rawPassword = process.env.ADMIN_PASSWORD || process.env.ADMIN_PANEL_PASS;

    if (typeof rawEmail !== "string" || typeof rawPassword !== "string") {
        return { updated: false, reason: "ADMIN_EMAIL or ADMIN_PASSWORD not configured" };
    }

    const email = rawEmail.trim().toLowerCase();
    const password = rawPassword;

    if (!email || password.length < 8) {
        return { updated: false, reason: "Invalid ADMIN_EMAIL or password under 8 characters" };
    }

    // Remove legacy/other admin credentials so only the configured admin account remains active
    await Admin.deleteMany({ email: { $ne: email } });

    const existing = await Admin.findOne({ email });
    if (!existing) {
        await Admin.create({ email, password });
        console.log(`Admin account initialized for ${email}`);
        return { updated: true, created: true, email };
    }

    const passwordMatches = await existing.matchPassword(password);
    if (!passwordMatches || existing.failedLoginAttempts > 0 || existing.lockUntil) {
        if (!passwordMatches) {
            existing.password = password;
        }
        existing.failedLoginAttempts = 0;
        existing.lockUntil = null;
        await existing.save();
        console.log(`Admin credentials synced for ${email}`);
        return { updated: true, created: false, email };
    }

    return { updated: false, created: false, email };
};

module.exports = { syncAdminFromEnv };
