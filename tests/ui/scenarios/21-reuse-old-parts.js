// Old parts are reused: when a sub is upgraded, the part that comes off can go onto another of the
// character's subs. Bex Kitteh 1's fourth sub is removed for this run, so its empty slot needs a whole
// Shark-class sub, while Sub1-Sub3 (rank 80+) each swap their Shark hull for a Whale hull. One of those
// old Shark hulls covers the new sub's hull, so Parts asks for three Shark parts to be crafted, not four.
const columnTools = require('../columns-helpers');

const CID = '18014498578000001';
let removed = null; // kept as JSON text: character ids are too large for JavaScript numbers

module.exports = async (t) => {
  const { ev, sleep, waitFor, check, nav } = t;
  const c = columnTools(t);
  await ev(`window.localStorage.clear()`);
  await nav('Parts');
  await waitFor(`[...document.querySelectorAll('button')].some(b => b.innerText.trim() === 'Detail')`, 'the Detail button', 20000);
  await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.innerText.trim() === 'Detail'); if (!b.disabled) b.click(); })()`);
  await waitFor(`document.querySelectorAll('tbody tr').length>0`, 'Parts detail rows', 20000);
  await sleep(400);
  const subs = await c.column('sub');
  const slots = await c.column('slot');
  const statuses = await c.column('status');
  const newSub = subs.map((s, i) => ({ sub: s, slot: slots[i], status: statuses[i] })).filter((r) => r.sub === 'Submersible-4');
  check(newSub.length === 4, `the empty slot needs a whole sub (${newSub.length} parts)`);
  const hull = newSub.find((r) => r.slot === 'Hull') || {};
  check(/^Reuse: Sub[1-3]'s old Hull \(once it is upgraded\)$/.test(hull.status), `its hull is an old one from an upgrade: ${hull.status}`);
  const others = newSub.filter((r) => r.slot !== 'Hull');
  check(others.every((r) => r.status === 'Needs Crafting'), 'its other three parts need crafting: ' + others.map((r) => r.status).join(', '));
  check(statuses.filter((s) => s.startsWith('Reuse:')).length === 1, 'only the one old part is reused');

  // As the plugin's: the new sub's rank reads "new" (dimmed, with a hover); covered parts are green (a reused one says
  // whose), parts to craft amber; the heading counts the parts and the subs ready for them.
  const cells = await ev(`(() => {
    const heads = [...document.querySelector('thead').querySelectorAll('th')].map((th) => th.innerText.trim().toLowerCase().replace(/[\u25B2\u25BC]/g, '').trim());
    const at = (name) => heads.indexOf(name);
    return [...document.querySelectorAll('tbody tr')].filter((tr) => tr.children[at('sub')] && tr.children[at('sub')].innerText.trim() === 'Submersible-4')
      .map((tr) => { const rank = tr.children[at('rank')].querySelector('span'); const status = tr.children[at('status')].querySelector('span');
        return { slot: tr.children[at('slot')].innerText.trim(), rank: rank && rank.innerText, rankDim: !!rank && rank.className === 'dim', rankTitle: rank && rank.title,
          status: status && status.className, statusTitle: status && status.title }; });
  })()`);
  check(cells.length === 4 && cells.every((r) => r.rank === 'new' && r.rankDim && r.rankTitle === 'A sub not built yet: its first build.'), 'the new sub\'s rank reads "new", dimmed, with a hover');
  const hullCell = cells.find((r) => r.slot === 'Hull') || {};
  check(hullCell.status === 'tone-good' && /^When Sub[1-3] gets its new Hull, its old one can go on Submersible-4\.$/.test(hullCell.statusTitle),
    `the reused hull is green and says whose: ${hullCell.statusTitle}`);
  check(cells.filter((r) => r.slot !== 'Hull').every((r) => r.status === 'tone-warn' && !r.statusTitle), 'the parts to craft are amber');
  const heading = await ev(`document.querySelector('.routes-heading').innerText`);
  check(/^\d+ parts needed, \d+ to craft$/.test(heading), `the heading counts the parts: ${heading}`);
  check(await ev(`!!document.querySelector('.routes-gain') && document.querySelector('.routes-gain').innerText.includes('1 new sub to build')`), 'the ready line counts the new sub');
  check(JSON.stringify(await ev(`[...document.querySelectorAll('button.sub-tab')].map((b) => b.innerText.trim())`)) === JSON.stringify(['Summary', 'Detail', 'Shopping List', 'Sub Rules']),
    'the tabs: Summary, Detail, Shopping List, Sub Rules');
};

module.exports.before = async (db) => {
  const { rows } = await db.query(
    `DELETE FROM companion_submarine_snapshot WHERE cid = ${CID} AND sub_name = 'Sub4' RETURNING to_jsonb(companion_submarine_snapshot)::text AS row`);
  removed = rows.map((r) => r.row);
};

module.exports.after = async (db) => {
  for (const row of removed || []) {
    await db.query(`INSERT INTO companion_submarine_snapshot SELECT * FROM jsonb_populate_record(NULL::companion_submarine_snapshot, $1::jsonb)`, [row]);
  }
};
