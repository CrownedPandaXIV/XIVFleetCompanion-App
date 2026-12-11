// Sub Rules on the Parts page: Delete asks first (Delete it / Keep), and saving one new rule keeps the other new rows
// that aren't saved yet, with what was typed in them.
module.exports = async (t) => {
  const { ev, waitFor, check, nav, sleep } = t;
  const rows = `[...document.querySelectorAll('.sub-rules tbody tr')]`;
  const ranks = () => ev(`${rows}.map((r) => r.querySelector('input[type=number]').value)`);
  const typeRank = (i, value) => ev(`(() => { const box = ${rows}[${i}].querySelector('input[type=number]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(box, ${JSON.stringify(value)});
    box.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  const press = (i, text) => ev(`(() => { const b = [...${rows}[${i}].querySelectorAll('button')].find((x) => x.innerText.trim() === ${JSON.stringify(text)});
    if (!b) throw new Error('no ' + ${JSON.stringify(text)}); b.click(); return true; })()`);
  const buttons = (i) => ev(`[...${rows}[${i}].querySelectorAll('button')].map((b) => b.innerText.trim())`);

  await nav('Summary');
  await nav('Parts');
  await waitFor(`[...document.querySelectorAll('button.sub-tab')].some((b) => b.innerText.trim() === 'Sub Rules')`, 'the Parts tabs', 20000);
  await ev(`[...document.querySelectorAll('button.sub-tab')].find((b) => b.innerText.trim() === 'Sub Rules').click()`);
  await waitFor(`document.querySelectorAll('.sub-rules tbody tr').length > 0`, 'the Sub Rules', 20000);
  check(await ev(`tableTitle(document.querySelector('.sub-rules table'))`) === 'Parts - Sub Rules', 'the Sub Rules export is named Parts - Sub Rules, as the plugin\'s');
  const saved = (await ranks()).length;

  await ev(`[...document.querySelectorAll('.sub-rules button')].find((b) => b.innerText === 'Add Rule').click()`);
  await ev(`[...document.querySelectorAll('.sub-rules button')].find((b) => b.innerText === 'Add Rule').click()`);
  await waitFor(`document.querySelectorAll('.sub-rules tbody tr').length === ${saved + 2}`, 'two new rows');
  await typeRank(saved, '57');
  await typeRank(saved + 1, '63');
  await press(saved, 'Save');
  // Saved, it moves among the saved rules (by rank), and says so above the table.
  await waitFor(`${rows}.findIndex((r) => r.querySelector('input[type=number]').value === '57') < ${saved}`, 'the first new rule saved', 15000);
  check(await ev(`document.querySelector('.sub-rules .edit-line').innerText`) === 'Saved: the rank 57 rule.', 'it says the rule was saved, as the plugin\'s edit line');
  const after = await ranks();
  check(after.includes('57') && after[after.length - 1] === '63', `the other new row keeps what was typed (${after.join(', ')})`);

  // Delete asks first; Keep leaves it.
  const at57 = after.indexOf('57');
  await press(at57, 'Delete');
  const asked = await buttons(at57);
  check(asked.includes('Delete it') && asked.includes('Keep') && (await ranks()).length === saved + 2, 'Delete asks first');
  await press(at57, 'Keep');
  check((await buttons(at57)).includes('Delete') && (await ranks()).length === saved + 2, 'Keep leaves the rule');

  // Character override is a drop-down, as the plugin's: "All characters", then a search box over the roster.
  const last63 = (await ranks()).indexOf('63');
  const picker = `${rows}[${last63}].querySelector('.character-override')`;
  check(await ev(`${picker}.querySelector('select').selectedOptions[0].innerText`) === 'All characters', 'Character override starts on All characters');
  await ev(`${picker}.querySelector('select').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))`);
  await waitFor(`!!${picker}.querySelector('input[type=text]')`, 'the character list');
  const listed = await ev(`[...${picker}.querySelectorAll('.character-option')].map((o) => o.innerText)`);
  check(listed[0] === 'All characters' && listed.length > 1, 'the list: All characters, then the roster (' + listed.length + ')');
  const pick = listed[1];
  await ev(`(() => { const box = ${picker}.querySelector('input[type=text]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(box, ${JSON.stringify(pick.split(' (')[0])});
    box.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await sleep(200);
  const found = await ev(`[...${picker}.querySelectorAll('.character-option')].map((o) => o.innerText)`);
  check(found.includes(pick) && found.length < listed.length, 'the search narrows the list: ' + JSON.stringify(found));
  await ev(`[...${picker}.querySelectorAll('.character-option')].find((o) => o.innerText === ${JSON.stringify(pick)}).dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))`);
  await sleep(200);
  check(await ev(`${picker}.querySelector('select').selectedOptions[0].innerText`) === pick && !(await ev(`!!${picker}.querySelector('input[type=text]')`)),
    'picking one shows it in the box and closes the list');

  // Tidy up: the saved one deleted, the unsaved one taken off with Cancel.
  await press(at57, 'Delete');
  await press(at57, 'Delete it');
  await waitFor(`${rows}.length === ${saved + 1}`, 'the rule deleted', 15000);
  const last = saved;
  check((await buttons(last)).includes('Cancel') && !(await buttons(last)).includes('Delete'), 'the row not saved yet shows Cancel, as the plugin\'s');
  await press(last, 'Cancel');
  await sleep(300);
  check((await ranks()).length === saved && !(await ranks()).includes('57'), 'deleted, and the unsaved row taken off');
};
