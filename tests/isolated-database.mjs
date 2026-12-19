import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";

export async function isolatedDatabase(label) {
  if (!process.env.COMPASS_TEST_DATABASE_URL) return PGlite.create();
  const target = new URL(process.env.COMPASS_TEST_DATABASE_URL);
  assert.equal(target.hostname, "127.0.0.1");
  assert.equal(
    target.pathname,
    "/compass_test",
    "Dedicated local test container only",
  );
  const admin = new Pool({ connectionString: target.href, max: 1 });
  const name = `compass_test_${label}_${randomUUID().replaceAll("-", "")}`;
  assert.match(name, /^compass_test_[a-z]+_[a-f0-9]+$/);
  await admin.query(`CREATE DATABASE "${name}"`);
  target.pathname = `/${name}`;
  const pool = new Pool({ connectionString: target.href, max: 4 });
  return {
    connectionString: target.href,
    exec: (sql) => pool.query(sql),
    query: (sql, values) => pool.query(sql, values),
    close: async () => {
      await pool.end();
      await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);
      await admin.end();
    },
  };
}
