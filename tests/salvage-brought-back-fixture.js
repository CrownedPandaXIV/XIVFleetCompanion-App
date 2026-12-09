// Salvage brought back for made-up fleets, for the plugin's SalvageBroughtBack.Work to be checked against: the voyages
// (as the query gives them, with the account each one counts on) and the app's answers (characters/salvage-brought-back.js).
//
//   node tests/salvage-brought-back-fixture.js ../XIVFleetCompanion/tests/FleetWriterTests/salvage-brought-back-fixture.json
//
// Times are at noon UTC mid-month, so each falls in the same month whatever the time zone. No database needed.
const fs = require('fs');
const { broughtBack, monthsText } = require('../characters/salvage-brought-back');

const at = (y, m, d = 15) => new Date(Date.UTC(y, m - 1, d, 12)).toISOString();

const CASES = [
  { name: 'nothing brought back', voyages: [{ returned_at: at(2026, 9), salvage_pieces: 0, gil: 0, account: 'Main' }] },
  {
    name: 'two accounts, an FC outside the Roster, voyages before the first salvage left out',
    voyages: [
      { returned_at: at(2026, 6), salvage_pieces: 0, gil: 0, account: 'Main' },
      { returned_at: at(2026, 10, 7), salvage_pieces: 3, gil: 30000, account: 'Main' },
      { returned_at: at(2026, 10, 20), salvage_pieces: 0, gil: 0, account: 'Main' },
      { returned_at: at(2026, 11, 2), salvage_pieces: 1, gil: 34500, account: 'Alt' },
      { returned_at: at(2026, 11, 14), salvage_pieces: 2, gil: 18000, account: null },
      { returned_at: at(2027, 1, 10), salvage_pieces: 1234, gil: 12345678, account: 'Alt' },
    ],
  },
  { name: 'one voyage, one piece', voyages: [{ returned_at: at(2026, 12, 3), salvage_pieces: 1, gil: 8000, account: null }] },
];

const out = {
  about: 'Made by the app (tests/salvage-brought-back-fixture.js); the plugin checks SalvageBroughtBack.Work against it.',
  cases: CASES.map((c) => {
    const accountOf = new Map(c.voyages.map((v, i) => [String(i), v.account]));
    const rows = c.voyages.map((v, i) => ({ ...v, fc_id: String(i) }));
    const b = broughtBack(rows, accountOf);
    return { name: c.name, voyages: c.voyages, expected: b && { ...b, hover: monthsText(b) } };
  }),
};

const file = process.argv[2];
if (file) fs.writeFileSync(file, `${JSON.stringify(out, null, 2)}\n`);
else console.log(`${out.cases.length} cases worked out.`);
