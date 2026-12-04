// Summary → Subs, as the plugin's Summary Subs box: how many are back, how many are out with the next one back
// counting down, and how many are in port. One of Bex Kitteh 1's subs is set back an hour ago and another due in
// 30 minutes for the run (put back after); the counts are worked out from the database.
const BEX = '18014498578000001';
let was = [];

module.exports = async (t) => {
  const { ev, waitFor, check, nav } = t;
  await nav('Summary');
  await waitFor(`!!document.querySelector('.subs-now-tile .subs-now-out')`, 'the Subs tile', 20000);
  const db = (await t.query(`SELECT count(*) FILTER (WHERE return_time > 0 AND return_time <= extract(epoch FROM now()))::int AS back,
      count(*) FILTER (WHERE return_time > extract(epoch FROM now()))::int AS out, count(*) FILTER (WHERE return_time <= 0)::int AS port,
      min(return_time) FILTER (WHERE return_time > extract(epoch FROM now()))::bigint AS next
    FROM companion_submarine_snapshot WHERE level > 0`))[0];
  const tile = await ev(`(() => { const t = document.querySelector('.subs-now-tile'); return { value: t.children[1].innerText.trim(),
    out: t.querySelector('.subs-now-out').innerText.trim(), port: (t.querySelector('.subs-now-port') || {}).innerText || '' }; })()`);
  check(tile.value === (db.back ? `${db.back.toLocaleString()} back` : 'None back'), `how many are back: "${tile.value}" (${db.back})`);
  const m = tile.out.match(/^([\d,]+) out, the next back in (\d+:\d\d)$/);
  const left = Number(db.next) - Math.floor(Date.now() / 1000);
  check(m && Number(m[1].replace(/,/g, '')) === db.out && left > 1500 && left <= 1800 && /^(29|30):\d\d$/.test(m[2]),
    `how many are out, the next back counting down: "${tile.out}" (${db.out} out, next in ${left}s)`);
  check(tile.port === `${db.port.toLocaleString()} in port (not sent out)`, `how many are in port: "${tile.port}" (${db.port})`);
  const first = tile.out;
  await new Promise((r) => setTimeout(r, 2200));
  check(await ev(`document.querySelector('.subs-now-tile .subs-now-out').innerText.trim()`) !== first, 'the countdown runs');
};

module.exports.before = async (pg) => {
  was = (await pg.query(`SELECT sub_name, return_time FROM companion_submarine_snapshot WHERE cid = ${BEX} AND sub_name IN ('Sub1', 'Sub2')`)).rows;
  await pg.query(`UPDATE companion_submarine_snapshot SET return_time = floor(extract(epoch FROM now() - interval '1 hour')) WHERE cid = ${BEX} AND sub_name = 'Sub2'`);
  await pg.query(`UPDATE companion_submarine_snapshot SET return_time = floor(extract(epoch FROM now() + interval '30 minutes')) WHERE cid = ${BEX} AND sub_name = 'Sub1'`);
};

module.exports.after = async (pg) => {
  for (const r of was) await pg.query(`UPDATE companion_submarine_snapshot SET return_time = $1 WHERE cid = ${BEX} AND sub_name = $2`, [r.return_time, r.sub_name]);
};
