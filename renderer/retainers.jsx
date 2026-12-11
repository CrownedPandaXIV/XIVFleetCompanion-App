// Retainers page: venture status, gear item level against each retainer's target, gear suggestions.

// Standard/Extravagant cell with a hover popup showing the real
// per-item breakdown (name, qty, price each, subtotal) behind that
// total. Popup only renders while hovering - no click/toggle state
// needed, matches a plain tooltip pattern.
// Done in green; idle in amber when the retainer has a class (it could be out on a venture), dim when it hasn't.
// The countdowns share the Subs page's one clock (subs.jsx subscribeSubsClock), so hundreds of retainers out don't
// each run a timer, and they all change together.
function RetainerStatusCell({ hasVenture, ventureEndsAt, hasJob = true }) {
  const [openedAt] = useState(() => Math.floor(Date.now() / 1000));
  const endEpoch = ventureEndsAt ? Number(ventureEndsAt) : 0;
  const ticking = !!hasVenture && endEpoch > Math.max(openedAt, subsClock.now);
  const nowEpoch = React.useSyncExternalStore(ticking ? subscribeSubsClock : noSubscription, () => Math.max(openedAt, subsClock.now));
  const onVenture = !!hasVenture && endEpoch > 0 && endEpoch > nowEpoch;

  if (!hasVenture || !endEpoch) return <span className={hasJob ? 'tone-warn' : 'dim'}>Idle</span>;
  if (!onVenture) return <span className="tone-good">Venture Complete</span>;
  // The countdown, then when it's done, softer.
  return <>{formatCountdown(endEpoch - nowEpoch)}<span className="dim" style={{ marginLeft: 8 }}>{finishClock(endEpoch)}</span></>;
}

// One equipped-slot row inside the Avg ilvl hover breakdown. Mismatch/Empty
// rows are hoverable a second time to show ranked gear suggestions - fetched
// on demand (only when actually hovered), based on the retainer's SAVED
// target (same values Status is computed from), not any unsaved draft
// input. Wrong Job rows get no suggestions - no amount of "closer to
// target" gear helps if the job can't wear that slot's item family at all.
function GearSlotRow({ slot, jobAbbreviation, targetMode, targetValue, onlyCrafted }) {
  const [hovering, setHovering] = useState(false);
  const [suggestions, setSuggestions] = useState(null);
  const canSuggest = (slot.status === 'Mismatch' || slot.status === 'Empty') && !!targetMode && targetValue != null;

  useEffect(() => {
    if (hovering && canSuggest && suggestions === null) {
      window.api.getGearSuggestions({
        jobAbbreviation, targetMode, targetValue, onlyCrafted, slotLabel: slot.label
      }).then((result) => {
        setSuggestions(result.success ? result.rows : []);
      });
    }
  }, [hovering, canSuggest, suggestions]);

  const statusColor = slot.status === 'OK' ? 'var(--good)' : (slot.status === 'Mismatch' || slot.status === 'Wrong Job' || slot.status === 'Empty') ? 'var(--danger)' : 'var(--dim)';

  return (
    <tr>
      <td style={{ padding: '2px 6px' }}>{slot.label}</td>
      <td style={{ padding: '2px 6px', whiteSpace: 'nowrap' }}>{slot.itemName || 'Empty'}</td>
      <td style={{ padding: '2px 6px' }}>{slot.levelItem ?? '—'}</td>
      <td
        style={{ padding: '2px 6px', color: statusColor, position: 'relative', cursor: canSuggest ? 'help' : 'default' }}
        onMouseEnter={() => setHovering(true)}
        onMouseLeave={() => setHovering(false)}
      >
        <span style={canSuggest ? { textDecoration: 'underline dotted', textUnderlineOffset: '3px' } : undefined}>
          {slot.status || '—'}
        </span>
        {hovering && canSuggest && suggestions && (
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: '100%',
              marginLeft: '8px',
              zIndex: 30,
              background: 'var(--panel)',
              border: '1px solid var(--border-strong)',
              padding: '8px',
              width: 'max-content',
              boxShadow: '0 4px 12px rgba(0,0,0,0.4)'
            }}
          >
            {suggestions.length === 0 ? (
              <div style={{ fontSize: '0.85em', color: 'var(--dim)' }}>No eligible gear found.</div>
            ) : (
              <table style={{ width: 'auto', tableLayout: 'auto' }}>
                <thead>
                  <tr>
                    <th style={{ padding: '2px 6px' }}>Item</th>
                    <th style={{ padding: '2px 6px' }}>Level</th>
                    <th style={{ padding: '2px 6px' }}>ilvl</th>
                  </tr>
                </thead>
                <tbody>
                  {suggestions.map((s) => (
                    <tr key={s.id}>
                      <td style={{ padding: '2px 6px', whiteSpace: 'nowrap' }}>{s.name}</td>
                      <td style={{ padding: '2px 6px' }}>{s.level_equip ?? '—'}</td>
                      <td style={{ padding: '2px 6px' }}>{s.level_item ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </td>
    </tr>
  );
}

// Green when the gear meets the retainer's target (every slot OK), amber when any slot falls short, none without one.
function gearTone(targetMode, slots) {
  if (!targetMode || slots.length === 0) return undefined;
  return slots.some((s) => s.status === 'Mismatch' || s.status === 'Wrong Job' || s.status === 'Empty') ? 'tone-warn' : 'tone-good';
}

function AvgIlvlCell({ itemsSeen = true, avgIlvl, gearSlots, jobAbbreviation, targetMode, targetValue, onlyCrafted }) {
  const [hovering, setHovering] = useState(false);
  const slots = gearSlots || [];

  return (
    <td
      style={{ position: 'relative', cursor: slots.length > 0 ? 'help' : 'default' }}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      title={itemsSeen ? undefined : "Allagan Tools hasn't seen this retainer's items yet: open it at a summoning bell on a PC running the plugin."}
    >
      <span className={gearTone(targetMode, slots)} style={slots.length > 0 ? { textDecoration: 'underline dotted', textUnderlineOffset: '3px' } : undefined}>
        {typeof avgIlvl === 'number' ? avgIlvl.toFixed(1) : '—'}
      </span>
      {hovering && slots.length > 0 && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            zIndex: 20,
            background: 'var(--panel)',
            border: '1px solid var(--border-strong)',
            padding: '8px',
            width: 'max-content',
            boxShadow: '0 4px 12px rgba(0,0,0,0.4)'
          }}
        >
          <table style={{ width: 'auto', tableLayout: 'auto' }}>
            <thead>
              <tr>
                <th style={{ padding: '2px 6px' }}>Slot</th>
                <th style={{ padding: '2px 6px' }}>Item</th>
                <th style={{ padding: '2px 6px' }}>ilvl</th>
                <th style={{ padding: '2px 6px' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {slots.map((s, i) => (
                <GearSlotRow
                  key={i}
                  slot={s}
                  jobAbbreviation={jobAbbreviation}
                  targetMode={targetMode}
                  targetValue={targetValue}
                  onlyCrafted={onlyCrafted}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </td>
  );
}

// The Retainers page's own columns. Gear target saves through the page (`ctx`: onSaveTarget, onClearTarget).
const RETAINER_COLUMN_DEFS = [
  // The owner once, on their first retainer (while the table isn't sorted by a column).
  { key: 'owner', label: 'Owner', cell: (r) => (r.sameOwnerAbove ? '' : <CharacterName name={r.owner_name} world={r.world} />), sort: (r) => r.owner_name },
  { key: 'retainer', label: 'Retainer', locked: true, cell: (r) => r.retainer_name, sort: (r) => r.retainer_name },
  // The class in its role's colour, the level softer.
  { key: 'job', label: 'Class/Level', cell: (r) => (r.job_abbreviation
    ? <><span className={roleClass(r.job_abbreviation)}>{r.job_abbreviation}</span> <span className="dim">{r.level ?? '?'}</span></>
    : <span className="dim">—</span>), sort: (r) => r.job_abbreviation },
  { key: 'gil', label: 'Gil', td: (r) => <td className="num"><GilText gil={typeof r.gil === 'number' ? r.gil : null} /></td>, sort: (r) => (typeof r.gil === 'number' ? r.gil : null) },
  { key: 'avgIlvl', label: 'Avg ilvl', sort: (r) => (typeof r.avg_ilvl === 'number' ? r.avg_ilvl : null),
    td: (r) => <AvgIlvlCell itemsSeen={r.items_seen} avgIlvl={r.avg_ilvl} gearSlots={r.gear_slots} jobAbbreviation={r.job_abbreviation} targetMode={r.target_mode} targetValue={r.target_value} onlyCrafted={r.only_crafted} /> },
  { key: 'ventureType', label: 'Venture type', cell: (r) => r.venture_type || '—', sort: (r) => r.venture_type },
  { key: 'status', label: 'Status', sort: (r) => (r.has_venture && Number(r.venture_ends_at) > 0 ? Number(r.venture_ends_at) : null), cell: (r) => <RetainerStatusCell hasVenture={r.has_venture} ventureEndsAt={r.venture_ends_at} hasJob={!!r.job_abbreviation} /> },
  // The target ("ilvl 90, crafted only"), and Edit: a small box with the mode, value and crafted-only, Save and Clear,
  // as the plugin's Gear target column (MainWindow.Edits.cs TargetCell).
  { key: 'target', label: 'Gear target', sort: (r) => (r.target_mode ? `${r.target_mode} ${String(r.target_value ?? 0).padStart(4, '0')}` : null),
    td: (r, ctx) => <GearTargetCell retainer={r} ctx={ctx} /> },
];
// Master-list columns the Retainers page already has of its own.
const RETAINER_DUPLICATE_EXTRAS = ['x_world'];

// The words for a saved gear target, as the plugin's: "Level 90", "ilvl 610, crafted only".
function gearTargetText(r) {
  return `${r.target_mode === 'level' ? 'Level' : 'ilvl'} ${r.target_value ?? ''}${r.only_crafted ? ', crafted only' : ''}`;
}

// A popover that closes on a click elsewhere or Escape.
function useClosingPopover() {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  return { open, setOpen, box };
}

// The Gear target cell: the target as saved, and Edit. The box starts from the saved target each time it opens (a
// target changed in the game shows after a refresh, as the plugin does), so Save never writes an old copy back. Clear
// takes the target away (its retainer_gear_targets row goes).
function GearTargetCell({ retainer: r, ctx }) {
  const { open, setOpen, box } = useClosingPopover();
  const [draft, setDraft] = useState({ mode: '', value: '', crafted: false });
  const start = () => {
    setDraft({ mode: r.target_mode || '', value: r.target_value ?? '', crafted: !!r.only_crafted });
    setOpen(true);
  };
  async function save() {
    const result = await ctx.onSaveTarget(r.retainer_id, r.retainer_name, {
      targetMode: draft.mode || null,
      targetValue: draft.value === '' || (!draft.mode && Number(draft.value) === 0) ? null : Number(draft.value),
      onlyCrafted: draft.crafted,
    });
    if (result.success) setOpen(false);
  }
  async function clear() {
    const result = await ctx.onClearTarget(r.retainer_id, r.retainer_name);
    if (result.success) setOpen(false);
  }
  return (
    <td style={{ whiteSpace: 'nowrap', position: 'relative' }}>
      <span ref={box}>
        {r.target_mode ? gearTargetText(r) : <span className="dim">—</span>}{' '}
        <button type="button" className="gear-target-edit" onClick={() => (open ? setOpen(false) : start())}>Edit</button>
        {open && (
          <div className="gear-target-box">
            <div>Gear target for {r.retainer_name}</div>
            <label>
              <select value={draft.mode} onChange={(e) => setDraft({ ...draft, mode: e.target.value })}>
                <option value="">—</option>
                <option value="level">Level</option>
                <option value="ilvl">ilvl</option>
              </select> Target mode
            </label>
            <label>
              <input type="number" value={draft.value} disabled={!draft.mode} style={{ width: '80px' }}
                onChange={(e) => setDraft({ ...draft, value: e.target.value })} /> Target value
            </label>
            <label>
              <input type="checkbox" checked={draft.crafted} onChange={(e) => setDraft({ ...draft, crafted: e.target.checked })} /> Only crafted gear counts
            </label>
            <div>
              <button type="button" onClick={save}>Save</button>{' '}
              <button type="button" onClick={clear}>Clear</button>{' '}
              <button type="button" onClick={() => setOpen(false)}>Cancel</button>
            </div>
          </div>
        )}
      </span>
    </td>
  );
}

function RetainersView({ refreshKey }) {
  const [rows, setRows] = useState(null);
  const loadedAt = useLoadedAt(rows);
  const [error, setError] = useState(null);
  const [groupByAccountEnabled, setGroupByAccountEnabled] = useState(true);

  const retainersSort = useColumnSort();
  const retainersCols = useTableColumns({
    tableKey: 'retainers',
    ownDefs: RETAINER_COLUMN_DEFS,
    subject: 'character',
    excludeExtras: RETAINER_DUPLICATE_EXTRAS,
    rows,
    idOf: (r) => r.owner_cid,
    refreshKey
  });
  const retainersSortOnClick = (col) => retainersSort.handleSortClick(col, groupByAccountEnabled, setGroupByAccountEnabled);

  // Refetch (not local patch) after save/clear - status is computed
  // server-side against the retainer's target, so a local optimistic
  // patch would leave the hover breakdown's Status column stale until
  // the next full refresh.
  const fetchRetainerTargets = React.useCallback(async () => {
    const result = await window.api.getRetainerTargets();
    if (result.success) {
      setRows(sortByRoster(result.rows));
      setError(null);
    } else {
      setError(result.error);
    }
  }, []);

  useEffect(() => {
    fetchRetainerTargets();
  }, [refreshKey, fetchRetainerTargets]);

  async function handleSaveTarget(retainerId, name, payload) {
    const result = await runEdit(`${name}'s gear target`, () => window.api.saveRetainerTarget({ retainerId, ...payload }));
    if (result.success) await fetchRetainerTargets();
    return result;
  }

  async function handleClearTarget(retainerId, name) {
    const result = await runEdit(`clearing ${name}'s gear target`, () => window.api.deleteRetainerTarget(retainerId));
    if (result.success) await fetchRetainerTargets();
    return result;
  }

  // The Filter box, as the plugin's: owner, retainer, account, class and venture.
  const [retainersFilter, setRetainersFilter] = usePageFilter('retainers');

  if (error && rows === null) return <div className="error">Failed to load: {error}</div>;
  if (rows === null) return <div className="status">Loading...</div>;

  const shownRows = retainersCols.rows.filter((r) => matchesFilter(retainersFilter, r.owner_name, r.retainer_name, r.account_label, r.job_abbreviation, r.venture_type));

  const table = (rowsToShow) => (
    <table>
      <thead>
        <tr><ColumnHeadCells cols={retainersCols} sortColumn={retainersSort.sortColumn} sortDirection={retainersSort.sortDirection} onSortClick={retainersSortOnClick} /></tr>
      </thead>
      <tbody>
        {rowsToShow.map((r, i) => (
          <tr key={r.retainer_id}>
            <ColumnBodyCells cols={retainersCols} row={{ ...r, sameOwnerAbove: !retainersSort.sortColumn && i > 0 && String(rowsToShow[i - 1].owner_cid) === String(r.owner_cid) }}
              ctx={{ onSaveTarget: handleSaveTarget, onClearTarget: handleClearTarget }} />
          </tr>
        ))}
      </tbody>
    </table>
  );

  const retainersSorted = retainersSort.sortColumn
    ? applyColumnSort(shownRows, retainersSort.sortColumn, retainersSort.sortDirection, retainersCols.accessors)
    : shownRows;

  return (
    <div className="retainers-view">
      {error && <div className="error">Could not update: {error}. Showing what was loaded before.</div>}
      <div className="controls">
        {!retainersSort.sortColumn && (
          <label>
            <input
              type="checkbox"
              checked={groupByAccountEnabled}
              onChange={(e) => setGroupByAccountEnabled(e.target.checked)}
            />
            {' '}Group by account
          </label>
        )}
        {retainersSort.sortColumn && (
          <button title={RESET_SORT_HOVER} onClick={() => retainersSort.resetSort(setGroupByAccountEnabled)}>Reset Sorting</button>
        )}
        <span style={{ marginLeft: '16px' }}><ColumnPicker cols={retainersCols} /></span>
        <FilterBox page="retainers" value={retainersFilter} onChange={setRetainersFilter} />
      </div>
      <UpdatedLine at={loadedAt} />
      <EditLine />

      <UnseenRetainers rows={rows} />

      {rows.length === 0 && <div className="status">No retainers found.</div>}
      {rows.length > 0 && shownRows.length === 0 && <div className="status">Nothing matches.</div>}

      {shownRows.length > 0 && retainersSort.sortColumn && table(retainersSorted)}

      {shownRows.length > 0 && !retainersSort.sortColumn && groupByAccountEnabled &&
        groupByAccount(shownRows).map((group) => (
          <div key={group.label} className="account-group">
            <h1 style={{ fontSize: '17px', padding: '16px 24px 4px' }}>{group.label} <span className="count">· {group.rows.length} retainer{group.rows.length === 1 ? '' : 's'}</span></h1>
            {table(group.rows)}
          </div>
        ))}

      {shownRows.length > 0 && !retainersSort.sortColumn && !groupByAccountEnabled && table(shownRows)}
    </div>
  );
}

// Retainers none of whose items are stored. Allagan Tools only knows a retainer's items once it has
// been opened at a summoning bell on a PC running the plugin, so until then Where Is It?, the
// Shopping List and the salvage counts leave those items out. Collapsed to one line; click for names.
function UnseenRetainers({ rows }) {
  const unseen = rows.filter((r) => !r.items_seen);
  if (unseen.length === 0) return null;
  const n = unseen.length;
  return (
    <details className="warning unseen-retainers">
      <summary>
        {n} retainer{n === 1 ? "'s" : "s'"} items {n === 1 ? "hasn't" : "haven't"} been seen yet, so Where Is It?, the Shopping
        List and salvage counts leave them out. Open {n === 1 ? 'it' : 'each'} at a summoning bell on a PC running the plugin.
      </summary>
      <ul>
        {unseen.map((r) => (
          <li key={r.retainer_id}>{r.retainer_name} ({r.owner_name || 'unknown character'}{r.world ? ` @ ${r.world}` : ''})</li>
        ))}
      </ul>
      <div className="unseen-retainers-note">The plugin's Check what I can see (/xivfleet check) shows what each PC can see.</div>
    </details>
  );
}
