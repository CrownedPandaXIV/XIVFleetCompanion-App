const test = require('node:test');
const assert = require('node:assert');
const { broughtBack, accountsByFc, monthsText, broughtBackSql } = require('../characters/salvage-brought-back');
const { chestHolders } = require('../characters/fc-chest');

const at = (y, m, d) => new Date(y, m - 1, d, 12).toISOString();

test('nothing brought back yet: null', () => {
  assert.strictEqual(broughtBack([], new Map()), null);
  assert.strictEqual(broughtBack([{ fc_id: '1', returned_at: at(2026, 9, 1), salvage_pieces: '0', gil: '0' }], new Map()), null);
});

test('totals from the first voyage that brought salvage back, per month and per account', () => {
  const voyages = [
    { fc_id: '900', returned_at: at(2026, 6, 3), salvage_pieces: '0', gil: '0' }, // before any salvage: left out
    { fc_id: '900', returned_at: at(2026, 10, 7), salvage_pieces: '3', gil: '30000' },
    { fc_id: '900', returned_at: at(2026, 10, 20), salvage_pieces: '0', gil: '0' }, // counted as a voyage
    { fc_id: '901', returned_at: at(2026, 11, 2), salvage_pieces: '2', gil: '69000' },
    { fc_id: '902', returned_at: at(2026, 11, 5), salvage_pieces: '1', gil: '8000' }, // FC not in the Roster
  ];
  const characters = [
    { cid: 1, name: 'Aki', fc_id: 900, sort_index: 1, account_label: 'Main' },
    { cid: 2, name: 'Bex', fc_id: 901, sort_index: 2, account_label: 'Alt' },
  ];
  const b = broughtBack(voyages, accountsByFc(characters, chestHolders(characters)));
  assert.strictEqual(b.since, new Date(at(2026, 10, 7)).getTime());
  assert.deepStrictEqual([b.gil, b.pieces, b.voyages], [107000, 6, 4]);
  assert.deepStrictEqual(b.months.map((m) => [m.label, m.gil, m.pieces, m.voyages]), [['Oct 2026', 30000, 3, 2], ['Nov 2026', 77000, 3, 2]]);
  assert.deepStrictEqual(b.accounts.map((a) => [a.label, a.gil, a.pieces, a.voyages]), [['Alt', 69000, 2, 1], ['Main', 30000, 3, 2], [null, 8000, 1, 1]]);
  assert.strictEqual(monthsText(b), 'Brought back each month:\nOct 2026: 30,000 gil (3 pieces, 2 voyages)\nNov 2026: 77,000 gil (3 pieces, 2 voyages)');
});

test('the query prices each salvage item', () => {
  const sql = broughtBackSql({ 22500: 8000, 22507: 34500 });
  assert.match(sql, /WHEN 22500 THEN 8000 WHEN 22507 THEN 34500/);
  assert.match(sql, /IN \(22500, 22507\)/);
});
