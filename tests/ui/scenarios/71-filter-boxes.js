// Filter boxes, as the plugin's: on each page, a word cuts the rows down, a word nothing has shows "Nothing matches.",
// and the box keeps what was typed when you come back to the page. Cleared after.
module.exports = async (t) => {
  const { ev, waitFor, check, nav, shot } = t;
  const type = (page, text) => ev(`(() => {
    const box = document.querySelector('input.filter-${page}');
    if (!box) return false;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(box, ${JSON.stringify(text)});
    box.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  const rows = () => ev(`document.querySelectorAll('tbody tr').length`);
  const nothing = () => ev(`[...document.querySelectorAll('div, p, span')].some(e => e.children.length === 0 && e.textContent.trim() === 'Nothing matches.')`);
  const pages = [
    ['Subs', 'subs', 'Sub1'],
    ['Character Roster', 'roster', 'Kitteh 16'],
    ['Retainers', 'retainers', 'Retainer 1-1'],
  ];
  for (const [label, page, word] of pages) {
    await nav(label);
    await waitFor(`!!document.querySelector('input.filter-${page}')`, `the ${label} filter box`, 20000);
    await waitFor(`document.querySelectorAll('tbody tr').length > 0`, `the ${label} rows`, 20000);
    const all = await rows();
    check(await type(page, word), `${label}: typed "${word}"`);
    await waitFor(`document.querySelectorAll('tbody tr').length < ${all}`, `${label}: fewer rows`, 10000).catch(() => {});
    const some = await rows();
    check(some > 0 && some < all, `${label}: "${word}" shows some rows (${some} of ${all})`);
    await shot(`filter-${page}`);
    await type(page, 'zzqqnothing');
    await waitFor(`[...document.querySelectorAll('*')].some(e => e.children.length === 0 && e.textContent.trim() === 'Nothing matches.')`, `${label}: Nothing matches.`, 10000).catch(() => {});
    check(await nothing(), `${label}: a word nothing has shows "Nothing matches."`);
    await type(page, word);
  }
  // Kept between pages.
  await nav('Subs');
  await waitFor(`!!document.querySelector('input.filter-subs')`, 'the Subs filter box again', 20000);
  check(await ev(`document.querySelector('input.filter-subs').value`) === 'Sub1', 'Subs keeps its filter after moving between pages');
  for (const [label, page] of pages) { await nav(label); await waitFor(`!!document.querySelector('input.filter-${page}')`, label, 20000); await type(page, ''); }
};
