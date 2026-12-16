// Inventory's Character and FC tabs: the Filter box starts in line with the search box above it, as the plugin's (it sat
// 16px to the right), and as the Fleet tab's.
module.exports = async (t) => {
  const { ev, waitFor, check, nav, sleep, shot } = t;
  const tab = async (text) => {
    await waitFor(`[...document.querySelectorAll('.main-pane button.sub-tab')].some(b => b.textContent.trim() === ${JSON.stringify(text)})`, `the ${text} tab`, 20000);
    await ev(`[...document.querySelectorAll('.main-pane button.sub-tab')].find(b => b.textContent.trim() === ${JSON.stringify(text)}).click()`);
    await sleep(500);
  };
  const pickFirst = async (placeholder) => {
    await ev(`[...document.querySelectorAll('input')].find(i => (i.placeholder || '').startsWith(${JSON.stringify(placeholder)})).dispatchEvent(new FocusEvent('focusin', { bubbles: true }))`);
    await sleep(250);
    await ev(`[...document.querySelectorAll('div')].find(d => d.style && d.style.cursor === 'pointer' && d.children.length === 0 && d.innerText.includes('(')).dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))`);
    await sleep(600);
  };
  const left = (sel) => ev(`(() => { const e = ${sel}; return e ? Math.round(e.getBoundingClientRect().left) : null; })()`);
  await nav('Inventory');
  for (const [name, placeholder] of [['Character', 'Search characters'], ['FC', 'Search FCs']]) {
    await tab(name);
    await pickFirst(placeholder);
    await waitFor(`!!document.querySelector('.main-pane .filter-inventory')`, `the Filter box on ${name}`, 20000);
    const search = await left(`[...document.querySelectorAll('.main-pane input')].find(i => (i.placeholder || '').startsWith(${JSON.stringify(placeholder)}))`);
    const filter = await left(`document.querySelector('.main-pane .filter-inventory')`);
    check(search !== null && filter === search, `${name}: the Filter box lines up with the search box (${filter} vs ${search})`);
    if (name === 'Character') await shot('character');
  }
  await tab('Fleet');
  await waitFor(`!!document.querySelector('.main-pane .filter-inventory')`, 'the Filter box on Fleet', 20000);
  const tabs = await left(`document.querySelector('.main-pane button.sub-tab')`);
  check(await left(`document.querySelector('.main-pane .filter-inventory')`) === tabs, 'Fleet: the Filter box lines up with the tabs');
};
