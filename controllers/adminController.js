const Admin = require("../models/Admin");
const jwt = require("jsonwebtoken");
const getJwtSecret = require("../utils/jwtSecret");

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

const generateToken = (id) => {
  return jwt.sign({ id: id.toString() }, getJwtSecret(), {
    expiresIn: "1h",
  });
};

const authAdmin = async (req, res) => {
  const { email, password } = req.body || {};
  try {
    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const cleanEmail = email.trim().toLowerCase();
    const admin = await Admin.findOne({ email: cleanEmail });

    if (!admin) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    if (admin.lockUntil && admin.lockUntil.getTime() > Date.now()) {
      const minutesLeft = Math.max(1, Math.ceil((admin.lockUntil.getTime() - Date.now()) / 60000));
      return res.status(429).json({
        message: `Too many failed login attempts. Account locked for ${minutesLeft} minute(s).`
      });
    }

    const isMatch = await admin.matchPassword(password);
    if (!isMatch) {
      const nextAttempts = (admin.failedLoginAttempts || 0) + 1;
      const update = { failedLoginAttempts: nextAttempts };
      if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
        update.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
      }
      await Admin.updateOne({ _id: admin._id }, { $set: update });

      if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
        return res.status(429).json({
          message: "Too many failed login attempts. Account locked for 15 minutes."
        });
      }
      return res.status(401).json({ message: "Invalid email or password" });
    }

    if (admin.failedLoginAttempts > 0 || admin.lockUntil) {
      await Admin.updateOne(
        { _id: admin._id },
        { $set: { failedLoginAttempts: 0, lockUntil: null } }
      );
    }

    return res.json({
      _id: admin._id,
      email: admin.email,
      token: generateToken(admin._id),
    });
  } catch (error) {
    return res.status(500).json({ message: "Authentication failed" });
  }
};

module.exports = { authAdmin };
