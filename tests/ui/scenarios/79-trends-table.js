// Trends' table, as the plugin's: 24-hour times, the amounts at the right of their column, each column only as wide as
// what's in it, and an Export button above it (the same menu as right-clicking the table).
module.exports = async (t) => {
  const { ev, waitFor, check, nav, sleep, shot } = t;
  await nav('Trends');
  await waitFor(`[...document.querySelectorAll('.trend-segmented button')].some(b => b.innerText === 'Table')`, 'the Table button', 20000);
  await ev(`[...document.querySelectorAll('.trend-segmented button')].find(b => b.innerText === 'Table').click()`);
  await waitFor(`!!document.querySelector('.trend-table-box tbody tr')`, 'the table rows', 20000);
  await sleep(300);
  const times = await ev(`[...document.querySelectorAll('.trend-table-box tbody tr td:first-child')].slice(0, 20).map(td => td.innerText)`);
  check(times.length > 0 && times.every((x) => !/AM|PM/i.test(x) && /\d{2}:\d{2}$/.test(x)), 'the times are 24-hour: ' + JSON.stringify(times.slice(0, 3)));
  const align = await ev(`getComputedStyle(document.querySelector('.trend-table-box tbody tr td:nth-child(2)')).textAlign`);
  check(align === 'right', 'the amounts sit at the right of their column: ' + align);
  const widths = await ev(`(() => { const b = document.querySelector('.trend-table-box'); const tb = b.querySelector('table'); return [Math.round(tb.getBoundingClientRect().width), Math.round(b.getBoundingClientRect().width)]; })()`);
  check(widths[0] < widths[1] * 0.6, `the columns are only as wide as what's in them (table ${widths[0]} of ${widths[1]})`);
  const button = `[...document.querySelectorAll('.main-pane button')].find(b => b.innerText.trim() === 'Export')`;
  check(await ev(`!!${button}`), 'an Export button above the table');
  const lined = await ev(`Math.round(${button}.getBoundingClientRect().left) === Math.round(document.querySelector('.trend-table-box').getBoundingClientRect().left)`);
  check(lined, 'the Export button lines up with the table');
  await ev(`${button}.click()`);
  await waitFor(`[...document.querySelectorAll('div, button')].some(e => e.children.length === 0 && e.innerText && e.innerText.trim() === 'Copy table')`, 'the Export menu', 5000).catch(() => {});
  check(await ev(`[...document.querySelectorAll('div, button')].some(e => e.children.length === 0 && e.innerText && e.innerText.trim() === 'Copy table')`), 'Export opens the Copy table / Export to CSV menu');
  await shot('table');
};
