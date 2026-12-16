// Shared table pieces used by every tab: resizable and movable columns, the column picker, sorting,
// and small row helpers (character names, account grouping, house text).

const { useState, useEffect, useRef } = React;

// Every search box: matches when the text has every word typed, in any order, ignoring case ("diadochos healing"
// finds "Diadochos Bottoms of Healing"). Nothing typed matches everything.
function matchesWords(text, query) {
  const haystack = String(text || '').toLowerCase();
  return String(query || '').toLowerCase().split(/\s+/).filter(Boolean).every((word) => haystack.includes(word));
}

// ---- The tables' colours, as the plugin's (MainWindow.Lists.cs): green when fine, amber getting low, red well
// below a warning; gil in gold, addresses in blue, Free Company names in lavender (index.html :root). ----

// The class for a tone from the data ('good', 'warn', 'danger'), or none.
const toneClass = (tone) => (tone ? `tone-${tone}` : undefined);

// Gil in gold; a million or more as "5.86M", the full amount on hover.
function GilText({ gil }) {
  if (gil === null || gil === undefined || gil === '' || Number.isNaN(Number(gil))) return <span className="dim">—</span>;
  const g = Number(gil);
  if (Math.abs(g) >= 1e6) {
    return <span className="gil" title={`${g.toLocaleString()} gil`}>{(g / 1e6).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}M</span>;
  }
  return <span className="gil">{g.toLocaleString()}</span>;
}

// A character's world after its name, softer (as the plugin's): "Wa'kana Gojo  Cuchulainn".
// A date and time as the plugin shows them: short date, hours and minutes, no seconds.
const whenText = (when) => new Date(when).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });

function WorldAfter({ world }) {
  // The brackets aren't shown, but a copied or exported table reads "Wa'kana Gojo (Cuchulainn)".
  return world ? <span className="world-after"><span className="copy-only"> (</span>{world}<span className="copy-only">)</span></span> : null;
}
function CharacterName({ name, world }) {
  return <>{name || '—'}<WorldAfter world={world} /></>;
}

// A class's role for its colour, as the plugin's (FleetReader.JobRole): tanks blue, healers green, damage red, a
// base class (Gladiator, Conjurer, ...) a lighter shade of its job's; none for gatherers and crafters.
const JOB_ROLES = {
  tank: ['PLD', 'WAR', 'DRK', 'GNB'], tankBase: ['GLA', 'MRD'],
  healer: ['WHM', 'SCH', 'AST', 'SGE'], healerBase: ['CNJ'],
  dps: ['MNK', 'DRG', 'NIN', 'SAM', 'RPR', 'VPR', 'BRD', 'MCH', 'DNC', 'BLM', 'SMN', 'RDM', 'PCT', 'BLU'],
  dpsBase: ['PGL', 'LNC', 'ROG', 'ARC', 'THM', 'ACN'],
};
function roleClass(abbreviation) {
  const role = Object.keys(JOB_ROLES).find((key) => JOB_ROLES[key].includes(abbreviation));
  return role ? `role-${role.replace('Base', '-base').toLowerCase()}` : undefined;
}

// When something is done, for after its countdown: "5:12 PM" today, "Thu 5:12 PM" later (as the plugin's).
function finishClock(endsAtUnix, now = new Date()) {
  const at = new Date(Number(endsAtUnix) * 1000);
  const clock = at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return at.toDateString() === now.toDateString() ? clock : `${at.toLocaleDateString([], { weekday: 'short' })} ${clock}`;
}

// Dots, filled out of total (subs out of the sub slots unlocked): green when every one is filled, amber otherwise.
function Pips({ filled, total, title }) {
  const tone = filled >= total ? 'good' : 'warn';
  return (
    <span className="pips" title={title}>
      {Array.from({ length: total }, (_, i) => <span key={i} className={`pip ${i < filled ? `on ${tone}` : 'off'}`} />)}
      <span className="pips-count">{filled}</span>
    </span>
  );
}

// Shared resizable-column mechanism, used by every table in the app.
// Widths persist per-machine (localStorage), keyed by a stable
// per-table id so different tables' column sets never collide.
// columnKeys/defaultWidths only used to seed a table's FIRST run;
// after that, whatever's saved wins.
// Columns nobody has sized yet are fitted to their contents when the table first shows rows (as the plugin's): only a
// width you drag or double-click is saved. Widths saved before 1.13.15 were dropped once, so every table starts fitted.
const WIDTHS_FITTED_KEY = 'colWidthsFitted:1';
try {
  if (!localStorage.getItem(WIDTHS_FITTED_KEY)) {
    Object.keys(localStorage).filter((k) => k.startsWith('colWidths:')).forEach((k) => localStorage.removeItem(k));
    localStorage.setItem(WIDTHS_FITTED_KEY, '1');
  }
} catch { /* not remembered */ }

// How wide a column must be to show every cell (heading included) on one line, in px.
function fitColumnWidth(th) {
  const table = th.closest('table');
  if (!table) return null;
  const index = th.cellIndex;
  table.classList.add('measuring');
  // Measured at 1px wide, so a block inside a cell doesn't hold the column at its present width.
  const before = th.style.width;
  th.style.width = '1px';
  let widest = 0;
  try {
    for (const row of table.rows) {
      const cell = row.cells[index];
      if (!cell || cell.colSpan > 1 || row.cells.length !== table.rows[0].cells.length) continue;
      const range = document.createRange();
      range.selectNodeContents(cell);
      const style = getComputedStyle(cell);
      const width = range.getBoundingClientRect().width + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      widest = Math.max(widest, width);
    }
  } finally {
    th.style.width = before;
    table.classList.remove('measuring');
  }
  return widest > 0 ? Math.min(800, Math.ceil(widest) + 8) : null;
}

function useColumnWidths(tableKey, columnKeys, defaultWidth = 150) {
  const storageKey = `colWidths:${tableKey}`;
  const [widths, setWidths] = useState(() => {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
    } catch {
      saved = {};
    }
    // Every saved width is kept, the added columns' (from the Columns menu) as well as the table's own.
    const result = {};
    for (const [k, w] of Object.entries(saved)) if (Number(w) > 0) result[k] = Number(w);
    return result;
  });
  const widthsRef = useRef(widths);
  widthsRef.current = widths;
  // The widths you set (saved); the others are fitted.
  const setByYou = useRef(new Set(Object.keys(widths)));

  // Shown at once; saved (save: false while dragging or fitting) only when you're done, so a drag writes once.
  function persist(newWidths, save = true) {
    widthsRef.current = newWidths;
    setWidths(newWidths);
    if (save) {
      const mine = {};
      for (const k of setByYou.current) if (newWidths[k] > 0) mine[k] = newWidths[k];
      try { localStorage.setItem(storageKey, JSON.stringify(mine)); } catch { /* not remembered */ }
    }
  }

  // From a mouse drag, or from the keyboard on the resize handle (Left / Right arrows: 10 px at a time).
  function startResize(columnKey, e) {
    const startWidth = widthsRef.current[columnKey] || defaultWidth;
    setByYou.current.add(columnKey);
    if (e.type === 'keydown') {
      const step = { ArrowLeft: -10, ArrowRight: 10 }[e.key];
      if (!step) return;
      e.preventDefault();
      persist({ ...widthsRef.current, [columnKey]: Math.max(10, startWidth + step) });
      return;
    }
    e.preventDefault();
    const startX = e.clientX;

    function onMove(moveEvent) {
      const delta = moveEvent.clientX - startX;
      const newWidth = Math.max(10, startWidth + delta);
      persist({ ...widthsRef.current, [columnKey]: newWidth }, false);
    }
    function onUp() {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      persist(widthsRef.current);
    }
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }

  // Double-click on the handle: just wide enough for every cell on one line (saved). byYou false: a column nobody
  // has sized, fitted when it first shows rows (not saved).
  function fit(columnKey, th, byYou) {
    if (!byYou && setByYou.current.has(columnKey)) return;
    const width = fitColumnWidth(th);
    if (!width) return;
    if (byYou) setByYou.current.add(columnKey);
    persist({ ...widthsRef.current, [columnKey]: width }, byYou);
  }

  return { widths, startResize, fit, defaultWidth };
}

// ---- Table columns: each table's own columns plus the master list -----------------------------------------
// A table shows a chosen, ordered set of columns. Its own columns are defined next to the table; the master
// list (column-catalog.js) adds more that can be picked in the Columns menu, for tables whose rows are about a
// character or a Free Company. The choice is remembered per table on this computer, like the column widths.
// Only the extra columns actually shown are fetched from the database.

let columnCatalogPromise = null;
function loadColumnCatalog() {
  if (!columnCatalogPromise) {
    columnCatalogPromise = window.api.getColumnCatalog()
      .then((r) => (r.success ? r.catalog : {}))
      .catch(() => ({}));
  }
  return columnCatalogPromise;
}

function formatExtraValue(value, type, loaded) {
  if (value === undefined) return loaded ? '—' : '…';
  if (value === null) return '—';
  if (type === 'number') return Number(value).toLocaleString();
  if (type === 'date') return whenText(value);
  return String(value);
}

function makeExtraDef(entry) {
  return {
    key: entry.key,
    label: entry.label,
    group: entry.group,
    type: entry.type,
    extra: true,
    cell: (row) => {
      const v = row.__x ? row.__x[entry.key] : undefined;
      if (entry.key.endsWith('gil') && v !== undefined && v !== null) return <GilText gil={Math.round(Number(v))} />;
      return formatExtraValue(v, entry.type, !!row.__x);
    },
    sort: (row) => {
      const v = row.__x ? row.__x[entry.key] : null;
      if (v === null || v === undefined) return null;
      return entry.type === 'date' ? Date.parse(v) : v;
    }
  };
}

// The tables' column choices shared with the plugin and the other PCs, by column label (shared/column-choices.js):
// read when a table opens, so a choice made in the plugin shows the next time the page is opened. null until read
// (or when the database can't give them): each table then uses the choice saved on this PC.
let sharedChoices = null;
let sharedReading = null;
const sharedListeners = new Set();
function readSharedChoices() {
  if (!window.api || !window.api.getColumnChoices) return Promise.resolve(null);
  if (!sharedReading) {
    sharedReading = window.api.getColumnChoices().then((r) => {
      if (r && r.success) { sharedChoices = r.choices || {}; sharedListeners.forEach((f) => f()); }
    }).catch(() => {}).finally(() => { sharedReading = null; });
  }
  return sharedReading;
}
// How a column is named in the shared choice: a table's own column by its label (the plugin's keys differ, its labels
// match), an added one from the master list by its key (the same in the plugin; its label can be one of the table's
// own, as the character's Gil on the Retainers).
const sharedId = (d) => (d.extra ? d.key : d.label);
function setSharedChoice(tableKey, choice) {
  if (!sharedChoices) sharedChoices = {};
  if (choice) sharedChoices[tableKey] = choice;
  else delete sharedChoices[tableKey];
  sharedListeners.forEach((f) => f());
}

// Options:
//   tableKey      storage name, e.g. 'roster'
//   ownDefs       the table's own columns: { key, label, cell(row), sort?(row), cellStyle?(row), locked?, default? }
//   subject       'character' or 'fc' to offer the master list; omit for a table with only its own columns
//   excludeExtras master-list keys that duplicate one of the table's own columns
//   rows, idOf    the table's rows and how to read the character / Free Company id from a row
//   contextKeys, contextActive   own columns that appear automatically while contextActive is true
function useTableColumns({ tableKey, ownDefs, subject = null, excludeExtras = [], rows, idOf, refreshKey = 0, contextKeys = [], contextActive = false }) {
  const storageKey = `colLayout2:${tableKey}`;
  const [catalog, setCatalog] = useState(null);
  useEffect(() => {
    if (subject) loadColumnCatalog().then(setCatalog);
  }, [subject]);

  const extraDefs = React.useMemo(() => {
    if (!subject || !catalog || !catalog[subject]) return [];
    return catalog[subject].filter((e) => !excludeExtras.includes(e.key)).map(makeExtraDef);
  }, [catalog, subject]);
  const defs = React.useMemo(() => [...ownDefs, ...extraDefs], [ownDefs, extraDefs]);
  const defByKey = new Map(defs.map((d) => [d.key, d]));

  const ownKeys = ownDefs.map((d) => d.key);
  const lockedKeys = ownDefs.filter((d) => d.locked).map((d) => d.key);
  const defaultKeys = ownDefs.filter((d) => d.default !== false).map((d) => d.key);

  const [mine, setSaved] = useState(() => {
    try {
      const s = JSON.parse(localStorage.getItem(storageKey) || 'null');
      if (s && Array.isArray(s.shown) && Array.isArray(s.known)) return s;
    } catch { /* ignore */ }
    return null;
  });
  // The shared choice, when there is one, in place of this PC's: its labels as this table's keys (a label this table
  // doesn't have, or not yet, is skipped here and kept in the database).
  const [, setSharedTick] = useState(0);
  useEffect(() => {
    const changed = () => setSharedTick((t) => t + 1);
    sharedListeners.add(changed);
    readSharedChoices();
    return () => { sharedListeners.delete(changed); };
  }, [tableKey]);
  const shared = sharedChoices && Object.prototype.hasOwnProperty.call(sharedChoices, tableKey) ? sharedChoices[tableKey] : null;
  const keyOfShared = new Map(defs.map((d) => [sharedId(d), d.key]));
  const saved = shared
    ? { shown: shared.shown.map((l) => keyOfShared.get(l)).filter(Boolean), known: ownDefs.filter((d) => shared.known.includes(sharedId(d))).map((d) => d.key) }
    : mine;

  // Shown columns: the saved choice (columns that no longer exist are skipped), plus own default columns added by
  // a later version, plus any locked column.
  let shown = saved ? saved.shown : defaultKeys;
  if (saved) {
    const fresh = defaultKeys.filter((k) => !saved.known.includes(k) && !shown.includes(k));
    shown = [...shown, ...fresh];
  }
  shown = [...lockedKeys.filter((k) => !shown.includes(k)), ...shown];
  const visible = shown.filter((k) => defByKey.has(k));
  // "Context" columns (for example Character and World on a table that is normally split into one table per
  // character) are added in front automatically whenever `contextActive` is true, unless already shown.
  const shownWithContext = contextActive ? [...contextKeys.filter((k) => !visible.includes(k) && defByKey.has(k)), ...visible] : visible;
  const visibleDefs = shownWithContext.map((k) => defByKey.get(k));
  const available = defs.filter((d) => !visible.includes(d.key));

  function persist(nextShown) {
    const next = { shown: nextShown, known: ownKeys };
    setSaved(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* not remembered */ }
    // For the plugin and the other PCs too, by label: shown at once, then as the database merged it.
    const shownLabels = nextShown.map((k) => defByKey.get(k)).filter(Boolean).map(sharedId);
    const ownLabels = ownDefs.map(sharedId);
    setSharedChoice(tableKey, { shown: shownLabels, known: [...new Set([...((shared && shared.known) || []), ...ownLabels])] });
    if (window.api && window.api.saveColumnChoice) {
      window.api.saveColumnChoice({ table: tableKey, shown: shownLabels, labels: defs.map(sharedId), known: ownLabels })
        .then((r) => { if (r && r.success && r.choice) setSharedChoice(tableKey, r.choice); }).catch(() => {});
    }
  }
  // Positions are edited in the full saved list, so a column that cannot be shown yet (its group of extra
  // columns is still loading) is not lost.
  function add(key) { if (!shown.includes(key)) persist([...shown, key]); }
  function remove(key) { if (!lockedKeys.includes(key)) persist(shown.filter((k) => k !== key)); }
  function move(fromKey, toKey) {
    if (fromKey === toKey || !shown.includes(fromKey) || !shown.includes(toKey)) return;
    const next = [...shown];
    next.splice(next.indexOf(toKey), 0, next.splice(next.indexOf(fromKey), 1)[0]);
    persist(next);
  }
  function moveBy(key, step) {
    const i = shown.indexOf(key);
    const j = i + step;
    if (i < 0 || j < 0 || j >= shown.length) return;
    const next = [...shown];
    [next[i], next[j]] = [next[j], next[i]];
    persist(next);
  }
  function reset() {
    setSaved(null);
    try { localStorage.removeItem(storageKey); } catch { /* ignore */ }
    // The table's own columns again everywhere.
    if (shared) setSharedChoice(tableKey, null);
    if (window.api && window.api.saveColumnChoice) window.api.saveColumnChoice({ table: tableKey, reset: true }).catch(() => {});
  }

  // Values for the extra columns that are shown.
  const extraKeys = visible.filter((k) => defByKey.get(k).extra);
  const ids = React.useMemo(() => {
    const list = [];
    for (const r of rows || []) {
      const id = idOf(r);
      if (id !== null && id !== undefined && id !== '') list.push(String(id));
    }
    return [...new Set(list)];
  }, [rows]);
  const wanted = subject && extraKeys.length > 0 && ids.length > 0 ? JSON.stringify([subject, ids, extraKeys]) : null;
  const [extras, setExtras] = useState({ values: {}, loaded: false, failed: null });
  const requestRef = useRef(0);
  useEffect(() => {
    if (!wanted) return;
    const mine = ++requestRef.current;
    const [subj, idList, keyList] = JSON.parse(wanted);
    window.api.getColumnExtras({ subject: subj, ids: idList, columns: keyList }).then((r) => {
      if (mine !== requestRef.current) return;
      if (r.success) setExtras({ values: r.values, loaded: true, failed: null });
      else setExtras({ values: {}, loaded: true, failed: r.error });
    }).catch((err) => {
      if (mine === requestRef.current) setExtras({ values: {}, loaded: true, failed: String(err.message || err) });
    });
  }, [wanted, refreshKey]);

  const rowsWithExtras = React.useMemo(() => {
    if (!wanted || !rows) return rows;
    return rows.map((r) => {
      const v = extras.values[String(idOf(r))];
      return { ...r, __x: v || (extras.loaded ? {} : undefined) };
    });
  }, [rows, extras, wanted]);

  const accessors = {};
  for (const d of defs) {
    accessors[d.key] = d.sort || ((row) => {
      const v = d.cell ? d.cell(row) : null;
      return typeof v === 'string' || typeof v === 'number' ? v : null;
    });
  }

  const { widths, startResize, fit } = useColumnWidths(tableKey, ownKeys);
  return {
    rows: rowsWithExtras,
    defs, visibleDefs, available, accessors,
    widths, startResize, fit,
    add, remove, move, moveBy, reset,
    isCustom: saved !== null,
    canAddMore: !!subject,
    extrasFailed: extras.failed,
    lockedKeys
  };
}

// "Columns" button with a menu: the columns shown (move them with the arrows, or drag the headers; remove
// with the cross), and an "Add a column" list of everything else that fits this table, searchable.
function ColumnPicker({ cols }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const boxRef = useRef(null);
  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const term = search.trim().toLowerCase();
  const matching = cols.available.filter((d) => matchesWords(`${d.label} ${d.group || ''}`, term));
  const groups = [];
  for (const d of matching) {
    const name = d.group || 'This table';
    let g = groups.find((x) => x.name === name);
    if (!g) { g = { name, items: [] }; groups.push(g); }
    g.items.push(d);
  }

  return (
    <span ref={boxRef} className="column-chooser-wrap">
      <button onClick={() => setOpen(!open)}>Columns</button>
      <TableExportButton />
      {cols.extrasFailed && !open && <span style={{ color: 'var(--danger)', marginLeft: 8 }}>Some added columns could not load</span>}
      {open && (
        <div className="column-chooser">
          <div className="column-chooser-title">Shown</div>
          {cols.visibleDefs.map((d, i) => (
            <div key={d.key} className="column-chooser-row" data-column={d.key}>
              <span>{d.label}</span>
              <span>
                <button disabled={i === 0} onClick={() => cols.moveBy(d.key, -1)} title="Move earlier">▲</button>
                <button disabled={i === cols.visibleDefs.length - 1} onClick={() => cols.moveBy(d.key, 1)} title="Move later">▼</button>
                <button disabled={cols.lockedKeys.includes(d.key)} onClick={() => cols.remove(d.key)} title={cols.lockedKeys.includes(d.key) ? 'This column always shows' : 'Hide this column'}>✕</button>
              </span>
            </div>
          ))}
          <div className="column-chooser-title" style={{ marginTop: 10 }}>Add a column</div>
          {cols.available.length > 8 && (
            <input className="column-chooser-search" placeholder="Search columns" value={search} onChange={(e) => setSearch(e.target.value)} />
          )}
          {cols.available.length === 0 && <div className="status">Every column is shown.</div>}
          {cols.available.length > 0 && matching.length === 0 && <div className="status">Nothing matches.</div>}
          <div className="column-chooser-add">
            {groups.map((g) => (
              <div key={g.name}>
                <div className="column-chooser-group">{g.name}</div>
                {g.items.map((d) => (
                  <div key={d.key} className="column-chooser-row" data-add={d.key}>
                    <span>{d.label}</span>
                    <button onClick={() => cols.add(d.key)}>+ Add</button>
                  </div>
                ))}
              </div>
            ))}
          </div>
          {cols.extrasFailed && <div className="status" style={{ color: 'var(--danger)' }}>Could not load the added columns: {cols.extrasFailed}</div>}
          <button style={{ marginTop: 10 }} onClick={cols.reset} disabled={!cols.isCustom}>Reset columns</button>
        </div>
      )}
    </span>
  );
}

// One resizable <th>. A thin drag handle sits on the right edge -
// mousedown there (not on the header text itself) starts the resize,
// so clicking/selecting header text still works normally.
function ResizableHeader({ label, columnKey, widths, startResize, fit, sortable, sortColumn, sortDirection, onSortClick, onMoveColumn }) {
  const [hovering, setHovering] = useState(false);
  const [dropTarget, setDropTarget] = useState(false);
  const thRef = useRef(null);
  // A column nobody has sized is fitted to its contents once the table has rows (and again when it gets more).
  const fittedAt = useRef(0);
  React.useLayoutEffect(() => {
    const table = fit && thRef.current ? thRef.current.closest('table') : null;
    const rows = table ? table.rows.length : 0;
    if (rows > 1 && rows !== fittedAt.current) {
      fittedAt.current = rows;
      fit(columnKey, thRef.current, false);
    }
  });
  const isSorted = sortable && sortColumn === columnKey;
  const COLUMN_DRAG = 'text/x-fleet-column';
  return (
    <th
      ref={thRef}
      className="resizable"
      style={{ width: `${widths[columnKey] || 150}px`, position: 'relative', boxShadow: dropTarget ? 'inset 3px 0 0 var(--accent)' : undefined }}
      onDragOver={onMoveColumn ? (e) => {
        if (!Array.from(e.dataTransfer.types).includes(COLUMN_DRAG)) return;
        e.preventDefault();
        setDropTarget(true);
      } : undefined}
      onDragLeave={onMoveColumn ? () => setDropTarget(false) : undefined}
      onDrop={onMoveColumn ? (e) => {
        setDropTarget(false);
        const from = e.dataTransfer.getData(COLUMN_DRAG);
        if (from) { e.preventDefault(); onMoveColumn(from, columnKey); }
      } : undefined}
    >
      <span
        draggable={!!onMoveColumn}
        onDragStart={onMoveColumn ? (e) => {
          e.dataTransfer.setData(COLUMN_DRAG, columnKey);
          e.dataTransfer.effectAllowed = 'move';
        } : undefined}
        onClick={sortable ? () => onSortClick(columnKey) : undefined}
        // Sorting by keyboard too: Tab to the heading, then Enter or Space.
        role={sortable ? 'button' : undefined}
        tabIndex={sortable ? 0 : undefined}
        onKeyDown={sortable ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSortClick(columnKey); } } : undefined}
        aria-label={sortable ? `Sort by ${label}${isSorted ? (sortDirection === 'asc' ? ', now lowest first' : ', now highest first') : ''}` : undefined}
        style={{ cursor: sortable ? 'pointer' : 'default', userSelect: 'none' }}
        title={sortable ? (onMoveColumn ? 'Click to sort, drag to move' : 'Click to sort') : undefined}
      >
        {label}
        {isSorted && (sortDirection === 'asc' ? ' \u25B2' : ' \u25BC')}
      </span>
      <div
        onMouseDown={(e) => { if (e.detail < 2) startResize(columnKey, e); }}
        onDoubleClick={fit ? (e) => { e.preventDefault(); fit(columnKey, thRef.current, true); } : undefined}
        onKeyDown={(e) => startResize(columnKey, e)}
        role="separator"
        aria-orientation="vertical"
        aria-label={`Width of ${label}: Left and Right arrows change it`}
        tabIndex={0}
        onMouseEnter={() => setHovering(true)}
        onMouseLeave={() => setHovering(false)}
        title={fit ? 'Drag to resize; double-click to fit the column to its contents' : 'Drag to resize'}
        style={{
          position: 'absolute',
          right: 0,
          top: 0,
          bottom: 0,
          width: '6px',
          cursor: 'col-resize',
          borderRight: hovering ? '2px solid var(--accent)' : '1px solid var(--border-strong)'
        }}
      />
    </th>
  );
}

// Shared column-sort mechanism. Click a sortable header: unsorted -> asc
// -> desc -> back to unsorted (which also restores Group by Account to
// whatever it was before sorting started, per explicit design). A
// separate "Reset Sorting" button does the same reset directly.
// A page's Filter box, as the plugin's: every word typed must appear (any case) in one of the row's values.
function matchesFilter(query, ...values) {
  const haystack = values.filter((v) => v !== null && v !== undefined).join('\n').toLowerCase();
  return String(query || '').toLowerCase().split(/\s+/).filter(Boolean).every((word) => haystack.includes(word));
}

// What's typed in each page's Filter box, kept while the app is open (as the plugin keeps it between pages).
const pageFilters = new Map();
function usePageFilter(page) {
  const [value, setValue] = useState(() => pageFilters.get(page) || '');
  const set = (v) => { pageFilters.set(page, v); setValue(v); };
  return [value, set];
}

function FilterBox({ value, onChange, page }) {
  return (
    <input type="search" className={`filter-box filter-${page}`} placeholder="Filter" aria-label="Filter" value={value}
      onChange={(e) => onChange(e.target.value)} style={{ width: '180px', marginLeft: '16px' }} />
  );
}

function useColumnSort() {
  const [sortColumn, setSortColumn] = useState(null);
  const [sortDirection, setSortDirection] = useState('asc');
  const prevGroupByAccountRef = useRef(null);

  function handleSortClick(columnKey, groupByAccountEnabled, setGroupByAccountEnabled) {
    if (sortColumn !== columnKey) {
      if (sortColumn === null && setGroupByAccountEnabled) {
        prevGroupByAccountRef.current = groupByAccountEnabled;
        setGroupByAccountEnabled(false);
      }
      setSortColumn(columnKey);
      setSortDirection('asc');
    } else if (sortDirection === 'asc') {
      setSortDirection('desc');
    } else {
      resetSort(setGroupByAccountEnabled);
    }
  }

  function resetSort(setGroupByAccountEnabled) {
    setSortColumn(null);
    setSortDirection('asc');
    if (prevGroupByAccountRef.current !== null && setGroupByAccountEnabled) {
      setGroupByAccountEnabled(prevGroupByAccountRef.current);
    }
    prevGroupByAccountRef.current = null;
  }

  return { sortColumn, sortDirection, handleSortClick, resetSort };
}

// Applies the active sort (if any) using per-column accessor functions.
// Nulls/blanks always sort to the end regardless of direction. Numeric
// values compare numerically; everything else compares as strings with
// natural (numeric-aware) ordering.
function applyColumnSort(rows, sortColumn, sortDirection, accessors) {
  if (!sortColumn || !accessors[sortColumn]) return rows;
  const accessor = accessors[sortColumn];
  return [...rows].sort((a, b) => {
    const av = accessor(a);
    const bv = accessor(b);
    const aBlank = av === null || av === undefined || av === '';
    const bBlank = bv === null || bv === undefined || bv === '';
    if (aBlank && bBlank) return 0;
    if (aBlank) return 1;
    if (bBlank) return -1;
    let cmp;
    if (typeof av === 'number' && typeof bv === 'number') cmp = av - bv;
    else cmp = String(av).localeCompare(String(bv), undefined, { numeric: true });
    return sortDirection === 'asc' ? cmp : -cmp;
  });
}

// Sorts by saved sort_index first (nulls/undefined last), then falls back
// to the character's name so newly-synced characters with no saved position
// are still in a stable, predictable order rather than random. Roster rows
// carry the name as `name`; Parts, Salvage and Subs rows as `character_name`.
function characterNameOf(row) {
  return row.name ?? row.character_name ?? '';
}

function sortRows(rows) {
  return [...rows].sort((a, b) => {
    const aHas = a.sort_index !== null && a.sort_index !== undefined;
    const bHas = b.sort_index !== null && b.sort_index !== undefined;
    if (aHas && bHas) return a.sort_index - b.sort_index;
    if (aHas && !bHas) return -1;
    if (!aHas && bHas) return 1;
    return characterNameOf(a).localeCompare(characterNameOf(b));
  });
}

// Same ordering convention as sortRows (roster sort_index first, alphabetical
// fallback), adapted for retainer rows - retainers don't have their own
// .name/.sort_index, they inherit their owner's roster position via
// owner_name/sort_index, with retainer_name as the final tiebreak for
// characters with multiple retainers.
function sortByRoster(rows) {
  return [...rows].sort((a, b) => {
    const aHas = a.sort_index !== null && a.sort_index !== undefined;
    const bHas = b.sort_index !== null && b.sort_index !== undefined;
    if (aHas && bHas && a.sort_index !== b.sort_index) return a.sort_index - b.sort_index;
    if (aHas && !bHas) return -1;
    if (!aHas && bHas) return 1;
    const ownerCmp = (a.owner_name || '').localeCompare(b.owner_name || '');
    if (ownerCmp !== 0) return ownerCmp;
    const aOrderHas = a.hire_order_index !== null && a.hire_order_index !== undefined;
    const bOrderHas = b.hire_order_index !== null && b.hire_order_index !== undefined;
    if (aOrderHas && bOrderHas && a.hire_order_index !== b.hire_order_index) return a.hire_order_index - b.hire_order_index;
    if (aOrderHas && !bOrderHas) return -1;
    if (!aOrderHas && bOrderHas) return 1;
    return (a.retainer_name || '').localeCompare(b.retainer_name || '');
  });
}

// Salvage brought back (get-salvage's broughtBack, characters/salvage-brought-back.js): what every voyage recorded
// brought back, at the fixed salvage prices, with each month on hover. On the Salvage page and the Summary.
function broughtBackSince(back) {
  return new Date(back.since).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
function BroughtBackLine({ back, full }) {
  if (!back) return null;
  return (
    <div className="brought-back" title={back.hover}>
      Brought back since {broughtBackSince(back)}: <span className="gil">{Math.round(back.gil).toLocaleString()} gil</span>
      {full && `, ${back.pieces.toLocaleString()} ${back.pieces === 1 ? 'piece' : 'pieces'} from ${back.voyages.toLocaleString()} ${back.voyages === 1 ? 'voyage' : 'voyages'}.`}
    </div>
  );
}
// Per account, when there's more than one.
function BroughtBackAccounts({ back }) {
  if (!back || back.accounts.length < 2) return null;
  return (
    <div className="brought-back brought-back-accounts dim">
      {back.accounts.map((a, i) => (
        <React.Fragment key={a.label || ''}>{i > 0 && ' · '}{a.label || 'Ungrouped'}: <span className="gil">{Math.round(a.gil).toLocaleString()} gil</span></React.Fragment>
      ))}
    </div>
  );
}

function groupByAccount(rows) {
  const groups = {};
  for (const row of rows) {
    const key = row.account_label || 'Ungrouped';
    if (!groups[key]) groups[key] = [];
    groups[key].push(row);
  }

  const labels = Object.keys(groups).sort((a, b) => {
    if (a === 'Ungrouped') return 1;
    if (b === 'Ungrouped') return -1;
    return a.localeCompare(b);
  });

  return labels.map((label) => ({ label, rows: groups[label] }));
}

// "40 min", "5 h", "3 days".
function formatSpan(ms) {
  const minutes = Math.max(0, Math.floor(ms / 60000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} h`;
  return `${Math.floor(hours / 24)} days`;
}

// A small amber tag beside a character the plugin no longer syncs (behind the rest of its account by
// the "Plugin not syncing" setting): its data is as it was then.
function NotSyncedTag({ behindMs }) {
  if (behindMs === null || behindMs === undefined) return null;
  return (
    <span className="not-synced-tag"
      title={`Not synced for ${formatSpan(behindMs)} while the rest of its account is. Its data is as it was then. Untick it in the plugin and use × to remove it, or tick it again.`}>
      not synced
    </span>
  );
}

// Characters two setups of the plugin keep overwriting (characters/shared-sync.js), on the Summary and the PCs page:
// what is happening and the two ways to fix it. characters: [{ cid, name, world, labels }].
function SharedSyncWarning({ characters }) {
  if (!characters || characters.length === 0) return null;
  const label = (l) => l || '(no label)';
  const line = (c) => `${c.name || `Character ${c.cid}`}${c.world ? ` (${c.world})` : ''}: ${c.labels.map(label).join(' and ')}`;
  const one = characters.length === 1;
  return (
    <div className="pcs-update-plugin shared-sync" role="status">
      <strong>
        {one ? `${line(characters[0])}.` : `${characters.length} characters are synced by more than one game.`}
      </strong>
      {one ? ' This character is synced by more than one game.' : ''} Each game overwrites the
      other's subs and account label for {one ? 'it' : 'them'}, usually because one game's AutoRetainer still has an
      old copy of {one ? 'it' : 'them'}. To fix it:
      <ol>
        <li>
          Log in as {one ? 'the character' : 'each character'} once on the game that plays it. From then on, only
          the game a character last logged in on syncs it, so the old copy is left alone.
        </li>
        <li>
          If you'd rather not wait, tidy AutoRetainer on the game that doesn't play {one ? 'the character' : 'a character'}: in
          AutoRetainer's settings, open Advanced → Character Synchronization and click Prune deleted characters
          (AutoRetainer asks for the JustBackup plugin first, so it can keep a backup).
        </li>
      </ol>
      {!one && (
        <details>
          <summary>Which characters</summary>
          <ul className="shared-sync-list">{characters.map((c) => <li key={c.cid}>{line(c)}</li>)}</ul>
        </details>
      )}
      <span className="alerts-help">This goes away once {one ? 'its label has' : 'their labels have'} stopped switching for 3 days.</span>
    </div>
  );
}

// Characters, or setups of the plugin (PCs page), with no account label: the app can't tell which account they are
// on, setups on one PC share a row on the PCs page, and two setups syncing the same character can't be spotted.
function NoLabelNote({ characters = 0, setups = 0 }) {
  if (!characters && !setups) return null;
  const what = setups
    ? `${setups} game${setups === 1 ? '' : 's'} ${setups === 1 ? 'has' : 'have'} no account label`
    : `${characters} character${characters === 1 ? ' has' : 's have'} no account label`;
  return (
    <div className="supplies-note no-label-note">
      <span className="note-warn">{what},</span> so Fleet Companion can't tell which account {setups ? (setups === 1 ? 'it syncs' : 'they sync') : (characters === 1 ? 'it is on' : 'they are on')} or
      spot two games syncing the same character. In each game's Fleet Companion plugin settings, fill in Account Label,
      for example with the account's name.
    </div>
  );
}

// Characters no setup syncs (characters/owner-skips.js): the setup a character last logged in on is the only one that
// syncs it, and that setup is syncing without it, usually because its AutoRetainer no longer has it. (A character
// unticked on a setup is never that setup's, from plugin 1.0.2's second test build on, so it doesn't end up here.)
function NotSyncedAnywhereNote({ characters }) {
  if (!characters || characters.length === 0) return null;
  const setup = (c) => `${c.label || '(no label)'} on ${c.pc}`;
  const one = characters.length === 1;
  return (
    <div className="supplies-note not-synced-anywhere">
      <span className="note-warn">{one ? '1 character isn\'t' : `${characters.length} characters aren't`} synced by any game:</span>{' '}
      {characters.map((c) => `${c.name} (${c.world}, last logged in on ${setup(c)})`).join('; ')}. Only the game a character last
      logged in on syncs it, and {one ? 'that game is' : 'those games are'} syncing without {one ? 'it' : 'them'}, usually because
      its AutoRetainer no longer has {one ? 'it' : 'them'}. Log in as {one ? 'it' : 'each'} once on the game that
      should sync {one ? 'it' : 'them'}.
    </div>
  );
}

function formatHouse(row) {
  if (!row.has_house) return '—';
  const district = row.district_name || `City ${row.house_city}`;
  return `${district} W${row.house_ward} P${row.house_plot}`;
}

// How long since an FC house was last entered (house_days from house-warning.js): "Today", "1 day ago", ...
function formatHouseAge(row) {
  if (!row.has_house) return '—';
  if (row.house_days === null || row.house_days === undefined) return 'Unknown';
  if (row.house_days === 0) return 'Today';
  return `${row.house_days} day${row.house_days === 1 ? '' : 's'} ago`;
}

// The same, coloured: amber from the warning setting, red from 30 days or with no date.
function HouseAge({ row }) {
  if (!row.has_house) return '—';
  const when = row.house_last_visited ? `Last entered ${whenText(row.house_last_visited)}` : 'FC Tracker has no date for this house yet';
  return <span className={`house-age ${row.house_level || ''}`} title={when}>{formatHouseAge(row)}</span>;
}

// The header row and a body row's cells for any table built with useTableColumns. `ctx` is passed to each
// column's cell() for columns that need the table's handlers (for example a checkbox).
function ColumnHeadCells({ cols, sortColumn = null, sortDirection = 'asc', onSortClick }) {
  return cols.visibleDefs.map((def) => (
    <ResizableHeader key={def.key} label={def.label} columnKey={def.key} widths={cols.widths} startResize={cols.startResize} fit={cols.fit}
      sortable={def.sortable !== false} sortColumn={sortColumn} sortDirection={sortDirection} onSortClick={onSortClick} onMoveColumn={cols.move} />
  ));
}
// A number, alone or with its unit ("1,538", "35.4", "36 days", "500 gil", "12%", "new" for a sub's rank): set to the
// right, as the plugin's tables do, so the figures line up down the column.
const NUMBER_LIKE = /^(?:[-+]?[\d,]+(?:\.\d+)?\s*(?:gil|days?|%)?|new)$/;
function plainText(node) {
  if (node === null || node === undefined || node === false) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(plainText).join('');
  if (React.isValidElement(node)) {
    if (['input', 'select', 'button', 'textarea', 'a'].includes(node.type)) return null;
    const inner = plainText(node.props.children);
    return inner;
  }
  return null;
}
function isNumberCell(content) {
  if (typeof content === 'number') return true;
  const text = plainText(content);
  return typeof text === 'string' && text.trim() !== '' && /\d|^new$/.test(text.trim()) && NUMBER_LIKE.test(text.trim());
}
function ColumnBodyCells({ cols, row, ctx }) {
  // A column whose cell needs its own <td> (for example one with a hover tooltip) gives `td(row, ctx)` instead of `cell`.
  return cols.visibleDefs.map((def) => {
    if (def.td) return <React.Fragment key={def.key}>{def.td(row, ctx)}</React.Fragment>;
    const content = def.cell(row, ctx);
    const own = def.cellStyle ? def.cellStyle(row) : undefined;
    const style = isNumberCell(content) && !(own && own.textAlign) ? { textAlign: 'right', fontVariantNumeric: 'tabular-nums', ...own } : own;
    return <td key={def.key} style={style}>{content}</td>;
  });
}

// A whole table from useTableColumns: the Columns menu's choice and order, resizable headers you can drag to
// move, and click-to-sort (`sort` from useColumnSort). rowKey(row) gives each row's key; rowClassName(row)
// an optional class; ctx is handed to every cell (for buttons that need the tab's functions).
function ColumnTable({ cols, sort, rows, rowKey, rowClassName, className, ctx }) {
  const sorted = sort && sort.sortColumn ? applyColumnSort(rows, sort.sortColumn, sort.sortDirection, cols.accessors) : rows;
  return (
    <table className={className}>
      <thead>
        <tr>
          <ColumnHeadCells cols={cols} sortColumn={sort ? sort.sortColumn : null} sortDirection={sort ? sort.sortDirection : 'asc'}
            onSortClick={sort ? (key) => sort.handleSortClick(key) : undefined} />
        </tr>
      </thead>
      <tbody>
        {sorted.map((r) => (
          <tr key={rowKey(r)} className={rowClassName ? rowClassName(r) : undefined}><ColumnBodyCells cols={cols} row={r} ctx={ctx} /></tr>
        ))}
      </tbody>
    </table>
  );
}

// ---- "Copy table" / "Export to CSV": right-click any table in the app, or its Export button ----

// What a cell shows, as text: a box's value, a list's choice, a tick as Yes/No, otherwise its text (for a
// heading as written, not in the capitals the page shows it in, and without the sort arrow).
function tableCellText(cell) {
  if (cell.tagName === 'TH') return (cell.textContent || '').replace(/[\u25B2\u25BC]/g, '').replace(/\s+/g, ' ').trim();
  const control = cell.querySelector('input, select, textarea');
  if (control) {
    if (control.type === 'checkbox' || control.type === 'radio') return control.checked ? 'Yes' : 'No';
    if (control.tagName === 'SELECT') return control.selectedOptions.length ? control.selectedOptions[0].textContent.trim() : '';
    return control.value;
  }
  return (cell.innerText || cell.textContent || '').replace(/\s+/g, ' ').trim();
}

// A table's rows as text, with a spanning cell followed by empty ones so the columns line up.
function tableToRows(table) {
  const rows = [];
  for (const tr of table.rows) {
    const row = [];
    for (const cell of tr.cells) {
      row.push(tableCellText(cell));
      for (let i = 1; i < (cell.colSpan || 1); i++) row.push('');
    }
    rows.push(row);
  }
  return rows;
}

// How often the page shown reloads, in seconds (fixed times, as the plugin's), for the "Updated … ago" line.
const RefreshEveryContext = React.createContext(300);

// When a page's data last arrived: the time each new value (a successful load) came in.
function useLoadedAt(value) {
  const [at, setAt] = useState(null);
  useEffect(() => { if (value) setAt(Date.now()); }, [value]);
  return at;
}

// "Every minute", "every 5 minutes" or "every 30 seconds", as the plugin's.
function everyText(seconds) {
  return seconds === 60 ? 'minute' : seconds > 60 ? `${Math.round(seconds / 60)} minutes` : `${seconds} seconds`;
}

// "Updated 12s ago (every 5 minutes)." under a page's controls, as the plugin's. every={null}: no "(every ...)" (the
// Summary, which reads on several timings: "Updated 12s ago", with title on hover).
function UpdatedLine({ at, every: given, title }) {
  const context = React.useContext(RefreshEveryContext);
  const every = given === undefined ? context : given;
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  if (!at) return null;
  return <div className="dim updated-line" title={title}>Updated {formatAge(now - at)}{every === null ? '' : ` (every ${everyText(every)}).`}</div>;
}

// The last change saved, as the plugin's edit line: "Saving..." while one is being saved, then "Saved: the Income
// window." (or "Couldn't save the Income window: why") for 8 seconds, on whichever page shows <EditLine />.
const editState = { saving: 0, note: null, listeners: new Set() };
function editChanged() { editState.listeners.forEach((f) => f()); }
// Saves through save() (which returns { success, error }) and notes the result under what.
async function runEdit(what, save) {
  editState.saving++;
  editChanged();
  let result;
  try { result = await save(); } catch (err) { result = { success: false, error: err.message }; }
  editState.saving--;
  editState.note = { what, error: result && result.success === false ? (result.error || 'unknown error') : null, at: Date.now() };
  editChanged();
  return result;
}
function EditLine({ inline = false }) {
  const [, redraw] = useState(0);
  useEffect(() => {
    const f = () => redraw((n) => n + 1);
    editState.listeners.add(f);
    const t = setInterval(f, 1000);
    return () => { editState.listeners.delete(f); clearInterval(t); };
  }, []);
  const Tag = inline ? 'span' : 'div';
  const cls = `edit-line${inline ? ' inline' : ''}`;
  if (editState.saving > 0) return <Tag className={`${cls} dim`}>Saving...</Tag>;
  const n = editState.note;
  if (!n || Date.now() - n.at > 8000) return null;
  return n.error === null
    ? <Tag className={`${cls} tone-good`}>Saved: {n.what}.</Tag>
    : <Tag className={`${cls} tone-warn`}>Couldn't save {n.what}: {n.error}</Tag>;
}

// The Reset Sorting button's hover, as the plugin's.
const RESET_SORT_HOVER = "Back to the table's own order (the Character Roster's for characters).";

// A name for the export: the tab, and the nearest heading above the table (a table's data-export-title instead,
// and headings marked data-export-skip passed over, as the plugin's).
function tableTitle(table) {
  if (table.dataset && table.dataset.exportTitle) {
    const tab0 = document.querySelector('.sidebar-button.active .sidebar-label');
    return [tab0 ? tab0.textContent.trim() : '', table.dataset.exportTitle].filter(Boolean).join(' - ');
  }
  const tab = document.querySelector('.sidebar-button.active .sidebar-label');
  let heading = null;
  for (let node = table; node && !heading && node !== document.body; node = node.parentElement) {
    for (let sibling = node.previousElementSibling; sibling && !heading; sibling = sibling.previousElementSibling) {
      if (/^H[1-4]$/.test(sibling.tagName) && !sibling.hasAttribute('data-export-skip')) heading = sibling;
    }
  }
  // Its text before any span, without a closing colon ("Loot per Voyage: 1,234 gil a day" -> "Loot per Voyage"), as the plugin's.
  const parts = [tab ? tab.textContent.trim() : '', heading ? heading.childNodes[0].textContent.trim().replace(/:$/, '').trim() : ''].filter(Boolean);
  return [...new Set(parts)].join(' - ') || 'Table';
}

// The first table after a control (its next siblings, then its parents' next siblings): the table its controls belong to.
function tableAfter(el) {
  for (let node = el; node && node !== document.body; node = node.parentElement) {
    for (let s = node.nextElementSibling; s; s = s.nextElementSibling) {
      if (s.tagName === 'TABLE') return s;
      const inside = s.querySelector && s.querySelector('table');
      if (inside) return inside;
    }
  }
  return null;
}

// Export beside Columns, as the plugin's: the same menu as right-clicking the table (Copy table, Export to CSV).
// first: the first thing on its line, so no gap before it.
function TableExportButton({ first } = {}) {
  const open = (e) => {
    const table = tableAfter(e.currentTarget.closest('.controls') || e.currentTarget);
    if (!table) return;
    const r = e.currentTarget.getBoundingClientRect();
    // After this click has finished (a click anywhere closes the menu).
    setTimeout(() => document.dispatchEvent(new CustomEvent('table-export-menu', { detail: { x: r.left, y: r.bottom + 2, table } })), 0);
  };
  return <button className="table-export-button" style={{ marginLeft: first ? 0 : 6 }} onClick={open}>Export</button>;
}

function TableExportMenu() {
  const [menu, setMenu] = useState(null);
  const [note, setNote] = useState(null);
  const noteTimer = useRef(null);

  useEffect(() => {
    function onContextMenu(e) {
      const table = e.target.closest && e.target.closest('table');
      if (!table || e.target.closest('input, textarea')) { setMenu(null); return; }
      e.preventDefault();
      setMenu({ x: e.clientX, y: e.clientY, table });
    }
    function close() { setMenu(null); }
    function onButton(e) { setMenu(e.detail); }
    document.addEventListener('table-export-menu', onButton);
    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('click', close);
    window.addEventListener('blur', close);
    return () => {
      document.removeEventListener('table-export-menu', onButton);
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('click', close);
      window.removeEventListener('blur', close);
    };
  }, []);

  // Each note shows for 3 seconds from when it appears (an earlier one's timer doesn't cut a later one short).
  function flash(text) {
    setNote(text);
    clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setNote(null), 3000);
  }

  async function exportCsv() {
    const { table } = menu;
    setMenu(null);
    const result = await window.api.saveCsv({ title: tableTitle(table), rows: tableToRows(table) });
    if (!result.success) flash(`Export failed: ${result.error}`);
    else if (!result.canceled) flash(`Saved ${result.filePath}`);
  }

  function copy() {
    const { table } = menu;
    setMenu(null);
    const text = tableToRows(table).map((row) => row.map((cell) => cell.replace(/[\t\n]/g, ' ')).join('\t')).join('\n');
    navigator.clipboard.writeText(text).then(() => flash('Table copied: paste it into a spreadsheet.'), () => flash("Couldn't copy the table: click in the window and try again."));
  }

  return (
    <React.Fragment>
      {menu && (
        <div className="table-menu" style={{ left: Math.min(menu.x, window.innerWidth - 220), top: Math.min(menu.y, window.innerHeight - 80) }}
          onClick={(e) => e.stopPropagation()}>
          <button onClick={copy}>Copy table</button>
          <button onClick={exportCsv}>Export to CSV</button>
        </div>
      )}
      {note && <div className="table-menu-note">{note}</div>}
    </React.Fragment>
  );
}
