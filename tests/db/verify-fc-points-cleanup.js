// The one-time clean-up of FC points recorded as 0 by mistake (db/fc-points-cleanup.js), on a scratch PostgreSQL
// database (PGHOST etc.; made and dropped here) and on a new fleet file alike. Takes out a 0 (and its hourly repeat)
// with real points before and after it, for a Free Company and an FC leader; keeps a 0 with nothing real after it, a 0
// before any real points, and a 0 of another value (gil); runs once only.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Client } = require('pg');
const { SqliteClient } = require('../../db/sqlite-client');
const { removeFalseFcPointZeros } = require('../../db/fc-points-cleanup');

const ROOT = path.join(__dirname, '..', '..');
const T = (h) => new Date(Date.UTC(2026, 11, 6, h)).toISOString();
// [subject_type, subject_id, metric, hour, value]
const ROWS = [
  ['fc', 1001, 'fc_points', 1, 1812001], ['fc', 1001, 'fc_points', 2, 0], ['fc', 1001, 'fc_points', 3, 0], ['fc', 1001, 'fc_points', 4, 1812001],
  ['fc', 1002, 'fc_points', 1, 50000], ['fc', 1002, 'fc_points', 2, 0],
  ['fc', 1003, 'fc_points', 1, 0], ['fc', 1003, 'fc_points', 2, 30],
  ['character', '18014498578000001', 'fc_points', 1, 200], ['character', '18014498578000001', 'fc_points', 2, 0], ['character', '18014498578000001', 'fc_points', 3, 210],
  ['character', '18014498578000001', 'gil', 1, 500], ['character', '18014498578000001', 'gil', 2, 0], ['character', '18014498578000001', 'gil', 3, 700],
];

async function run(client, label) {
  for (const [type, id, metric, h, value] of ROWS) {
    await client.query('INSERT INTO companion_metric_history (recorded_at, subject_type, subject_id, metric, value) VALUES ($1, $2, $3, $4, $5)', [T(h), type, String(id), metric, value]);
  }
  const first = await removeFalseFcPointZeros(client);
  const left = (await client.query(`SELECT subject_type, subject_id, metric, value FROM companion_metric_history ORDER BY subject_type, subject_id, metric, recorded_at`)).rows
    .map((r) => `${r.subject_type}:${String(r.subject_id).slice(-4)}:${r.metric}=${Number(r.value)}`);
  const second = await removeFalseFcPointZeros(client);
  const want = ['character:0001:fc_points=200', 'character:0001:fc_points=210', 'character:0001:gil=500', 'character:0001:gil=0', 'character:0001:gil=700',
    'fc:1001:fc_points=1812001', 'fc:1001:fc_points=1812001', 'fc:1002:fc_points=50000', 'fc:1002:fc_points=0', 'fc:1003:fc_points=0', 'fc:1003:fc_points=30'];
  return [
    [`${label}: 3 false zeros taken out (an FC's and its repeat, an FC leader's)`, first && first.removed === 3],
    [`${label}: everything else kept (a 0 with nothing after, a 0 before any points, gil): ${left.join(' ')}`, JSON.stringify(left) === JSON.stringify(want)],
    [`${label}: runs once only`, second === null],
  ];
}

(async () => {
  const checks = [];
  const settings = { host: process.env.PGHOST || '127.0.0.1', port: Number(process.env.PGPORT || 5432), user: process.env.PGUSER || 'postgres', password: process.env.PGPASSWORD };
  const admin = new Client({ ...settings, database: process.env.PGDATABASE || 'postgres' });
  await admin.connect();
  await admin.query('DROP DATABASE IF EXISTS fc_points_cleanup_check');
  await admin.query('CREATE DATABASE fc_points_cleanup_check');
  const pg = new Client({ ...settings, database: 'fc_points_cleanup_check' });
  await pg.connect();
  await pg.query(fs.readFileSync(path.join(ROOT, 'db', 'schema.sql'), 'utf8'));
  checks.push(...await run(pg, 'PostgreSQL'));
  await pg.end();
  await admin.query('DROP DATABASE fc_points_cleanup_check');
  await admin.end();

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-points-cleanup-'));
  const file = path.join(dir, 'fleet.db');
  const { DatabaseSync } = require('node:sqlite');
  const lite = new DatabaseSync(file);
  lite.exec(fs.readFileSync(path.join(ROOT, 'db', 'sqlite', 'tables.sql'), 'utf8'));
  lite.close();
  const sqlite = new SqliteClient(file);
  checks.push(...await run(sqlite, 'Fleet file'));
  await sqlite.end();
  fs.rmSync(dir, { recursive: true, force: true });

  for (const [what, ok] of checks) console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`);
  process.exit(checks.every(([, ok]) => ok) ? 0 : 1);
})().catch((err) => { console.log(`FAIL ${err.stack}`); process.exit(1); });
