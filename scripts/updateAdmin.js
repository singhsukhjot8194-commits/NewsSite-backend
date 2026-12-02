const mongoose = require("mongoose");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const { syncAdminFromEnv } = require("../utils/syncAdmin");

const run = async () => {
    const emailArg = process.argv[2];
    const passArg = process.argv[3];
    if (emailArg) process.env.ADMIN_EMAIL = emailArg;
    if (passArg) process.env.ADMIN_PASSWORD = passArg;

    if (!process.env.MONGO_URI) {
        console.error("MONGO_URI is required.");
        process.exit(1);
    }

    try {
        await mongoose.connect(process.env.MONGO_URI);
        const result = await syncAdminFromEnv();
        if (!result.email) {
            console.error("Update skipped:", result.reason);
            process.exitCode = 1;
        } else {
            console.log(`Admin update complete for: ${result.email}`);
        }
    } catch (error) {
        console.error("Failed to update admin:", error.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
};

run();
