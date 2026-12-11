// The parity check's readers (tests/parity/parity.js): what they take as text a player reads, and what they skip.
const test = require('node:test');
const assert = require('node:assert');
const { jsStrings, csStrings, phrases } = require('./parity/parity');

const texts = (list) => list.map((s) => s.text);

test('JSX: text, read attributes and template strings; class names and logs skipped', () => {
  const src = `
    function A({ n }) {
      console.log('not shown here');
      return <div className="dim cmp-who" title="Take this build out">Builds <span>{n} of 3</span>{' '}more text</div>;
    }
    const t = \`Updated \${n} ago\`;`;
  const got = texts(jsStrings(src));
  assert.ok(got.includes('Take this build out'));
  assert.ok(got.includes('Builds'));
  assert.ok(got.includes('Updated {} ago'));
  assert.ok(!got.includes('dim cmp-who'));
  assert.ok(!got.includes('not shown here'));
});

test('JS: literals joined with + are one string', () => {
  const got = texts(jsStrings(`const s = 'Each build gets ' +\n  'its own best route.';`));
  assert.ok(got.includes('Each build gets its own best route.'));
});

test('C#: interpolations, nested strings, ## ids, joins; logs and measuring skipped', () => {
  const src = `
    Colored(Dim, $"{n} sub{(n == 1 ? "" : "s")} built");
    if (ImGui.SmallButton("Remove all builds##cmpRemoveAll")) { }
    Ui.Wrapped("Numbers as the Voyage Planner works them out. " +
               "Best route each: as the Route Finder ranks them.");
    Plugin.Log.Warning(ex, "Compare: the working out failed");
    Flow(ImGui.CalcTextSize("Longest voyage  12h  24h").X);`;
  const got = texts(csStrings(src));
  assert.ok(got.includes('{} sub{} built'));
  assert.ok(got.includes('Remove all builds'));
  assert.ok(got.includes('Numbers as the Voyage Planner works them out. Best route each: as the Route Finder ranks them.'));
  assert.ok(!got.some((t) => t.includes('working out failed')));
  assert.ok(!got.some((t) => t.includes('Longest voyage')));
});

test('phrases: cut at interpolations, two words or a loading line, code left out', () => {
  assert.deepStrictEqual(phrases('Updated {} (every {} minutes).'), []);
  assert.deepStrictEqual(phrases('{} of {} rows will be imported.'), ['rows will be imported.']);
  assert.deepStrictEqual(phrases('Loading...'), ['Loading...']);
  assert.deepStrictEqual(phrases('ddd, MMM d'), []);
  assert.deepStrictEqual(phrases('MMM d HH:mm'), []);
  assert.deepStrictEqual(phrases('Couldn\'t work out the plan: {}'), ['Couldn\'t work out the plan']);
  assert.deepStrictEqual(phrases('income-table loot-subs'), []);
  assert.deepStrictEqual(phrases('Save'), []);
});
