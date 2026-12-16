// The tables' column choices, shared by the app and every PC running the plugin (tier3_settings "columns:<table>",
// read through fleet_column_choices_view): the columns shown, in order, and the ones the table knew when they were
// chosen (a column added since shows until it's hidden). A table's own columns by label, as the app's and the plugin's
// keys differ but their labels match (the parity check); one added from the master list by its key ("x_gil"), the same
// on both, as its label can be one of the table's own. As the plugin's ColumnChoices.cs: both are checked against the
// same cases.

const PREFIX = 'columns:';

function parse(text) {
  if (!text) return null;
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== 'object' || !Array.isArray(value.shown)) return null;
    const strings = (list) => (Array.isArray(list) ? list.filter((x) => typeof x === 'string') : []);
    return { shown: strings(value.shown), known: strings(value.known) };
  } catch {
    return null;
  }
}

function write(choice) {
  return JSON.stringify({ shown: choice.shown, known: choice.known });
}

// A new choice made on one table (shown: its labels in order; labels: every column it has; known: its own columns),
// keeping what the saved choice says about columns this table doesn't have (another version of it, with prices or
// Look ahead, or the plugin's): each stays after the column it followed.
function merge(old, shown, labels, known) {
  const result = [...new Set(shown)];
  if (old) {
    const have = new Set(labels);
    old.shown.forEach((label, i) => {
      if (have.has(label) || result.includes(label)) return;
      const before = old.shown.slice(0, i).reverse().find((x) => result.includes(x));
      result.splice(before === undefined ? 0 : result.indexOf(before) + 1, 0, label);
    });
  }
  const knownAll = [...new Set([...((old && old.known) || []), ...known])];
  return { shown: result, known: knownAll };
}

module.exports = { PREFIX, parse, write, merge };
