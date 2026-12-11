// "Updated 12s ago (every 5 minutes)." under each page's controls, as the plugin's, on the pages the plugin shows it, on
// the plugin's schedule: Subs every 30 seconds; characters, Free Companies, retainers and PCs every minute; the rest
// every 5 minutes. The Summary says only "Updated 12s ago" (the schedule is in its hover).
module.exports = async (t) => {
  const { ev, waitFor, check, nav, shot } = t;
  const pages = ['Summary', 'Trends', 'Subs', 'Route Optimization', 'Parts', 'Supplies', 'Salvage', 'Character Roster',
    'Retainers', 'Free Companies', 'PCs', 'Income', 'Gil & Market'];
  for (const page of pages) {
    await nav(page);
    const found = await waitFor(`!!document.querySelector('.main-pane .updated-line')`, `the Updated line on ${page}`, 20000).then(() => true, () => false);
    const text = found ? await ev(`document.querySelector('.main-pane .updated-line').innerText`) : '';
    const every = page === 'Summary' ? '' : page === 'Subs' ? ' (every 30 seconds).'
      : ['Character Roster', 'Retainers', 'Free Companies', 'PCs'].includes(page) ? ' (every minute).' : ' (every 5 minutes).';
    check(new RegExp(`^Updated \\d+s ago${every.replace(/[().]/g, '\\$&')}$`).test(text), `${page} shows when it was updated and how often: ${JSON.stringify(text)}`);
    if (page === 'Subs') await shot('subs');
  }
  await nav('Inventory');
  await ev(`[...document.querySelectorAll('.main-pane button.sub-tab')].find(b => b.textContent.trim() === 'Fleet').click()`);
  const found = await waitFor(`!!document.querySelector('.main-pane .updated-line')`, 'the Updated line on Inventory, Fleet', 20000).then(() => true, () => false);
  check(found, 'Inventory, Fleet shows when it was updated');
  await t.sleep(2200);
  const later = await ev(`document.querySelector('.main-pane .updated-line').innerText`);
  check(/^Updated [2-9]s ago/.test(later), 'the time counts up on its own: ' + JSON.stringify(later));

  // A change saved shows on the page's edit line, as the plugin's: "Saved: the Income window." beside the window choice.
  await nav('Income');
  await waitFor(`!!document.querySelector('.income-controls select')`, 'the Income window choice', 20000);
  const sel = `document.querySelector('.income-controls select')`;
  const before = await ev(`${sel}.value`);
  const other = await ev(`[...${sel}.options].map(o => o.value).find(v => v !== ${sel}.value)`);
  const pick = (v) => ev(`(() => { const s = ${sel}; const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(s, ${JSON.stringify(String(v))}); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await pick(other);
  const line = `(document.querySelector('.income-controls .edit-line') || {}).innerText`;
  await waitFor(`${line} === 'Saved: the Income window.'`, 'the Saved line', 15000).catch(() => {});
  check(await ev(line) === 'Saved: the Income window.', 'saving the Income window says so beside it: ' + JSON.stringify(await ev(line)));
  await pick(before);
  await waitFor(`${line} === 'Saved: the Income window.' && ${sel}.value === ${JSON.stringify(before)}`, 'the window put back', 15000).catch(() => {});
};
