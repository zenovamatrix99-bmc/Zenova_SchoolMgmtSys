"use strict";

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const pool = require("../src/config/db");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");

async function main() {
  const email = "zenovamatrix99@gmail.com";
  console.log(`Setting up ${email} as admin...`);

  const [existing] = await pool.execute(
    "SELECT id, name, email, role, status FROM users WHERE email = ?",
    [email]
  );

  const hash = await bcrypt.hash("Password@123", 10);

  if (existing.length === 0) {
    const id = crypto.randomUUID();
    await pool.execute(
      "INSERT INTO users (id, name, email, password_hash, role, phone, status) VALUES (?, ?, ?, ?, 'admin', NULL, 'active')",
      [id, "EduManage Admin", email, hash]
    );
    console.log(`✓ Created new admin user: ${email}`);
  } else {
    await pool.execute(
      "UPDATE users SET role = 'admin', status = 'active', password_hash = ? WHERE email = ?",
      [hash, email]
    );
    console.log(`✓ Updated existing user to active admin: ${email}`);
  }

  const [res] = await pool.execute(
    "SELECT id, name, email, role, status FROM users WHERE email = ?",
    [email]
  );
  console.log("Verified User in DB:", res[0]);
  await pool.end();
}

main().catch((err) => {
  console.error("Error setting admin user:", err);
  process.exit(1);
});
