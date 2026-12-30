"use strict";

require("dotenv").config();
const pool = require("../src/config/db");

async function migrateLocationColumns() {
  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    await connection.execute(
      `ALTER TABLE students
       ADD COLUMN IF NOT EXISTS state_id VARCHAR(20),
       ADD COLUMN IF NOT EXISTS city_id VARCHAR(30),
       ADD COLUMN IF NOT EXISTS locality VARCHAR(150),
       ADD COLUMN IF NOT EXISTS locality_id VARCHAR(180)`
    );
    await connection.commit();
    console.log("Location columns migration completed.");
  } catch (error) {
    if (connection) {
      try { await connection.rollback(); } catch {}
    }
    throw error;
  } finally {
    if (connection) connection.release();
    await pool.end();
  }
}

migrateLocationColumns().catch(error => {
  console.error("Location columns migration failed:", error.message);
  process.exit(1);
});
