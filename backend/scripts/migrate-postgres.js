"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const { Client } = require("pg");
const config = require("../src/config/env");

async function migrate() {
  const schemaPath = path.join(__dirname, "..", "schema", "postgres.sql");
  const schema = await fs.readFile(schemaPath, "utf8");
  const client = config.db.connectionString
    ? new Client({
        connectionString: config.db.connectionString,
        ssl: config.db.ssl,
      })
    : new Client({
        host: config.db.host,
        port: config.db.port,
        user: config.db.user,
        password: config.db.password,
        database: config.db.name,
        ssl: config.db.ssl,
      });

  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query(schema);
    await client.query("COMMIT");

    const { rows } = await client.query(
      "SELECT COUNT(*)::int AS table_count FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'"
    );
    console.log(`PostgreSQL schema applied. Tables in public: ${rows[0].table_count}`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

migrate().catch((error) => {
  console.error("PostgreSQL schema migration failed:", error.message);
  process.exitCode = 1;
});
