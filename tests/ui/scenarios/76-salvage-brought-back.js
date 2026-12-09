// Salvage brought back: under the Salvage page's total ("Brought back since Oct 7, 2026: X gil, N pieces from N
// voyages.") with each month on hover and a line per account, and on the Summary under Salvage Held, in a smaller font.
// Voyages of two Free Companies on different accounts are added, in two months; the expected figures are worked out here in SQL, apart from the app's own sums.
let expected = null;

module.exports = async (t) => {
  const { ev, waitFor, check, nav, shot } = t;
  const fmt = (n) => Number(n).toLocaleString('en-US');
  const since = new Date(expected.since).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  await nav('Salvage');
  await waitFor(`!!document.querySelector('.main-pane .brought-back')`, 'the brought-back line', 20000);
  const line = await ev(`document.querySelector('.main-pane .brought-back').innerText`);
  const plural = (n, one, many) => `${fmt(n)} ${Number(n) === 1 ? one : many}`;
  check(line === `Brought back since ${since}: ${fmt(expected.gil)} gil, ${plural(expected.pieces, 'piece', 'pieces')} from ${plural(expected.voyages, 'voyage', 'voyages')}.`,
    `the Salvage page's brought-back line: ${JSON.stringify(line)}`);
  const hover = await ev(`document.querySelector('.main-pane .brought-back').title`);
  const months = hover.split('\n');
  check(months[0] === 'Brought back each month:' && months.length === expected.months + 1, `one hover line a month: ${JSON.stringify(hover)}`);
  check(months.slice(1).every((m) => /^[A-Z][a-z]{2} \d{4}: [\d,]+ gil \([\d,]+ pieces?, [\d,]+ voyages?\)$/.test(m)), 'each month with its gil, pieces and voyages');
  const sum = months.slice(1).reduce((s, m) => s + Number(/: ([\d,]+) gil/.exec(m)[1].replace(/,/g, '')), 0);
  check(sum === Number(expected.gil), `the months add up to the total (${sum})`);
  const accounts = await ev(`(document.querySelector('.main-pane .brought-back-accounts') || {}).innerText || ''`);
  if (expected.accounts > 1) {
    check(accounts.split(' · ').length === expected.accounts, `a figure per account: ${JSON.stringify(accounts)}`);
    const accountSum = accounts.split(' · ').reduce((s, a) => s + Number(/: ([\d,]+) gil$/.exec(a)[1].replace(/,/g, '')), 0);
    check(accountSum === Number(expected.gil), `the accounts add up to the total (${accountSum})`);
  } else {
    check(accounts === '', 'one account: no split');
  }
  await shot('salvage');

  await nav('Summary');
  await waitFor(`!!document.querySelector('.subs-now-tile .brought-back')`, 'the brought-back line on the Summary', 20000);
  const summary = await ev(`document.querySelector('.subs-now-tile .brought-back').innerText`);
  check(summary === `Brought back since ${since}: ${fmt(expected.gil)} gil`, `the Summary's line under Salvage Held: ${JSON.stringify(summary)}`);
  check(await ev(`!!document.querySelector('.subs-now-salvage + .brought-back')`), 'right under Salvage Held');
  check(await ev(`parseFloat(getComputedStyle(document.querySelector('.subs-now-tile .brought-back')).fontSize) < parseFloat(getComputedStyle(document.querySelector('.subs-now-salvage')).fontSize)`),
    'in a smaller font');
  check(await ev(`document.querySelector('.subs-now-tile .brought-back').title`) === hover, 'with the same months on hover');
  await shot('summary');
};

module.exports.before = async (db) => {
  const fcs = (await db.query(`SELECT DISTINCT ON (account_label) fc_id::text AS fc_id FROM companion_character_current
    WHERE fc_id IS NOT NULL AND account_label IS NOT NULL ORDER BY account_label, cid LIMIT 2`)).rows.map((r) => r.fc_id);
  await db.query(`
    INSERT INTO companion_voyage_loot (fc_id, sub_register, returned_at, sector, sub_name, primary_item, primary_count, additional_item, additional_count)
    VALUES ($1, 99, date_trunc('month', now()) - interval '20 days', 1, 'Brought Back Test', 22500, 3, 22507, 1),
           ($1, 99, date_trunc('month', now()) - interval '20 days', 2, 'Brought Back Test', 5111, 2, NULL, NULL),
           ($2, 98, date_trunc('month', now()) + interval '2 days', 1, 'Brought Back Test', 22504, 2, NULL, NULL)
    ON CONFLICT DO NOTHING`, [fcs[0], fcs[1] || fcs[0]]);
  const drops = `SELECT fc_id, sub_register, returned_at, primary_item AS item, coalesce(primary_count, 0) AS n FROM companion_voyage_loot
                 UNION ALL SELECT fc_id, sub_register, returned_at, additional_item, coalesce(additional_count, 0) FROM companion_voyage_loot`;
  const price = `(VALUES (22500, 8000), (22501, 9000), (22502, 10000), (22503, 13000), (22504, 27000), (22505, 28500), (22506, 30000), (22507, 34500)) AS p(id, gil)`;
  const first = (await db.query(`SELECT min(d.returned_at) AS since FROM (${drops}) d JOIN ${price} ON p.id = d.item WHERE d.n > 0`)).rows[0].since;
  const totals = (await db.query(`
    SELECT coalesce(sum(d.n * p.gil), 0)::bigint AS gil, coalesce(sum(d.n) FILTER (WHERE p.id IS NOT NULL), 0)::bigint AS pieces,
           count(DISTINCT (d.fc_id, d.sub_register, d.returned_at)) AS voyages,
           count(DISTINCT to_char(d.returned_at, 'YYYY-MM')) AS months
    FROM (${drops}) d LEFT JOIN ${price} ON p.id = d.item WHERE d.returned_at >= $1`, [first])).rows[0];
  const accounts = (await db.query(`
    SELECT count(DISTINCT coalesce(c.account_label, '')) AS n FROM (SELECT DISTINCT fc_id FROM companion_voyage_loot WHERE returned_at >= $1) l
    LEFT JOIN companion_character_current c ON c.fc_id = l.fc_id`, [first])).rows[0].n;
  expected = { since: first, gil: totals.gil, pieces: totals.pieces, voyages: Number(totals.voyages), months: Number(totals.months), accounts: Number(accounts) };
};
