// The column choices shared with the plugin (shared/column-choices.js). The plugin's ColumnChoices.cs is checked
// against the same cases (tests/FleetWriterTests), so a choice made on one side reads the same on the other.
const test = require('node:test');
const assert = require('node:assert');
const { parse, write, merge } = require('../shared/column-choices');

test('a new choice with nothing saved is kept as made', () => {
  assert.deepStrictEqual(merge(null, ['Owner', 'Gil', 'Gil'], ['Owner', 'Gil', 'Status'], ['Owner', 'Gil', 'Status']),
    { shown: ['Owner', 'Gil'], known: ['Owner', 'Gil', 'Status'] });
});

test('columns this table does not have stay after the column they followed', () => {
  const old = { shown: ['Item', 'Market board', 'Need', 'Cheapest', 'Held in'], known: ['Item', 'Need', 'Held in', 'Market board', 'Cheapest'] };
  // The table without prices: Market board and Cheapest aren't in it.
  assert.deepStrictEqual(merge(old, ['Need', 'Item'], ['Item', 'Need', 'Held in'], ['Item', 'Need', 'Held in']),
    { shown: ['Need', 'Cheapest', 'Item', 'Market board'], known: ['Item', 'Need', 'Held in', 'Market board', 'Cheapest'] });
  // One the table has but left out is hidden, not kept.
  assert.deepStrictEqual(merge({ shown: ['A', 'B', 'X'], known: [] }, ['A'], ['A', 'B'], ['A', 'B']).shown, ['A', 'X']);
  // One at the very start goes back at the start.
  assert.deepStrictEqual(merge({ shown: ['X', 'A', 'B'], known: [] }, ['B', 'A'], ['A', 'B'], ['A', 'B']).shown, ['X', 'B', 'A']);
});

test('read and written as JSON; anything else reads as nothing', () => {
  const choice = { shown: ['Owner', 'Gil'], known: ['Owner'] };
  assert.deepStrictEqual(parse(write(choice)), choice);
  assert.strictEqual(parse(''), null);
  assert.strictEqual(parse('not json'), null);
  assert.strictEqual(parse('{"known":[]}'), null);
  assert.deepStrictEqual(parse('{"shown":["A",3],"known":"x"}'), { shown: ['A'], known: [] });
});
