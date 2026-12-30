"use strict";

const pg = require("pg");
const config = require("./env");

pg.types.setTypeParser(20, (value) => {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : value;
});

function convertPlaceholders(sql) {
  let result = "";
  let parameter = 0;
  let quote = null;

  for (let index = 0; index < sql.length; index += 1) {
    const character = sql[index];

    if (quote) {
      result += character === "`" ? '"' : character;
      if (character === quote) {
        if (sql[index + 1] === quote) {
          result += sql[index + 1];
          index += 1;
        } else {
          quote = null;
        }
      } else if (character === "\\" && quote === "'") {
        result += sql[index + 1] || "";
        index += 1;
      }
      continue;
    }

    if (character === "'" || character === '"') {
      quote = character;
      result += character;
    } else if (character === "`") {
      quote = "`";
      result += '"';
    } else if (character === "?") {
      parameter += 1;
      result += `$${parameter}`;
    } else {
      result += character;
    }
  }

  return result;
}

function toPostgresSql(sql) {
  return convertPlaceholders(sql)
    .replace(/\bLIKE\b/gi, "ILIKE")
    .replace(/DATE_FORMAT\(([^,]+),\s*'%Y-%m-%d'\)/gi, "TO_CHAR($1, 'YYYY-MM-DD')")
    .replace(/SUBSTRING_INDEX\(GROUP_CONCAT\(id ORDER BY created_at DESC\),\s*',',\s*1\)/gi,
      "(array_agg(id ORDER BY created_at DESC))[1]")
    .replace(/GROUP_CONCAT\(DISTINCT\s+([\s\S]*?)\s+SEPARATOR\s+', '\)/gi,
      "STRING_AGG(DISTINCT $1, ', ')")
    .replace(/\bUUID\(\)/gi, "gen_random_uuid()::text")
    .replace(/\bDATABASE\(\)/gi, "current_database()")
    .replace(/\bCURDATE\(\)/gi, "CURRENT_DATE")
    .replace(
      /ON DUPLICATE KEY UPDATE\s+status = VALUES\(status\),\s*remarks = VALUES\(remarks\),\s*marked_at = CURRENT_TIMESTAMP/gi,
      "ON CONFLICT (attendance_session_id, student_id) DO UPDATE SET status = EXCLUDED.status, remarks = EXCLUDED.remarks, marked_at = CURRENT_TIMESTAMP"
    );
}

function normalizeSqlError(error) {
  if (error.code === "23505") {
    error.code = "ER_DUP_ENTRY";
  }
  return error;
}

async function execute(client, sql, params = []) {
  try {
    const result = await client.query(toPostgresSql(sql), params);
    if (result.command === "SELECT" || result.command === "SHOW") {
      return [result.rows, result.fields];
    }

    return [{
      affectedRows: result.rowCount || 0,
      insertId: undefined,
    }, result.fields];
  } catch (error) {
    throw normalizeSqlError(error);
  }
}

function wrapClient(client) {
  return {
    execute: (sql, params) => execute(client, sql, params),
    query: (sql, params) => execute(client, sql, params),
    beginTransaction: () => client.query("BEGIN"),
    commit: () => client.query("COMMIT"),
    rollback: () => client.query("ROLLBACK"),
    release: () => client.release(),
  };
}

const pool = config.db.connectionString
  ? new pg.Pool({
      connectionString: config.db.connectionString,
      ssl: config.db.ssl,
      max: 10,
      idleTimeoutMillis: 60000,
      connectionTimeoutMillis: 10000,
    })
  : new pg.Pool({
      host: config.db.host,
      port: config.db.port,
      user: config.db.user,
      password: config.db.password,
      database: config.db.name,
      max: 10,
      idleTimeoutMillis: 60000,
      connectionTimeoutMillis: 10000,
      ssl: config.db.ssl,
    });

pool.execute = (sql, params) => execute(pool, sql, params);
pool.getConnection = async () => wrapClient(await pool.connect());

module.exports = pool;
