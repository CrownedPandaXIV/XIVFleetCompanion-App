// One-time clean-up of FC points recorded as 0 by mistake (plugin before 2.7.5): just after AutoRetainer logs a
// character in, FC Tracker can give 0 for a Free Company whose points it hasn't read yet, and the plugin recorded that
// 0, so Trends dipped by the Free Company's whole points for an hour or so. The plugin now skips those zeros; this takes
// the ones already recorded out of the Trends history: an FC points 0 with real (above 0) points recorded before it and
// after it for the same Free Company (or FC leader). A 0 with nothing real after it (an FC that really has 0 now) stays,
// as does everything else. The chart then holds the previous points until the next real ones. Runs once per database
// (remembered in fleet_economics_settings), when the app starts; on the PostgreSQL database and the fleet file alike.
// No Electron here, so it is tested on its own (tests/db/verify-fc-points-cleanup.js).

const DONE_KEY = 'fc_points_zeros_cleanup_done';

const DELETE_SQL = `
  DELETE FROM companion_metric_history
  WHERE metric = 'fc_points' AND value = 0
    AND EXISTS (SELECT 1 FROM companion_metric_history b
                WHERE b.subject_type = companion_metric_history.subject_type AND b.subject_id = companion_metric_history.subject_id
                  AND b.metric = 'fc_points' AND b.recorded_at < companion_metric_history.recorded_at AND b.value > 0)
    AND EXISTS (SELECT 1 FROM companion_metric_history a
                WHERE a.subject_type = companion_metric_history.subject_type AND a.subject_id = companion_metric_history.subject_id
                  AND a.metric = 'fc_points' AND a.recorded_at > companion_metric_history.recorded_at AND a.value > 0)`;

// Returns { removed } when it ran, null when it had run already or the database has no Trends history yet.
async function removeFalseFcPointZeros(client) {
  let done;
  try {
    done = await client.query('SELECT 1 FROM fleet_economics_settings WHERE setting_key = $1', [DONE_KEY]);
    await client.query('SELECT 1 FROM companion_metric_history WHERE 1 = 0');
  } catch {
    return null; // a database the plugin hasn't set up yet: nothing to clean
  }
  if (done.rowCount) return null;
  await client.query('BEGIN');
  try {
    const removed = await client.query(DELETE_SQL);
    await client.query(
      `INSERT INTO fleet_economics_settings (setting_key, setting_value, updated_at) VALUES ($1, 1, now())
       ON CONFLICT (setting_key) DO NOTHING`, [DONE_KEY]);
    await client.query('COMMIT');
    return { removed: removed.rowCount };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  }
}

module.exports = { removeFalseFcPointZeros, DONE_KEY, DELETE_SQL };
