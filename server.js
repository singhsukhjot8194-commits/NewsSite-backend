const express = require("express");
const fs = require("fs");
const mongoose = require("mongoose");
const cors = require("cors");
const path = require("path");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
require("dotenv").config();

if (!process.env.JWT_SECRET_KEY || process.env.JWT_SECRET_KEY.length < 32) {
    console.error("SECURITY WARNING: JWT_SECRET_KEY must be configured with at least 32 characters.");
}

const adminRoutes = require("./routes/adminRoutes");
const newsRoutes = require("./routes/newsRoutes");
const opportunityRoutes = require("./routes/opportunityRoutes");
const registrationRoutes = require("./routes/registrationRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const { handleStripeWebhook } = require("./controllers/paymentController");
const { getAllowedOrigins, normalizeOrigin } = require("./utils/origins");
const { syncAdminFromEnv } = require("./utils/syncAdmin");

const app = express();

// Trust proxy (behind Render/NGINX)
app.set("trust proxy", 1);

// Stripe webhook (raw body, MUST be placed before express.json body parser)
app.post(
    "/api/payments/webhook",
    express.raw({ type: "application/json" }),
    handleStripeWebhook
);

// Security headers via helmet
app.use(helmet());
app.use(
    helmet.contentSecurityPolicy({
        directives: {
            defaultSrc: ["'self'"],
            baseUri: ["'self'"],
            blockAllMixedContent: [],
            connectSrc: ["'self'", "https:"],
            fontSrc: ["'self'", "https:", "data:"],
            frameAncestors: ["'self'"],
            imgSrc: ["'self'", "data:", "https:", "blob:"],
            mediaSrc: ["'self'", "https:", "blob:"],
            objectSrc: ["'none'"],
            scriptSrc: [
                "'self'",
                "https://cdnjs.cloudflare.com",
                "https://kit.fontawesome.com",
                "'unsafe-inline'",
            ],
            scriptSrcAttr: ["'unsafe-inline'"],
            styleSrc: ["'self'", "https:", "'unsafe-inline'"],
            upgradeInsecureRequests: [],
        },
    })
);
app.use(helmet.referrerPolicy({ policy: "strict-origin-when-cross-origin" }));
app.use((req, res, next) => {
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    next();
});

// CORS restricted to known origins + same-host requests (for full-stack GoDaddy/VPS deployment)
app.use(
    cors((req, cb) => {
        const origin = normalizeOrigin(req.headers.origin || "");
        if (!origin) return cb(null, { origin: true, credentials: true });

        const allowedOrigins = getAllowedOrigins();
        const sameServerOrigin = req.get("host") ? `${req.protocol}://${req.get("host")}` : "";

        if (allowedOrigins.includes(origin) || (sameServerOrigin && origin === sameServerOrigin)) {
            return cb(null, {
                origin: true,
                credentials: true,
                methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
                allowedHeaders: ["Content-Type", "Authorization"],
            });
        }
        return cb(new Error("Not allowed by CORS"));
    })
);

// Body parsing limits
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: true, limit: "100kb" }));

// NoSQL injection protection is handled at the controller layer via field whitelists
// and escapeRegExp for query building (Express 5 makes req.query read-only).

// General API rate limiter
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many requests, please try again later." },
});
app.use("/api", apiLimiter);

// Strict auth rate limiter (backup outer limit; /login has stricter 5-attempt limiter)
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many login attempts, please try again later." },
});

// Health check endpoints (always respond immediately even while MongoDB connects)
const healthHandler = (req, res) => {
    const dbStates = { 0: "disconnected", 1: "connected", 2: "connecting", 3: "disconnecting" };
    res.status(200).json({
        status: "ok",
        port: Number(process.env.PORT) || 5000,
        database: dbStates[mongoose.connection.readyState] || "unknown",
        jwtConfigured: Boolean(process.env.JWT_SECRET_KEY && process.env.JWT_SECRET_KEY.length >= 32),
        timestamp: new Date().toISOString(),
    });
};
app.get(["/api/health", "/health", "/healthz"], healthHandler);

app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// Routes
app.use("/api/admin", authLimiter, adminRoutes);
app.use("/api/news", newsRoutes);
app.use("/api/opportunities", opportunityRoutes);
app.use("/api/registrations", registrationRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/payments", paymentRoutes);

// Return JSON 404 for unknown API paths
app.use("/api", (req, res) => {
    res.status(404).json({ message: "API endpoint not found." });
});

// Static frontend (enabled automatically when frontend directory is present alongside backend)
const frontendDir = path.join(__dirname, "../frontend");
const adminDir = path.join(frontendDir, "admin");

if (fs.existsSync(path.join(frontendDir, "index.html"))) {
    // Admin panel (supports both flat admin-*.html and legacy admin/ subfolder)
    if (fs.existsSync(path.join(frontendDir, "admin-login.html"))) {
        app.get(/^\/admin\/?(?:index\.html)?$/, (req, res) => res.redirect(302, "/admin-login.html"));
        app.get(/^\/admin\/(login|dashboard|news|opportunities|curriculum|registrations|local-payments)(?:\.html)?$/, (req, res) => {
            res.redirect(302, `/admin-${req.params[0]}.html`);
        });
    } else if (fs.existsSync(path.join(adminDir, "login.html"))) {
        app.get(/^\/admin$/, (req, res) => res.redirect(308, "/admin/"));
        app.use("/admin", express.static(adminDir, { index: "login.html" }));
    }

    // Public frontend
    app.use(express.static(frontendDir, { extensions: ["html"] }));
    app.get(/.*/, (req, res) => {
        const notFoundPage = path.join(frontendDir, "404.html");
        if (fs.existsSync(notFoundPage)) {
            return res.status(404).sendFile(notFoundPage);
        }
        return res.sendFile(path.join(frontendDir, "index.html"));
    });
} else {
    // API-only hosting fallback (e.g. Render backend while GoDaddy hosts frontend)
    app.get("/", (req, res) => {
        res.status(200).send("The African Diplomat API is running...");
    });
    app.use((req, res) => {
        res.status(404).json({ message: "Route not found." });
    });
}

// Generic error handler (no internal leakage)
app.use((err, req, res, next) => {
    console.error("Express Error:", err.message);
    res.status(err.status || 500).json({
        message: err.status ? err.message : "Internal Server Error",
    });
});

const PORT = Number(process.env.PORT) || 5000;
const HOST = process.env.HOST;

// Start HTTP server immediately so cloud platforms (GoDaddy Node.js, Render) pass port/health probes.
// Omitting HOST allows dual-stack binding (IPv4 + IPv6) so both 127.0.0.1 and ::1 reverse proxies succeed.
const onListening = () => {
    console.log(`Server listening on port ${PORT}`);
};
if (HOST) {
    app.listen(PORT, HOST, onListening);
} else {
    app.listen(PORT, onListening);
}

const connectDatabase = async () => {
    const mongoUri = process.env.MONGO_URI || "mongodb://localhost:27017/news-site";
    if (!process.env.MONGO_URI) {
        console.warn("WARNING: MONGO_URI is not set. Falling back to localhost (will fail in cloud hosting).");
    }
    try {
        await mongoose.connect(mongoUri, {
            serverSelectionTimeoutMS: 10000,
        });
        console.log("MongoDB connected");
        try {
            await syncAdminFromEnv();
        } catch (err) {
            console.error("Admin sync warning:", err.message);
        }
    } catch (err) {
        console.error("MongoDB connection error:", err.message);
        // Retry connection after 15 seconds if DB is temporarily unreachable
        setTimeout(connectDatabase, 15000);
    }
};

connectDatabase();
