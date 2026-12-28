// Run in the target deployment with the app stopped. No writes without an explicit mode.
const fs = require("node:fs");
const assert = require("node:assert/strict");
if (fs.existsSync(".env")) process.loadEnvFile(".env");
const { getPool, closePool, withTransaction, isMySqlConfigured, toDbDateTime } = require("../db.cjs");
const models = require("../imageModelStore.cjs");
const routes = require("../imageRouteStore.cjs");
const oldRoutes = require("../config/legacy-image-routes.json");
const catalog = require("../config/production-image-routes.json");
const tables = [
  ["image_models", "model_id", models.buildStaticRows()],
  ["image_routes", "route_id", routes.buildStaticRows()],
];
const idsFor = (key, rows) => [...new Set([...rows.map(row => row[key]),
  ...(key === "route_id" ? oldRoutes.map(route => route.id) : [])])];

async function upsert(db, table, key, row) {
  const now = toDbDateTime();
  const values = { ...row, created_at: now, updated_at: now };
  const update = { ...values };
  delete update[key];
  delete update.created_at;
  // Never discard an administrator's existing direct key.
  delete update.api_key;
  await db.query("INSERT INTO ?? SET ? ON DUPLICATE KEY UPDATE ?", [table, values, update]);
}

async function main() {
  const args = process.argv.slice(2);
  const mode = args[0] || "--check";
  assert(args.length <= 1 && ["--apply", "--rollback", "--check"].includes(mode));
  const paid = require("../config/imageRoutes.json").routes.filter(r => !r.directKeyOnly);
  assert.deepEqual(paid, catalog.routes);
  assert.equal(new Set(paid.map(r => r.id)).size, 25);
  const keys = new Set();
  for (const route of paid) {
    keys.add(route.apiKeyEnv);
    for (const size of Object.values(route.sizeOverrides || {})) if (size.apiKeyEnv) keys.add(size.apiKeyEnv);
  }
  const missing = [...keys].filter(k => !process.env[k]?.trim());
  console.log({ models: tables[0][2].length, paid: paid.length, requiredKeys: keys.size, missing, mysql: isMySqlConfigured() });
  if (mode === "--check") return;
  assert(isMySqlConfigured(), "MySQL is not configured");
  if (mode === "--apply") assert(!missing.length, "Configure all listed keys first");
  const pool = await getPool();
  const [records] = await pool.query("SHOW TABLES LIKE 'generation_records'");
  if (records.length) {
    const [pending] = await pool.query("SELECT 1 FROM generation_records WHERE media_type='IMAGE' AND status='PENDING' LIMIT 1");
    assert(!pending.length, "Wait for pending image tasks");
  }
  if (mode === "--apply") {
    await models.ensureImageModelSchema({seed:false});
    await routes.ensureImageRouteSchema({seed:false});
    for (const [table] of tables) {
      await pool.query("CREATE TABLE IF NOT EXISTS ?? LIKE ??", [table + "_before_nb3", table]);
    }
    await pool.query("CREATE TABLE IF NOT EXISTS image_catalog_versions (version_id VARCHAR(32) PRIMARY KEY) ENGINE=InnoDB");
  }
  await withTransaction(async db => {
    const version = "nb3-gpt26-v1";
    const [versions] = await db.query("SELECT version_id FROM image_catalog_versions WHERE version_id=? FOR UPDATE", [version]);
    if (mode === "--apply") {
      if (versions.length) return console.log("Catalog already applied");
      for (const [table, key, rows] of tables) {
        const backup = table + "_before_nb3";
        const [previous] = await db.query("SELECT 1 FROM ?? LIMIT 1", [backup]);
        assert(!previous.length, "Archive existing backup before another deployment: " + backup);
        await db.query("INSERT INTO ?? SELECT * FROM ?? WHERE ?? IN (?)", [backup, table, key, idsFor(key, rows)]);
        if (key === "route_id") {
          // Keep direct routes untouched except for old default flags.
          for (const legacy of oldRoutes) {
            await db.query("UPDATE image_routes SET is_default_route=0, is_default_nano_banana_line=0, is_active=? WHERE route_id=?",
              [legacy.allowUserApiKeyWithoutLogin ? 1 : 0, legacy.id]);
          }
        }
        for (const row of rows) {
          if (row.allow_user_api_key_without_login) {
            const [found] = await db.query("SELECT 1 FROM image_routes WHERE route_id=?", [row.route_id]);
            if (found.length) continue;
          }
          await upsert(db, table, key, row);
        }
      }
      await db.query("INSERT INTO image_catalog_versions VALUES (?)", [version]);
    } else {
      assert(versions.length, "No active migration to roll back");
      for (const [table, key, rows] of [...tables].reverse()) {
        const backup = table + "_before_nb3";
        // Remove only rows introduced by this catalog, then restore the previous snapshot.
        await db.query("DELETE FROM ?? WHERE ?? IN (?) AND ?? NOT IN (SELECT ?? FROM ??)",
          [table, key, rows.map(row => row[key]), key, key, backup]);
        const [snapshot] = await db.query("SELECT * FROM ??", [backup]);
        for (const row of snapshot) {
          await db.query("INSERT INTO ?? SET ? ON DUPLICATE KEY UPDATE ?", [table, row, row]);
        }
      }
      await db.query("DELETE FROM image_catalog_versions WHERE version_id=?", [version]);
    }
  });
  console.log(mode, "finished");
}
main().catch(e => { console.error(e.code || e.message); process.exitCode = 1; }).finally(closePool);
