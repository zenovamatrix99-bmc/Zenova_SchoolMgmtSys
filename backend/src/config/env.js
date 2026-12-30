"use strict";

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../../.env"), override: true });
require("dotenv").config();

/**
 * Loads and validates all required environment variables.
 * Exports a frozen configuration object for use across the app.
 */

const configuredDatabaseUrl = process.env.DATABASE_URL?.trim();
const hasDiscreteDatabaseConfig = ["DB_HOST", "DB_PORT", "DB_USER", "DB_PASSWORD", "DB_NAME"]
  .every((key) => Boolean(process.env[key]?.trim()));
const databaseUrl = process.env.NODE_ENV === "production" || !hasDiscreteDatabaseConfig
  ? configuredDatabaseUrl
  : null;
let databaseUrlConfig = null;

if (databaseUrl) {
  try {
    const parsed = new URL(databaseUrl);
    const sslMode = parsed.searchParams.get("sslmode");
    databaseUrlConfig = {
      host: parsed.hostname,
      port: parseInt(parsed.port, 10) || 5432,
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      name: decodeURIComponent(parsed.pathname.replace(/^\//, "")),
      ssl: sslMode && sslMode !== "disable"
        ? { rejectUnauthorized: sslMode !== "no-verify" && sslMode !== "require" }
        : false,
    };
  } catch (error) {
    console.error(`[Config Error] Invalid DATABASE_URL: ${error.message}`);
    process.exit(1);
  }
}

const required = databaseUrlConfig
  ? ["JWT_SECRET"]
  : ["DB_HOST", "DB_PORT", "DB_USER", "DB_PASSWORD", "DB_NAME", "JWT_SECRET"];
const missing = required.filter((key) => !process.env[key]?.trim());

if (missing.length > 0) {
  console.error(`[Config Error] Missing required environment variable(s): ${missing.join(", ")}`);
  console.error("Please check your .env file and ensure all required variables are set.");
  process.exit(1);
}

const dbConfig = databaseUrlConfig || {
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT, 10),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  name: process.env.DB_NAME,
  ssl: process.env.DB_SSL === "true" ? {
    rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false",
  } : false,
};

const config = Object.freeze({
  port: parseInt(process.env.PORT, 10) || 5000,
  db: Object.freeze({
    ...dbConfig,
    connectionString: databaseUrl || null,
  }),
  frontendUrl: process.env.FRONTEND_URL || "*",

  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || "1d",
  },
});

module.exports = config;
