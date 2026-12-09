// Subs and Parts Detail are one table (per account while grouped), with each character named once, on its first
// row. This gives a page expression for the body rows of one character, across those tables.
module.exports = (character) => `(() => {
  const name = ${JSON.stringify(character)};
  const rows = [];
  let current = null;
  for (const table of document.querySelectorAll('table')) {
    const heads = [...table.querySelectorAll('thead th')].map((th) => th.innerText.trim().toLowerCase().replace(/[\\u25B2\\u25BC]/g, '').trim());
    const i = heads.indexOf('character');
    if (i < 0) continue;
    for (const tr of table.querySelectorAll('tbody tr')) {
      const text = tr.children[i] ? tr.children[i].innerText.trim() : '';
      if (text) current = text;
      if (current && new RegExp('^' + name + '(\\\\D|$)').test(current)) rows.push(tr);
    }
  }
  return rows;
})()`;
