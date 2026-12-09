// The sidebar, as the plugin's: an icon beside each page, the groups fold shut, and the whole sidebar folds down to its
// icons (each page's name and count on hover, the icon coloured when there is a count).
module.exports = async (t) => {
  const { ev, waitFor, check, nav, sleep, shot } = t;
  await ev(`(() => { localStorage.removeItem('sidebarFolded'); localStorage.removeItem('sidebarShutGroups'); return true; })()`);
  await nav('Summary');
  await waitFor(`document.querySelectorAll('.sidebar-button .sidebar-icon').length > 10`, 'the sidebar icons', 20000);
  const icons = await ev(`[...document.querySelectorAll('.sidebar-button')].map((b) => ({ label: b.innerText.trim(), icon: [...b.querySelector('.sidebar-icon').classList].find((c) => c.startsWith('fa-') && c !== 'fa-solid') }))`);
  check(icons.every((i) => i.icon && i.icon !== 'fa-circle'), 'every page has its icon: ' + icons.filter((i) => !i.icon || i.icon === 'fa-circle').map((i) => i.label).join(', '));
  const drawn = await ev(`getComputedStyle(document.querySelector('.sidebar-button .sidebar-icon'), '::before').fontFamily`);
  check(/Font Awesome/i.test(drawn), 'the icons are drawn with Font Awesome: ' + drawn);
  check(icons.find((i) => i.label.startsWith('Subs')).icon === 'fa-ship' && icons.find((i) => i.label.startsWith('Parts')).icon === 'fa-wrench', 'the plugin\'s icons (Subs a ship, Parts a wrench)');

  // The submarine on top and this PC's sync at the foot, as the plugin's sidebar.
  check(await ev(`(() => { const i = document.querySelector('.sidebar .sidebar-submarine'); return !!i && i.complete && i.naturalWidth > 0; })()`), 'the submarine picture on top of the sidebar');
  await waitFor(`!!document.querySelector('[data-testid="sidebar-sync"]')`, "this PC's sync line", 20000);
  const sync = await ev(`(() => { const s = document.querySelector('[data-testid="sidebar-sync"]'); const r = s.getBoundingClientRect(); const side = document.querySelector('.sidebar').getBoundingClientRect(); return { text: s.innerText.trim(), title: s.title, low: r.bottom > side.bottom - 60 }; })()`);
  check(/^(Synced .+ ago(, partly)?|Not synced yet)$/.test(sync.text) && sync.title.length > 0 && sync.low,
    `this PC's sync at the sidebar's foot, with a hover: ${JSON.stringify(sync)}`);

  // A group folds shut and opens again.
  const count = () => ev(`document.querySelectorAll('.sidebar-button').length`);
  const before = await count();
  await ev(`[...document.querySelectorAll('.sidebar-group-title')].find((b) => b.textContent.includes('Sub Calculator')).click()`);
  await sleep(200);
  check(await count() === before - 5, 'Sub Calculator folds shut (its 5 pages hidden)');
  await ev(`[...document.querySelectorAll('.sidebar-group-title')].find((b) => b.textContent.includes('Sub Calculator')).click()`);
  await sleep(200);
  check(await count() === before, 'and opens again');

  // The whole sidebar folds down to its icons.
  const wide = await ev(`document.querySelector('.sidebar').getBoundingClientRect().width`);
  await ev(`document.querySelector('.sidebar-fold-button').click()`);
  await sleep(300);
  const narrow = await ev(`document.querySelector('.sidebar').getBoundingClientRect().width`);
  check(narrow < 70 && wide > 200, `folded down to its icons (${Math.round(wide)}px to ${Math.round(narrow)}px)`);
  check(await ev(`[...document.querySelectorAll('.sidebar-button')].every((b) => !b.querySelector('.sidebar-label'))`), 'folded: icons only, no names');
  const subs = await ev(`(() => { const b = [...document.querySelectorAll('.sidebar-button')].find((x) => x.title.startsWith('Subs')); return b && b.title; })()`);
  check(!!subs, 'folded: each page\'s name on hover: ' + subs);
  check(await ev(`!!document.querySelector('[data-testid="sidebar-sync"] i.fa-rotate')`), "folded: this PC's sync as its icon");
  await shot('sidebar-folded');
  await ev(`document.querySelector('.sidebar-fold-button').click()`);
  await sleep(300);
  check(await ev(`document.querySelector('.sidebar').getBoundingClientRect().width`) > 200, 'unfolds again');
  await shot('sidebar-icons');
};
