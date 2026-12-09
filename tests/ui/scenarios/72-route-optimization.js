// Route Optimization, as the plugin's: the count heading, what switching them all would make, the note, a Rank
// column, the map's number before the current route, and why a blank gain is blank on hover.
module.exports = async (t) => {
  const { ev, waitFor, check, nav, shot } = t;
  await nav('Route Optimization');
  await waitFor(`document.querySelectorAll('tbody tr').length > 0`, 'the subs to switch', 20000);
  const heading = await ev(`document.querySelector('.routes-heading').innerText.trim()`);
  const rows = await ev(`document.querySelectorAll('tbody tr').length`);
  const m = /^(\d+) subs? (?:isn't|aren't) on the best route for (?:its|their) rank$/.exec(heading);
  check(!!m && Number(m[1]) === rows, `the heading counts the subs to switch (${rows}): "${heading}"`);
  const gain = await ev(`(() => { const g = document.querySelector('.routes-gain'); return g ? g.innerText.trim() : null; })()`);
  check(gain === null || /^Switching them all would make about [\d,]+ more gil a day\.$/.test(gain), `what switching them all would make: "${gain}"`);
  const heads = await ev(`[...document.querySelector('thead').querySelectorAll('th')].map(th => th.textContent.replace(/[▲▼]/g, '').trim().toLowerCase())`);
  check(heads[2] === 'rank', 'a Rank column after Sub: ' + JSON.stringify(heads));
  const rank = await ev(`document.querySelector('tbody tr').children[2].innerText.trim()`);
  check(/^\d+$/.test(rank), `the rank is a number: "${rank}"`);
  const map = await ev(`(() => { const s = document.querySelector('tbody .route-map'); return s ? { text: s.innerText.trim(), title: s.title } : null; })()`);
  check(!map || (/^\d+ ·$/.test(map.text) && map.title.length > 0), 'the map number before the current route, its name on hover: ' + JSON.stringify(map));
  const blank = await ev(`(() => { const i = [...document.querySelector('thead').querySelectorAll('th')].findIndex(th => th.textContent.trim().toLowerCase().startsWith('gil/day gain'));
    const td = [...document.querySelectorAll('tbody tr')].map(r => r.children[i]).find(td => td && td.innerText.trim() === '—');
    return td ? td.querySelector('span').title : null; })()`);
  check(blank === null || /can't be worked out/.test(blank), 'a blank gain says why on hover: ' + JSON.stringify(blank));
  check(/^Subs from rank 85 whose route isn't Fight Club's best/.test(await ev(`document.querySelector('.supplies-note').innerText.trim()`)), 'the note says what is listed');
  await shot('route-optimization');
};
