// Every other converted tab: columns can be moved (cells follow their headers), removed and added back, extra columns
// from the master list appear where they make sense, and the layout is remembered and can be reset.
const columnTools = require('../columns-helpers');

module.exports = async (t) => {
  const { call, ev, sleep, waitFor, check, nav } = t;
  const c = columnTools(t);
  await ev(`window.localStorage.clear()`);
  await call('Page.reload');
  await waitFor(`document.querySelectorAll('.sidebar-button').length>0`, 'app');

  // Buttons that switch a tab's sub-view exist only once its data has loaded.
  const pressWhenThere = async (text) => {
    await waitFor(`[...document.querySelectorAll('button')].some(b => b.innerText.trim() === ${JSON.stringify(text)})`, `the ${text} button`, 20000);
    // the button for the view that is already showing is disabled: nothing to do
    await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.innerText.trim() === ${JSON.stringify(text)}); if (!b.disabled) b.click(); })()`);
    await sleep(500);
  };
  const pickFirst = async (placeholder) => {
    await ev(`[...document.querySelectorAll('input')].find(i => (i.placeholder || '').startsWith(${JSON.stringify(placeholder)})).dispatchEvent(new FocusEvent('focusin', { bubbles: true }))`);
    await sleep(250);
    await ev(`[...document.querySelectorAll('div')].find(d => d.style && d.style.cursor === 'pointer' && d.children.length === 0 && d.innerText.includes('(')).dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))`);
    await sleep(600);
  };

  const TABS = [
    {
      name: 'Salvage', nav: 'Salvage',
      default: ['character', 'standard salvage', 'extravagant salvage', 'value'],
      move: ['value', 'standard salvage'], remove: 'Extravagant Salvage', extra: { label: 'Account', pattern: /^acct[0-2]$/ },
    },
    {
      name: 'Subs', nav: 'Subs',
      default: ['sub', 'status', 'rank', 'next rank', 'next build', 'build', 'repair in', 'speed', 'range', 'current route', 'current gil/day', 'target route', 'target gil/day', 'voyage planner', 'fight club builds'],
      move: ['rank', 'status'], remove: 'Range', extra: { label: 'Account', pattern: /^acct[0-2]$/ },
      afterSort: { header: 'rank', expectFirst: ['character', 'sub'] },
    },
    {
      name: 'Retainers', nav: 'Retainers',
      default: ['owner', 'retainer', 'class/level', 'gil', 'avg ilvl', 'venture type', 'status', 'gear target'],
      move: ['gil', 'retainer'], remove: 'Venture type', extra: { label: 'Account', pattern: /^acct[0-2]$/ },
      editTarget: true,
    },
    {
      name: 'Parts summary', nav: 'Parts',
      default: ['class needed', 'slot', 'still needed'],
      move: ['still needed', 'slot'], remove: 'Slot',
    },
    {
      name: 'Parts detail', nav: 'Parts', prepare: async () => { await pressWhenThere('Detail'); },
      default: ['sub', 'rank', 'needed', 'slot', 'status'],
      move: ['status', 'rank'], remove: 'Slot', extra: { label: 'Account', pattern: /^acct[0-2]$/ },
      afterSort: { header: 'rank', expectFirst: ['character', 'sub'] },
    },
    {
      name: 'Route Optimization', nav: 'Route Optimization',
      default: ['character', 'sub', 'rank', 'current route', 'current gil/day', 'target route', 'target gil/day', 'gil/day gain', 'voyage planner'],
      move: ['gil/day gain', 'sub'], remove: 'Sub', extra: { label: 'Account', pattern: /^acct[0-2]$/ },
    },
    {
      name: 'Inventory (Fleet)', nav: 'Inventory', prepare: async () => { await pressWhenThere('Fleet'); },
      default: ['item', 'total quantity'],
      move: ['total quantity', 'item'], remove: 'Total quantity',
    },
    {
      name: 'Inventory (Character)', nav: 'Inventory', prepare: async () => { await pressWhenThere('Character'); await sleep(400); await pickFirst('Search characters'); },
      default: ['character', 'location', 'item', 'quantity'],
      move: ['quantity', 'character'], remove: 'Location',
    },
    {
      name: 'Inventory (FC)', nav: 'Inventory', prepare: async () => { await pressWhenThere('FC'); await sleep(400); await pickFirst('Search FCs'); },
      default: ['fc', 'tab', 'item', 'quantity'],
      move: ['quantity', 'fc'], remove: 'Tab',
    },
    {
      // The Planner's first table (What this build reaches), once a synced sub is loaded from the sub picker.
      name: 'Voyage Planner (what this build reaches)', nav: 'Voyage Planner', prepare: async () => {
        await waitFor(`document.querySelector('.planner-picker-button') && !document.querySelector('.planner-picker-button').disabled`, 'the sub picker', 20000);
        await ev(`document.querySelector('.planner-picker-button').click()`);
        await waitFor(`document.querySelectorAll('.planner-picker-sub').length > 0`, 'the subs to choose', 10000);
        await ev(`document.querySelector('.planner-picker-sub').click()`);
      },
      default: ['sector', 'loot tier', 'retrieval', 'double dip', 't2 / t3 at', 'normal / optimal at', 'favor at', 'bonus exp'],
      move: ['bonus exp', 'retrieval'], remove: 'Favor at',
    },
  ];

  const open = async (spec) => {
    await nav(spec.nav);
    if (spec.prepare) await spec.prepare();
    await waitFor(`document.querySelectorAll('tbody tr').length>0`, spec.name + ' rows', 20000);
    await sleep(400);
  };

  for (const spec of TABS) {
    const label = spec.name;
    await open(spec);
    check(JSON.stringify(await c.headers()) === JSON.stringify(spec.default), `${label}: starts with its usual columns`);

    // move a column: it lands where the other one was, and its cells go with it
    const [from, to] = spec.move;
    const before = await c.headers();
    const textsBefore = await c.column(from);
    await c.drag(from, to); await sleep(300);
    const after = await c.headers();
    check(after.indexOf(from) === before.indexOf(to) && after.length === before.length, `${label}: dragging "${from}" onto "${to}" moves it: ${after.join(', ')}`);
    const textsAfter = await c.column(from);
    check(textsAfter.length > 0 && JSON.stringify(textsAfter) === JSON.stringify(textsBefore), `${label}: the moved column keeps its own values`);
    check(await c.cellsAlign(), `${label}: every row has as many cells as there are headers`);

    // remove a column, then add it back from the list
    await c.openMenu();
    await c.removeFromMenu(spec.remove); await sleep(300);
    check(!(await c.headers()).includes(spec.remove.toLowerCase()), `${label}: "${spec.remove}" can be removed`);
    await c.openMenu();
    check((await c.addable()).includes(spec.remove), `${label}: and is offered again under Add a column`);
    await c.addFromMenu(spec.remove); await sleep(300);
    const readded = await c.headers();
    check(readded[readded.length - 1] === spec.remove.toLowerCase(), `${label}: adding it back puts it at the end`);
    check(await c.cellsAlign(), `${label}: rows still match the headers after removing and adding`);

    // a column from the master list
    if (spec.extra) {
      await c.openMenu();
      check((await c.addable()).includes(spec.extra.label), `${label}: the master list offers "${spec.extra.label}"`);
      await c.addFromMenu(spec.extra.label); await sleep(200);
      await c.loaded();
      const values = await c.column(spec.extra.label.toLowerCase());
      check(values.length > 0 && values.every((v) => spec.extra.pattern.test(v)), `${label}: the added "${spec.extra.label}" column has the right values: ${[...new Set(values)].slice(0, 3).join(', ')}`);
      check(await c.cellsAlign(), `${label}: rows still match the headers with the added column`);
    } else {
      await c.openMenu();
      const options = await c.addable();
      check(!options.includes('Account'), `${label}: this table offers no master-list columns (its rows are not characters)`);
    }
    await c.closeMenu();

    // sorting a per-character table turns on Character (with its world) automatically
    if (spec.afterSort) {
      const shown = await c.headers();
      check(!shown.includes('character'), `${label}: Character is not a column while the tab is split by character`);
      await c.clickHeader(spec.afterSort.header); await sleep(400);
      const flat = await c.headers();
      check(JSON.stringify(flat.slice(0, spec.afterSort.expectFirst.length)) === JSON.stringify(spec.afterSort.expectFirst), `${label}: sorting shows Character in front: ${flat.slice(0, 4).join(', ')}`);
      for (let i = 0; i < 2; i++) { await c.clickHeader(spec.afterSort.header); await sleep(250); }
      check((await c.headers()).join() === shown.join(), `${label}: clearing the sort returns to the same columns`);
    }

    // the tab's own controls still work in a moved layout
    if (spec.editTarget) {
      await c.drag('gear target', 'owner'); await sleep(300);
      check((await c.headers())[0] === 'gear target', `${label}: the Gear target column can be moved to the front`);
      const row = `document.querySelector('tbody tr')`;
      await ev(`${row}.querySelector('button.gear-target-edit').click()`);
      await waitFor(`!!${row}.querySelector('.gear-target-box')`, 'the Gear target box', 5000);
      await ev(`(() => {
        const box = ${row}.querySelector('.gear-target-box');
        const sel = box.querySelector('select');
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(sel, 'level');
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);
      await sleep(200);
      await ev(`(() => { const num = ${row}.querySelector('.gear-target-box input[type=number]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(num, '90'); num.dispatchEvent(new Event('input', { bubbles: true })); })()`);
      await sleep(200);
      await ev(`[...${row}.querySelectorAll('.gear-target-box button')].find(b => b.innerText.trim() === 'Save').click()`);
      await waitFor(`!${row}.querySelector('.gear-target-box') && ${row}.innerText.includes('Level 90')`, 'the target to save', 10000);
      check(true, `${label}: saving a target works from the moved Gear target column ("Level 90")`);
      await ev(`${row}.querySelector('button.gear-target-edit').click()`);
      await waitFor(`!!${row}.querySelector('.gear-target-box')`, 'the Gear target box again', 5000);
      await ev(`[...${row}.querySelectorAll('.gear-target-box button')].find(b => b.innerText.trim() === 'Clear').click()`);
      await waitFor(`!${row}.querySelector('.gear-target-box') && !${row}.innerText.includes('Level 90')`, 'the target to clear', 10000);
      check(true, `${label}: and clearing it works too`);
    }

    // remembered after a restart
    const expected = await c.headers();
    await call('Page.reload');
    await waitFor(`document.querySelectorAll('.sidebar-button').length>0`, 'app');
    await open(spec);
    await c.loaded();
    check(JSON.stringify(await c.headers()) === JSON.stringify(expected), `${label}: the layout is remembered after a restart`);

    // reset
    await c.resetColumns();
    check(JSON.stringify(await c.headers()) === JSON.stringify(spec.default), `${label}: Reset columns restores the usual columns`);
    await c.closeMenu();
  }
};
