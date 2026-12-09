// Subs and Parts Detail, as the plugin's: one table per account (not one per character), Character the first column,
// each character named once (on its first row), and the account's heading with how many rows it holds.
module.exports = async (t) => {
  const { ev, waitFor, check, nav, clickText, sleep } = t;
  const layout = (noun) => ev(`(() => {
    const groups = [...document.querySelectorAll('.account-group')];
    return groups.map((g) => {
      const tables = g.querySelectorAll('table');
      const heads = [...g.querySelectorAll('thead th')].map((th) => th.innerText.trim().toLowerCase().replace(/[\\u25B2\\u25BC]/g, '').trim()).filter(Boolean);
      const rows = [...g.querySelectorAll('tbody tr')];
      const names = rows.map((tr) => tr.children[heads.indexOf('character')].innerText.trim());
      const named = names.filter(Boolean);
      return { heading: g.querySelector('h2').innerText.trim(), tables: tables.length, first: heads[0], rows: rows.length,
        namedOnce: new Set(named).size === named.length, blanks: names.length - named.length };
    });
  })()`);

  await ev(`window.localStorage.clear()`);
  await nav('Subs');
  await waitFor(`document.querySelectorAll('.account-group tbody tr').length > 0`, 'the subs', 20000);
  const subs = await layout();
  check(subs.length > 0 && subs.every((g) => g.tables === 1), `Subs: one table per account (${subs.map((g) => g.tables).join(', ')})`);
  check(subs.every((g) => g.first === 'character'), 'Subs: Character is the first column');
  check(subs.every((g) => g.namedOnce && g.blanks > 0), 'Subs: each character is named once, on its first sub');
  check(subs.every((g) => new RegExp(`^acct\\d · ${g.rows} subs?$`).test(g.heading)), `Subs: the account's heading counts its subs: ${subs.map((g) => g.heading).join(' | ')}`);

  await nav('Parts');
  await waitFor(`[...document.querySelectorAll('button.sub-tab')].some((b) => b.innerText.trim() === 'Detail')`, 'the Parts tabs', 20000);
  await clickText('button.sub-tab', 'Detail');
  await waitFor(`document.querySelectorAll('.account-group tbody tr').length > 0`, 'the parts', 20000);
  await sleep(300);
  const parts = await layout();
  check(parts.length > 0 && parts.every((g) => g.tables === 1 && g.first === 'character' && g.namedOnce),
    'Parts Detail: one table per account, Character first, each character named once');
  check(parts.every((g) => new RegExp(`^acct\\d · ${g.rows} parts?$`).test(g.heading)), `Parts Detail: the account's heading counts its parts: ${parts.map((g) => g.heading).join(' | ')}`);
};
