"use strict";

const crypto = require("crypto");

const PASSWORD_LENGTH = 20;
const CHARACTER_SETS = [
  "ABCDEFGHJKLMNPQRSTUVWXYZ",
  "abcdefghijkmnopqrstuvwxyz",
  "23456789",
  "!@#$%&*+-_=?.",
];
const ALL_CHARACTERS = CHARACTER_SETS.join("");

function isSafeTemporaryPassword(password) {
  return (
    typeof password === "string" &&
    Buffer.byteLength(password, "utf8") >= 16 &&
    Buffer.byteLength(password, "utf8") <= 72 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

function generateTemporaryPassword() {
  const characters = CHARACTER_SETS.map((set) => set[crypto.randomInt(set.length)]);

  while (characters.length < PASSWORD_LENGTH) {
    characters.push(ALL_CHARACTERS[crypto.randomInt(ALL_CHARACTERS.length)]);
  }

  for (let index = characters.length - 1; index > 0; index -= 1) {
    const swapIndex = crypto.randomInt(index + 1);
    [characters[index], characters[swapIndex]] = [characters[swapIndex], characters[index]];
  }

  const password = characters.join("");
  if (!isSafeTemporaryPassword(password)) {
    throw new Error("Generated temporary password did not meet the password safety requirements.");
  }

  return password;
}

module.exports = {
  generateTemporaryPassword,
  isSafeTemporaryPassword,
};
