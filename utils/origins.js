const DEFAULT_ALLOWED_ORIGINS = [
    "http://localhost:5000",
    "http://127.0.0.1:5500",
    "https://theafricadiplomat.vercel.app",
    "https://theafricadiplomat.in",
    "https://www.theafricadiplomat.in",
    "https://theafricadiplomat.com",
    "https://www.theafricadiplomat.com",
    "https://j37.d93.mytemp.website",
    "http://j37.d93.mytemp.website",
];

const normalizeOrigin = (value) => {
    if (typeof value !== "string") return "";
    const trimmed = value.trim().replace(/(\/index\.html)?\/*$/, "");
    if (!trimmed) return "";
    try {
        return new URL(trimmed).origin;
    } catch {
        return trimmed;
    }
};

const addWwwVariants = (set, origin) => {
    if (!origin) return;
    set.add(origin);
    try {
        const parsed = new URL(origin);
        if (parsed.hostname === "localhost" || /^\d+\.\d+\.\d+\.\d+$/.test(parsed.hostname)) {
            return;
        }
        const altHost = parsed.hostname.startsWith("www.")
            ? parsed.hostname.slice(4)
            : `www.${parsed.hostname}`;
        set.add(`${parsed.protocol}//${altHost}${parsed.port ? `:${parsed.port}` : ""}`);
    } catch {
        // Ignore malformed custom values
    }
};

const getAllowedOrigins = () => {
    const baseList = process.env.CORS_ORIGINS
        ? process.env.CORS_ORIGINS.split(",").map(normalizeOrigin).filter(Boolean)
        : DEFAULT_ALLOWED_ORIGINS;

    const origins = new Set();
    baseList.forEach((origin) => addWwwVariants(origins, normalizeOrigin(origin)));

    const configuredFrontend = normalizeOrigin(
        process.env.FRONTEND_URL || process.env.frontendUrl || ""
    );
    if (configuredFrontend) {
        addWwwVariants(origins, configuredFrontend);
    }

    return Array.from(origins);
};

const getPrimaryFrontendUrl = (req) => {
    const requestOrigin = normalizeOrigin(req && req.headers ? req.headers.origin : "");
    if (requestOrigin) {
        const allowed = getAllowedOrigins();
        const sameServerOrigin = req && req.get && req.get("host")
            ? `${req.protocol}://${req.get("host")}`
            : "";
        if (allowed.includes(requestOrigin) || (sameServerOrigin && requestOrigin === sameServerOrigin)) {
            return requestOrigin;
        }
    }

    const configured = process.env.FRONTEND_URL || process.env.frontendUrl || "https://theafricadiplomat.vercel.app";
    return configured.trim().replace(/(\/index\.html)?\/*$/, "");
};

module.exports = {
    getAllowedOrigins,
    getPrimaryFrontendUrl,
    normalizeOrigin,
};
