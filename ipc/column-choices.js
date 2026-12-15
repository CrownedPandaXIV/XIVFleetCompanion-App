// The tables' column choices, kept in the database so the app and the plugin show the same columns
// (shared/column-choices.js; the plugin's FleetEdits.SaveColumnChoice and FleetReader.ReadColumnChoices).
const { ipcMain } = require('electron');
const { withClient } = require('../db');
const { PREFIX, parse, write, merge } = require('../shared/column-choices');

const listOf = (value) => (Array.isArray(value) ? value.filter((x) => typeof x === 'string' && x.length <= 200).slice(0, 300) : []);
const tableName = (value) => (typeof value === 'string' && /^[A-Za-z0-9]{1,80}$/.test(value) ? value : null);

// Every table's choice, by table name.
ipcMain.handle('get-column-choices', async () => withClient(async (client) => {
  const { rows } = await client.query('SELECT choice, value FROM fleet_column_choices_view');
  const choices = {};
  for (const r of rows) {
    const choice = String(r.choice || '').startsWith(PREFIX) ? parse(r.value) : null;
    if (choice) choices[r.choice.slice(PREFIX.length)] = choice;
  }
  return { success: true, choices };
}, (err) => ({ success: false, error: err.message })));

// A table's new choice (shown: labels in order; labels: every column it has; known: its own columns), merged with the
// saved one; or reset: removed, so every PC shows the table's own columns again. Answers the choice now saved.
// One save at a time, in the order made (moving columns one after another sends several).
let queue = Promise.resolve();
ipcMain.handle('save-column-choice', async (event, input = {}) => {
  const table = tableName(input.table);
  if (!table) return { success: false, error: 'Not a table.' };
  const done = queue.then(() => saveChoice(table, input));
  queue = done.catch(() => {});
  return done;
});

function saveChoice(table, input) {
  const key = PREFIX + table;
  return withClient(async (client) => {
    if (input.reset) {
      await client.query('DELETE FROM tier3_settings WHERE setting_key = $1', [key]);
      return { success: true, choice: null };
    }
    const { rows } = await client.query('SELECT setting_value FROM tier3_settings WHERE setting_key = $1', [key]);
    const choice = merge(rows.length ? parse(rows[0].setting_value) : null, listOf(input.shown), listOf(input.labels), listOf(input.known));
    await client.query(
      `INSERT INTO tier3_settings (setting_key, setting_value, updated_at) VALUES ($1, $2, now())
       ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_at = now()`, [key, write(choice)]);
    return { success: true, choice };
  }, (err) => ({ success: false, error: err.message }));
}
