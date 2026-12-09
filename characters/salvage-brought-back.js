// Salvage brought back (the Salvage page and the Summary): the salvage every voyage brought back, over all the
// voyages recorded (companion_voyage_loot, from Submarine Tracker), valued at the fixed salvage prices. It doesn't
// drop when salvage is sold or moved to another character, unlike what's held. Kept free of Electron so it can be
// unit tested (tests/salvage-brought-back.test.js); the plugin's SalvageBroughtBack.cs is its twin.

// The query: one row per voyage, with its salvage pieces and their gil. Plain SQL that runs on PostgreSQL and the
// fleet file alike.
function broughtBackSql(prices) {
  const ids = Object.keys(prices).map(Number);
  const pieces = (item, count) => `CASE WHEN l.${item} IN (${ids.join(', ')}) THEN coalesce(l.${count}, 0) ELSE 0 END`;
  const gil = (item, count) => `CASE l.${item} ${ids.map((id) => `WHEN ${id} THEN ${prices[id]}`).join(' ')} ELSE 0 END * coalesce(l.${count}, 0)`;
  return `
    SELECT l.fc_id::text AS fc_id, l.sub_register::text AS sub_register, l.returned_at,
           sum(${pieces('primary_item', 'primary_count')} + ${pieces('additional_item', 'additional_count')}) AS salvage_pieces,
           sum(${gil('primary_item', 'primary_count')} + ${gil('additional_item', 'additional_count')}) AS gil
    FROM companion_voyage_loot l
    GROUP BY l.fc_id, l.sub_register, l.returned_at`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// voyages: the query's rows. accountOf: fc_id -> account label (null: no label, or the FC isn't in the Roster any
// more). Returns null before any voyage brought salvage back, else
//   { since (ms, the first voyage that brought salvage back), gil, pieces, voyages (every voyage since then),
//     months: [{ key: 'YYYY-MM', label: 'Oct 2026', gil, pieces, voyages }] oldest first (local time),
//     accounts: [{ label (null: Ungrouped), gil, pieces, voyages }] by name, Ungrouped last }.
function broughtBack(voyages, accountOf) {
  const rows = voyages.map((v) => ({
    fcId: String(v.fc_id), at: new Date(v.returned_at).getTime(), pieces: Number(v.salvage_pieces) || 0, gil: Number(v.gil) || 0,
  }));
  const withSalvage = rows.filter((r) => r.pieces > 0);
  if (!withSalvage.length) return null;
  const since = Math.min(...withSalvage.map((r) => r.at));
  const total = { since, gil: 0, pieces: 0, voyages: 0 };
  const months = new Map();
  const accounts = new Map();
  const add = (into, r) => { into.gil += r.gil; into.pieces += r.pieces; into.voyages += 1; };
  for (const r of rows) {
    if (r.at < since) continue;
    add(total, r);
    const d = new Date(r.at);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (!months.has(key)) months.set(key, { key, label: `${MONTHS[d.getMonth()]} ${d.getFullYear()}`, gil: 0, pieces: 0, voyages: 0 });
    add(months.get(key), r);
    const label = accountOf.get(r.fcId) || null;
    if (!accounts.has(label)) accounts.set(label, { label, gil: 0, pieces: 0, voyages: 0 });
    add(accounts.get(label), r);
  }
  const byLabel = (a, b) => (a.label === null ? 1 : b.label === null ? -1 : a.label.localeCompare(b.label));
  return {
    ...total,
    months: [...months.values()].sort((a, b) => (a.key < b.key ? -1 : 1)),
    accounts: [...accounts.values()].sort(byLabel),
  };
}

// fc_id -> account label: the account of the character the FC's chest is counted on (characters/fc-chest.js), so a
// Free Company with members on two accounts counts on one of them.
function accountsByFc(characters, holders) {
  const byCid = new Map(characters.map((c) => [String(c.cid), c]));
  const out = new Map();
  for (const [fcId, cid] of holders) out.set(fcId, (byCid.get(cid) || {}).account_label || null);
  return out;
}

// The hover: one line a month.
const count = (n, one, many) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
function monthsText(b) {
  return ['Brought back each month:', ...b.months.map((m) => `${m.label}: ${m.gil.toLocaleString('en-US')} gil (${count(m.pieces, 'piece', 'pieces')}, ${count(m.voyages, 'voyage', 'voyages')})`)].join('\n');
}

module.exports = { broughtBackSql, broughtBack, accountsByFc, monthsText };
