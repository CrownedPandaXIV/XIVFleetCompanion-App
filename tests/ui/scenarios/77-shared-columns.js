// Column choices are shared with the plugin and the other PCs (shared/column-choices.js): a column hidden in the app
// is saved in the database by its label, and a choice saved there (as the plugin saves one) is what the app shows.
module.exports = async (t) => {
  const { ev, waitFor, check, nav, query } = t;
  // The first table's (there's one per account).
  const headers = () => ev(`[...document.querySelector('table').querySelectorAll('thead th')].map((th) => th.textContent.replace(/[▲▼]/g, '').trim()).filter(Boolean)`);

  await nav('Retainers');
  await waitFor(`document.querySelectorAll('tbody tr').length > 0`, 'the Retainers', 20000);
  check((await headers()).includes('Gil'), `the Retainers show Gil to begin with (${(await headers()).join(', ')})`);

  // Hide Gil in the app: saved for everyone, by label.
  await ev(`[...document.querySelectorAll('.column-chooser-wrap button')].find((b) => b.textContent === 'Columns').click()`);
  await waitFor(`!!document.querySelector('.column-chooser-row[data-column="gil"]')`, 'the Columns menu', 5000);
  await ev(`document.querySelector('.column-chooser-row[data-column="gil"] button[title="Hide this column"]').click()`);
  await waitFor(`![...document.querySelectorAll('table thead th')].some((th) => th.textContent.trim() === 'Gil')`, 'Gil hidden', 5000);
  let row = [];
  for (let i = 0; i < 20 && !row.length; i++) {
    row = await query(`SELECT setting_value FROM tier3_settings WHERE setting_key = 'columns:retainers'`);
    if (!row.length) await t.sleep(250);
  }
  const savedChoice = row.length ? JSON.parse(row[0].setting_value) : null;
  check(savedChoice && savedChoice.shown.includes('Owner') && !savedChoice.shown.includes('Gil') && savedChoice.known.includes('Gil'),
    `hiding a column saves the choice in the database by label (${row.length ? row[0].setting_value : 'nothing saved'})`);

  // A choice saved as the plugin saves it (only Retainer and Status, Status first) is what the app shows next time.
  await query(`UPDATE tier3_settings SET setting_value = '{"shown":["Status","Retainer"],"known":["Owner","Retainer","Class/Level","Gil","Avg ilvl","Venture type","Status","Gear target"]}'
    WHERE setting_key = 'columns:retainers'`);
  await nav('Character Roster');
  await waitFor(`!!document.querySelector('tr[data-cid]')`, 'the Roster', 20000);
  await nav('Retainers');
  await waitFor(`(() => { const h = [...document.querySelector('table').querySelectorAll('thead th')].map((th) => th.textContent.replace(/[▲▼]/g, '').trim()).filter(Boolean);
    return h.length === 2 && h[0] === 'Status' && h[1] === 'Retainer'; })()`, 'the shared choice shown', 10000).catch(() => {});
  const now = await headers();
  check(now.length === 2 && now[0] === 'Status' && now[1] === 'Retainer', `a choice saved in the database (by the plugin) is the one shown (${now.join(', ')})`);
  await t.shot('retainers-shared-columns');

  // Reset columns: the table's own columns again, for everyone.
  await ev(`[...document.querySelectorAll('.column-chooser-wrap button')].find((b) => b.textContent === 'Columns').click()`);
  await waitFor(`[...document.querySelectorAll('.column-chooser button')].some((b) => b.textContent === 'Reset columns' && !b.disabled)`, 'Reset columns', 5000);
  await ev(`[...document.querySelectorAll('.column-chooser button')].find((b) => b.textContent === 'Reset columns').click()`);
  await waitFor(`[...document.querySelectorAll('table thead th')].some((th) => th.textContent.trim() === 'Gil')`, 'the own columns back', 5000);
  let left = [{}];
  for (let i = 0; i < 20 && left.length; i++) {
    left = await query(`SELECT 1 FROM tier3_settings WHERE setting_key = 'columns:retainers'`);
    if (left.length) await t.sleep(250);
  }
  check(left.length === 0, 'Reset columns removes the shared choice, so every PC shows the own columns again');
};
