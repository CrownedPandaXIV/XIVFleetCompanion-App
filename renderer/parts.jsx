// Parts page: parts still needed for each sub's target build, the summary of what to craft, and build rules.

function needsLabel(row) {
  return row.needed_modified ? `Modified ${row.needed_class}` : row.needed_class;
}

// Where a needed part comes from: a spare already held, the old part another of the character's subs
// gives up when it is upgraded, or crafting.
function partStatus(row) {
  if (row.recycled_from) return `Reuse: ${row.spare_location}`;
  return row.spare_location ? `Spare: ${row.spare_location}` : 'Needs Crafting';
}

// The Parts detail's own columns (rows are needed parts): one table (per account while grouped), as the plugin's,
// with each character named once, on its first part (while the table isn't sorted by a column).
const PARTS_DETAIL_COLUMN_DEFS = [
  { key: 'character', label: 'Character', locked: true, cell: (n) => (n.sameCharacterAbove ? '' : <CharacterName name={n.character_name} world={n.world} />), sort: (r) => r.character_name },
  { key: 'sub', label: 'Sub', locked: true, cell: (n) => n.sub_name, sort: (r) => r.sub_name },
  // A sub not built yet shows "new" (as the plugin's).
  { key: 'rank', label: 'Rank', cell: (n) => (Number(n.rank) > 0 ? n.rank : <span className="dim" title="A sub not built yet: its first build.">new</span>), sort: (r) => r.rank },
  // The class, then the slot ("Shark Hull"), as the plugin's.
  { key: 'needed', label: 'Needed', cell: (n) => needsLabel(n), sort: (r) => needsLabel(r) },
  { key: 'slot', label: 'Slot', cell: (n) => n.slot, sort: (r) => r.slot },
  { key: 'status', label: 'Status', cell: (n) => <PartStatusCell need={n} />, sort: (r) => partStatus(r) }
];

// Covered (a spare, or another sub's old part) in green, to craft in amber; a reused part says whose (as the plugin's).
function PartStatusCell({ need }) {
  if (!need.spare_location) return <span className="tone-warn">{partStatus(need)}</span>;
  const title = need.recycled_from ? `When ${need.recycled_from} gets its new ${need.slot}, its old one can go on ${need.sub_name}.` : undefined;
  return <span className="tone-good" title={title}>{partStatus(need)}</span>;
}
// With Look ahead on: when each part is due (its sub's next build), or now.
const PARTS_DETAIL_AHEAD_COLUMN_DEFS = [
  ...PARTS_DETAIL_COLUMN_DEFS,
  { key: 'due', label: 'Due', cell: (n) => <PartDue need={n} />, sort: (r) => r.due_at || 0 }
];

// "now", or "in 4d 2h (Thu, Oct 23)" for a part of a build coming up.
function PartDue({ need }) {
  if (need.due_at === null || need.due_at === undefined) return <span title="Needed for the build it should have at its rank now.">now</span>;
  const date = new Date(need.due_at).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric' });
  const until = formatTimeUntil(need.due_at);
  const title = `For its next build at rank ${need.rank} (the Subs page's Next build)${until === 'now' ? ', which it can switch to already.' : `, about ${date}. An estimate: see Next rank forecasts on the Subs page for how close these come.`}`;
  return <span title={title}>{until === 'now' ? 'now' : `${until} (${date})`}</span>;
}
const PARTS_DETAIL_DUPLICATE_EXTRAS = ['x_world'];

// One table of needed parts; each character named once, on its first part, while not sorted by a column.
function PartsDetailTable({ needs, cols, sort, onSortClick }) {
  return (
    <table>
      <thead>
        <tr><ColumnHeadCells cols={cols} sortColumn={sort.sortColumn} sortDirection={sort.sortDirection} onSortClick={onSortClick} /></tr>
      </thead>
      <tbody>
        {needs.map((n, i) => (
          <tr key={i}><ColumnBodyCells cols={cols} row={{ ...n, sameCharacterAbove: !sort.sortColumn && i > 0 && String(needs[i - 1].cid) === String(n.cid) }} /></tr>
        ))}
      </tbody>
    </table>
  );
}

const SLOT_DISPLAY_ORDER = ['Hull', 'Stern', 'Bow', 'Bridge'];

// A count of parts to craft: amber, or dim when none.
const PartCount = ({ n }) => <span className={n > 0 ? 'tone-warn' : 'dim'}>{n}</span>;

// Fleet-wide totals of what still needs crafting - excludes anything
// already covered by a spare or a reused old part (spare_location set). Aggregated across
// the whole fleet, not split by account/character - the point of this
// view is "how many of each part do I actually need to craft."
const PARTS_SUMMARY_COLUMN_DEFS = [
  { key: 'neededClass', label: 'Class needed', locked: true, cell: (e) => e.needed, sort: (e) => e.needed },
  { key: 'slot', label: 'Slot', cell: (e) => e.slot, sort: (e) => e.slot },
  { key: 'qty', label: 'Still needed', cell: (e) => <PartCount n={e.qty} />, sort: (e) => e.qty }
];
// With Look ahead on: what is needed now and what builds coming up need, side by side.
const PARTS_SUMMARY_AHEAD_COLUMN_DEFS = [
  ...PARTS_SUMMARY_COLUMN_DEFS.slice(0, 2),
  { key: 'qty', label: 'Needed now', cell: (e) => <PartCount n={e.qty} />, sort: (e) => e.qty },
  { key: 'ahead', label: 'Coming up', cell: (e) => <PartCount n={e.ahead} />, sort: (e) => e.ahead }
];

function PartsSummaryTable({ rows, aheadDays }) {
  const partsSummarySort = useColumnSort();
  const summaryCols = useTableColumns({ tableKey: 'partsSummary', ownDefs: aheadDays ? PARTS_SUMMARY_AHEAD_COLUMN_DEFS : PARTS_SUMMARY_COLUMN_DEFS, rows: null, idOf: () => null });

  const craftNeeds = rows.filter((r) => !r.spare_location);
  const counts = new Map();
  for (const r of craftNeeds) {
    const key = `${r.slot}|${needsLabel(r)}`;
    const entry = counts.get(key) || { qty: 0, ahead: 0 };
    if (r.due_at === null || r.due_at === undefined) entry.qty += 1; else entry.ahead += 1;
    counts.set(key, entry);
  }
  let entries = Array.from(counts.entries()).map(([key, { qty, ahead }]) => {
    const [slot, needed] = key.split('|');
    return { slot, needed, qty, ahead };
  });

  entries = partsSummarySort.sortColumn
    ? applyColumnSort(entries, partsSummarySort.sortColumn, partsSummarySort.sortDirection, summaryCols.accessors)
    : entries.sort((a, b) => {
        const slotDiff = SLOT_DISPLAY_ORDER.indexOf(a.slot) - SLOT_DISPLAY_ORDER.indexOf(b.slot);
        return slotDiff !== 0 ? slotDiff : (b.qty + b.ahead) - (a.qty + a.ahead);
      });

  if (entries.length === 0) {
    return <div className="status">Nothing needs crafting: every part needed is covered by a spare or another sub's old part.</div>;
  }

  return (
    <div>
      <div className="controls">
        {partsSummarySort.sortColumn && (
          <button title={RESET_SORT_HOVER} onClick={() => partsSummarySort.resetSort()}>Reset Sorting</button>
        )}
        <span style={{ marginLeft: partsSummarySort.sortColumn ? '16px' : 0 }}><ColumnPicker cols={summaryCols} /></span>
      </div>
      <table>
        <thead>
          <tr><ColumnHeadCells cols={summaryCols} sortColumn={partsSummarySort.sortColumn} sortDirection={partsSummarySort.sortDirection} onSortClick={partsSummarySort.handleSortClick} /></tr>
        </thead>
        <tbody>
          {entries.map((e) => (
            <tr key={`${e.slot}|${e.needed}`}><ColumnBodyCells cols={summaryCols} row={e} /></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// sub_filter storage formats: '' / 'All' (every slot), legacy 'SubNOnly'
// (one slot), or new 'Sub1,Sub3' (comma-separated multi-select). This
// converts any of those into {all, slots[]} for the checkbox UI, and
// back again on save.
function parseSubFilterToSlots(subFilter) {
  const f = String(subFilter || '').trim();
  if (!f || f.toLowerCase() === 'all') return { all: true, slots: [] };
  const legacy = f.match(/^Sub(\d)Only$/i);
  if (legacy) return { all: false, slots: [Number(legacy[1])] };
  if (f.includes(',') || /^Sub\d$/i.test(f)) {
    const slots = f
      .split(',')
      .map((s) => {
        const m = s.trim().match(/^Sub(\d)$/i);
        return m ? Number(m[1]) : null;
      })
      .filter((n) => n !== null);
    return { all: false, slots };
  }
  return { all: true, slots: [] };
}

function slotsToSubFilter(all, slots) {
  if (all || slots.length === 0) return '';
  return slots
    .slice()
    .sort()
    .map((n) => `Sub${n}`)
    .join(',');
}

// A rule's cid_override as a drop-down, as the plugin's: the box shows "All characters" or the chosen
// character; opening it gives a search box over the roster, "All characters" (no override) and every match.
function CharacterOverrideInput({ roster, cid, onChange }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const current = roster.find((r) => r.cid === cid);
  const shown = cid ? (current ? `${current.name} (${current.world})` : cid) : 'All characters';
  const matches = roster.filter((r) => matchesWords(`${r.name} (${r.world})`, query));

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const pick = (next) => {
    onChange(next);
    setQuery('');
    setOpen(false);
  };
  const option = (key, label, chosen, next) => (
    <div
      key={key}
      className="character-option"
      onMouseDown={(e) => { e.preventDefault(); pick(next); }}
      style={{ padding: '4px 8px', cursor: 'pointer', background: chosen ? 'var(--hover)' : undefined }}
    >
      {label}
    </div>
  );

  return (
    <div ref={boxRef} className="character-override" style={{ position: 'relative', display: 'inline-block' }}>
      <select
        value="shown"
        onMouseDown={(e) => { e.preventDefault(); setOpen(!open); }}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); } }}
        onChange={() => {}}
        style={{ width: '200px' }}
      >
        <option value="shown">{shown}</option>
      </select>
      {open && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            zIndex: 10,
            background: 'var(--panel)',
            border: '1px solid var(--border-strong)',
            maxHeight: '220px',
            overflowY: 'auto',
            minWidth: '200px'
          }}
        >
          <input
            type="text"
            autoFocus
            value={query}
            placeholder="Search characters"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
            style={{ width: 'calc(100% - 8px)', margin: '4px', boxSizing: 'border-box' }}
          />
          {option('all', 'All characters', !cid, null)}
          {matches.map((r) => option(r.cid, `${r.name} (${r.world})`, r.cid === cid, r.cid))}
        </div>
      )}
    </div>
  );
}

// One editable rule row. Edits are local state until Save is clicked -
// deliberate, since this table drives real crafting logic and
// auto-save-on-keystroke would be too easy to fat-finger.
// The Sub Rules table's columns; each row draws its own editable cells (SubRuleRow), in the order chosen.
const SUB_RULE_COLUMN_DEFS = [
  { key: 'rank', label: 'Rank', locked: true },
  { key: 'appliesTo', label: 'Applies to' },
  { key: 'hull', label: 'Hull' },
  { key: 'stern', label: 'Stern' },
  { key: 'bow', label: 'Bow' },
  { key: 'bridge', label: 'Bridge' },
  { key: 'characterOverride', label: 'Character override' },
];

function SubRuleRow({ rule, roster, onSave, onDelete, cols }) {
  // Edits are kept only until saved: a row with none shows the rule as read last (changed in the game too, as the
  // plugin does), so Save never writes back an old copy. A new row is all draft until saved.
  const [draft, setDraft] = useState(null);
  const local = draft || rule;
  const setLocal = setDraft;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const filterState = parseSubFilterToSlots(local.sub_filter);

  // Unticking All leaves slot 1 ticked (a rule applies to at least one slot), as the plugin.
  function setAll(checked) {
    setLocal({ ...local, sub_filter: checked ? '' : slotsToSubFilter(false, [1]) });
  }

  function setSlot(slotNum, checked) {
    const currentSlots = filterState.all ? [] : filterState.slots;
    const slots = checked ? [...currentSlots, slotNum] : currentSlots.filter((s) => s !== slotNum);
    setLocal({ ...local, sub_filter: slotsToSubFilter(false, slots) });
  }

  async function handleSave() {
    const result = await onSave(local, rule);
    if (result.success) setDraft(null);
  }

  async function handleDelete() {
    setConfirmDelete(false);
    await onDelete(rule);
  }

  const slotCell = (slotKey) => (
    <td>
      <select value={local[slotKey] || ''} onChange={(e) => setLocal({ ...local, [slotKey]: e.target.value })}>
        <option value="">—</option>
        {['S', 'U', 'W', 'C', 'Y', 'S+', 'U+', 'W+', 'C+', 'Y+'].map((letter) => (
          <option key={letter} value={letter}>{letter}</option>
        ))}
      </select>
    </td>
  );
  const cells = {
    rank: (
      <td>
        <input
          type="number"
          value={local.rank}
          onChange={(e) => setLocal({ ...local, rank: Number(e.target.value) })}
          style={{ width: '50px' }}
        />
      </td>
    ),
    appliesTo: (
      <td>
        <label>
          <input type="checkbox" checked={filterState.all} onChange={(e) => setAll(e.target.checked)} /> All
        </label>
        {[1, 2, 3, 4].map((n) => (
          <label key={n} style={{ marginLeft: '8px' }}>
            <input
              type="checkbox"
              checked={!filterState.all && filterState.slots.includes(n)}
              onChange={(e) => setSlot(n, e.target.checked)}
            />{' '}
            {n}
          </label>
        ))}
      </td>
    ),
    hull: slotCell('hull'),
    stern: slotCell('stern'),
    bow: slotCell('bow'),
    bridge: slotCell('bridge'),
    characterOverride: (
      <td>
        <CharacterOverrideInput
          roster={roster}
          cid={local.cid_override}
          onChange={(cid) => setLocal({ ...local, cid_override: cid })}
        />
      </td>
    ),
  };

  return (
    <tr>
      {cols.visibleDefs.map((d) => <React.Fragment key={d.key}>{cells[d.key]}</React.Fragment>)}
      <td style={{ whiteSpace: 'nowrap' }}>
        <button onClick={handleSave}>Save</button>{' '}
        {/* A row not saved yet: Cancel takes it off the list (as the plugin). A saved one: Delete asks first, in the row. */}
        {!rule.id && <button onClick={() => onDelete(rule)}>Cancel</button>}
        {rule.id && !confirmDelete && <button onClick={() => setConfirmDelete(true)}>Delete</button>}
        {confirmDelete && (
          <React.Fragment>
            <button className="danger" onClick={handleDelete}>Delete it</button>{' '}
            <button onClick={() => setConfirmDelete(false)}>Keep</button>
          </React.Fragment>
        )}
        {draft && rule.id && <div className="unsaved-note" style={{ marginLeft: 0 }}>Not saved yet</div>}
      </td>
    </tr>
  );
}

// refreshKey: reads the rules again with the page. onChanged: after a save or delete, so the parts beside it follow.
function SubRulesPanel({ refreshKey, onChanged = () => {} }) {
  const [rules, setRules] = useState(null);
  // Rows added but not saved yet, each with its own id (not its place in the list, which sorting changes).
  const [newRules, setNewRules] = useState([]);
  const nextNewId = useRef(0);
  const [roster, setRoster] = useState([]);
  const [error, setError] = useState(null);
  const subRulesCols = useTableColumns({ tableKey: 'subRules', ownDefs: SUB_RULE_COLUMN_DEFS, rows: null, idOf: () => null });
  const subRulesSort = useColumnSort();
  const subRulesAccessors = {
    rank: (r) => r.rank,
    appliesTo: (r) => r.sub_filter || 'All',
    hull: (r) => r.hull,
    stern: (r) => r.stern,
    bow: (r) => r.bow,
    bridge: (r) => r.bridge,
    characterOverride: (r) => {
      if (!r.cid_override) return null;
      const c = roster.find((x) => x.cid === r.cid_override);
      return c ? c.name : r.cid_override;
    }
  };

  const fetchRules = React.useCallback(async () => {
    const result = await window.api.getSubBuildRules();
    if (result.success) {
      setRules(result.rows);
      setError(null);
    } else {
      setError(result.error);
    }
  }, []);

  useEffect(() => {
    fetchRules();
    window.api.getRoster().then((result) => {
      if (result.success) {
        setRoster(result.rows.map((r) => ({ cid: r.cid, name: r.name, world: r.world })));
      }
    });
  }, [fetchRules, refreshKey]);

  async function handleSave(edited, row) {
    const { newId, ...rule } = edited;
    const result = await runEdit(`the rank ${rule.rank} rule`,
      () => (rule.id ? window.api.updateSubBuildRule(rule) : window.api.addSubBuildRule(rule)));
    if (result.success) {
      if (row.newId) setNewRules((prev) => prev.filter((r) => r.newId !== row.newId));
      await fetchRules();
      onChanged();
    }
    return result;
  }

  async function handleDelete(row) {
    if (!row.id) {
      setNewRules((prev) => prev.filter((r) => r.newId !== row.newId));
      return { success: true };
    }
    const result = await runEdit(`deleting the rank ${row.rank} rule`, () => window.api.deleteSubBuildRule(row.id));
    if (result.success) {
      await fetchRules();
      onChanged();
    }
    return result;
  }

  function handleAddRow() {
    setNewRules((prev) => [
      ...prev,
      { newId: `new-${++nextNewId.current}`, id: null, rank: 0, cid_override: null, sub_filter: '', hull: '', stern: '', bow: '', bridge: '' }
    ]);
  }

  if (error && rules === null) return <div className="error">Failed to load rules: {error}</div>;
  if (rules === null) return <div className="status">Loading...</div>;

  // New rows stay at the bottom, in the order added, until saved.
  const sortedRules = [
    ...(subRulesSort.sortColumn ? applyColumnSort(rules, subRulesSort.sortColumn, subRulesSort.sortDirection, subRulesAccessors) : rules),
    ...newRules,
  ];

  return (
    <div className="sub-rules">
      <EditLine />
      <div className="controls">
        <button onClick={handleAddRow}>Add Rule</button>
        {error && <span className="error-inline">Could not update the rules: {error}</span>}
        <span style={{ marginLeft: '16px' }}><ColumnPicker cols={subRulesCols} /></span>
        {subRulesSort.sortColumn && (
          <button style={{ marginLeft: '16px' }} title={RESET_SORT_HOVER} onClick={() => subRulesSort.resetSort()}>Reset Sorting</button>
        )}
      </div>
      <table data-export-title="Sub Rules">
        <thead>
          <tr>
            <ColumnHeadCells cols={subRulesCols} sortColumn={subRulesSort.sortColumn} sortDirection={subRulesSort.sortDirection} onSortClick={subRulesSort.handleSortClick} />
            <th></th>
          </tr>
        </thead>
        <tbody>
          {sortedRules.map((rule) => (
            <SubRuleRow key={rule.id ?? rule.newId} rule={rule} roster={roster} onSave={handleSave} onDelete={handleDelete} cols={subRulesCols} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

const LOOK_AHEAD_CHOICES = [
  { days: 0, label: 'Now only' },
  { days: 3, label: '3 days' },
  { days: 7, label: '7 days' },
  { days: 14, label: '14 days' }
];
const LOOK_AHEAD_HELP = 'Also list the parts of each sub\'s next build (the Subs page\'s Next build) when it is due within this many days, ' +
  'so they can be bought or crafted ahead of time. Spares go to what is needed now first. Applies to Summary, Detail and the Shopping List.';

function PartsView({ refreshKey }) {
  // Bumped after a Sub Rule is saved or deleted, so the parts it decides are read again (as the plugin does).
  const [rulesChanged, setRulesChanged] = useState(0);
  const [rows, setRows] = useState(null);
  const loadedAt = useLoadedAt(rows);
  const [error, setError] = useState(null);
  const [subView, setSubView] = useState('summary'); // summary | detail | shopping | rules
  const [groupByAccountEnabled, setGroupByAccountEnabled] = useState(true);
  // Look ahead: also the parts of builds coming up within this many days (0: only what is needed now). Per PC.
  const [aheadDays, setAheadDays] = useState(() => {
    try { return LOOK_AHEAD_CHOICES.some((c) => c.days === Number(localStorage.getItem('partsLookAhead'))) ? Number(localStorage.getItem('partsLookAhead')) : 0; } catch { return 0; }
  });
  function chooseAhead(days) {
    setAheadDays(days);
    try { localStorage.setItem('partsLookAhead', String(days)); } catch { /* not remembered */ }
  }
  const partsDetailSort = useColumnSort();
  const partsDetailCols = useTableColumns({
    tableKey: 'partsDetail',
    ownDefs: aheadDays ? PARTS_DETAIL_AHEAD_COLUMN_DEFS : PARTS_DETAIL_COLUMN_DEFS,
    subject: 'character',
    excludeExtras: PARTS_DETAIL_DUPLICATE_EXTRAS,
    rows,
    idOf: (r) => r.cid,
    refreshKey
  });
  // The Filter box, as the plugin's: character, world, account, sub, slot and part needed (and on Detail, the status).
  const [partsFilter, setPartsFilter] = usePageFilter('parts');
  const partMatches = (r, withStatus) => matchesFilter(partsFilter, r.character_name, r.world, r.account_label, r.sub_name, r.slot, needsLabel(r),
    withStatus ? partStatus(r) : null);
  const partsDetailRows = partsDetailCols.rows && partsDetailCols.rows.filter((r) => partMatches(r, true));
  const partsDetailSortOnClick = (col) => partsDetailSort.handleSortClick(col, groupByAccountEnabled, setGroupByAccountEnabled);
  useEffect(() => {
    let current = true;
    window.api.getPartsNeeded({ aheadDays }).then((result) => {
      if (!current) return;
      if (result.success) {
        setRows(sortRows(result.rows));
        setError(null);
      } else {
        setError(result.error);
      }
    });
    return () => { current = false; };
  }, [refreshKey, aheadDays, rulesChanged]);

  if (error && rows === null) return <div className="error">Failed to load: {error}</div>;
  if (rows === null) return <div className="status">Loading...</div>;

  // The heading, as the plugin's: every part needed (Look ahead's too), how many to craft, and the subs ready for them now.
  const toCraft = rows.filter((r) => !r.spare_location).length;
  const comingUp = rows.filter((r) => r.due_at !== null && r.due_at !== undefined).length;
  const readyText = readyCountText(subsReadyForParts(rows.filter((r) => r.due_at === null || r.due_at === undefined)));

  return (
    <div>
        {error && <div className="error">Could not update: {error}. Showing what was loaded before.</div>}
        <UpdatedLine at={loadedAt} />
        <h2 className="routes-heading">
          {rows.length === 0 ? 'Every sub has the build it should have.'
            : `${rows.length} part${rows.length === 1 ? '' : 's'} needed, ${toCraft} to craft${comingUp > 0 ? ` (${comingUp} for builds coming up)` : ''}`}
        </h2>
        {readyText && <div className="routes-gain tone-good">{readyText}</div>}
        <div className="supplies-note">
          From each sub's Sub Rules, or Fight Club's best build from rank 85 for a sub with Fight Club builds ticked (both set below and on the
          Subs page, or in the plugin). Spares in bags, retainers and the FC chest are used first, then the parts other subs give up when upgraded.
        </div>
        {/* Look ahead and Filter on one line above the tabs, then the tabs, and Detail's own controls inside it (as the plugin's). */}
        <div className="controls">
          <label style={{ whiteSpace: 'nowrap' }} title={LOOK_AHEAD_HELP}>
            Look ahead{' '}
            <select value={aheadDays} onChange={(e) => chooseAhead(Number(e.target.value))}>
              {LOOK_AHEAD_CHOICES.map((c) => <option key={c.days} value={c.days}>{c.label}</option>)}
            </select>
          </label>
          <FilterBox page="parts" value={partsFilter} onChange={setPartsFilter} />
        </div>
        <div className="controls">
          <button onClick={() => setSubView('summary')} className={`sub-tab${subView === 'summary' ? ' active' : ''}`} aria-pressed={subView === 'summary'}>
            Summary
          </button>{' '}
          <button onClick={() => setSubView('detail')} className={`sub-tab${subView === 'detail' ? ' active' : ''}`} aria-pressed={subView === 'detail'}>
            Detail
          </button>{' '}
          <button onClick={() => setSubView('shopping')} className={`sub-tab${subView === 'shopping' ? ' active' : ''}`} aria-pressed={subView === 'shopping'}>
            Shopping List
          </button>{' '}
          <button onClick={() => setSubView('rules')} className={`sub-tab${subView === 'rules' ? ' active' : ''}`} aria-pressed={subView === 'rules'}>
            Sub Rules
          </button>
        </div>
        {subView === 'detail' && (
        <div className="controls">
          {!partsDetailSort.sortColumn && (
            <label>
              <input
                type="checkbox"
                checked={groupByAccountEnabled}
                onChange={(e) => setGroupByAccountEnabled(e.target.checked)}
              />
              {' '}Group by account
            </label>
          )}
          {partsDetailSort.sortColumn && (
            <button title={RESET_SORT_HOVER} onClick={() => partsDetailSort.resetSort(setGroupByAccountEnabled)}>
              Reset Sorting
            </button>
          )}
          <span style={{ marginLeft: '16px' }}><ColumnPicker cols={partsDetailCols} /></span>
        </div>
        )}

        {subView === 'rules' && <SubRulesPanel refreshKey={refreshKey} onChanged={() => setRulesChanged((n) => n + 1)} />}

        {subView === 'summary' && <PartsSummaryTable rows={rows.filter((r) => partMatches(r, false))} aheadDays={aheadDays} />}

        {subView === 'shopping' && <ShoppingListView refreshKey={`${refreshKey}|${rulesChanged}`} aheadDays={aheadDays} />}

        {subView === 'detail' && rows.length === 0 && (
          <div className="status">
            {aheadDays ? 'No needs found - every sub matches its target build, with no new build due in that time.' : 'No needs found - every sub matches its target build.'}
          </div>
        )}

        {subView === 'detail' && rows.length > 0 && partsDetailRows.length === 0 && <div className="status">Nothing matches.</div>}
        {subView === 'detail' && partsDetailRows.length > 0 && partsDetailSort.sortColumn && (
          <PartsDetailTable needs={applyColumnSort(partsDetailRows, partsDetailSort.sortColumn, partsDetailSort.sortDirection, partsDetailCols.accessors)}
            cols={partsDetailCols} sort={partsDetailSort} onSortClick={partsDetailSortOnClick} />
        )}

        {subView === 'detail' && partsDetailRows.length > 0 && !partsDetailSort.sortColumn && groupByAccountEnabled &&
          groupByAccount(partsDetailRows).map((group) => (
            <div key={group.label} className="account-group">
              <h2>{group.label} <span className="count">· {group.rows.length} part{group.rows.length === 1 ? '' : 's'}</span></h2>
              <PartsDetailTable needs={group.rows} cols={partsDetailCols} sort={partsDetailSort} onSortClick={partsDetailSortOnClick} />
            </div>
          ))}

        {subView === 'detail' && partsDetailRows.length > 0 && !partsDetailSort.sortColumn && !groupByAccountEnabled && (
          <PartsDetailTable needs={partsDetailRows} cols={partsDetailCols} sort={partsDetailSort} onSortClick={partsDetailSortOnClick} />
        )}
    </div>
  );
}
