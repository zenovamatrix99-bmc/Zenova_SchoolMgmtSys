"use strict";

const pool = require("../src/config/db");

async function migrateTeacherPasswords() {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [columns] = await conn.execute(
      `SELECT column_name
       FROM information_schema.columns
       WHERE table_schema = current_schema()
         AND table_name = 'users'
         AND column_name = 'must_change_password'`
    );

    if (columns.length === 0) {
      await conn.execute(
        "ALTER TABLE users ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT FALSE"
      );
      const [result] = await conn.execute(
        "UPDATE users SET must_change_password = TRUE WHERE role = 'teacher'"
      );
      console.log(`Enabled first-login password changes for ${result.affectedRows} existing teacher accounts.`);
    } else {
      console.log("Teacher password-change migration is already applied; no accounts were modified.");
    }

    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
    await pool.end();
  }
}

migrateTeacherPasswords().catch((error) => {
  console.error("Teacher password migration failed:", error.message);
  process.exitCode = 1;
});
