// Summary page: the fleet overview, warnings, and links to the other tabs.

// Fleet-wide overview: FC houses nobody has entered for a while (the game
// demolishes them at 45 days), low repair/ceruleum warnings (their
// thresholds are in Settings → General), plus linked counts for the other three
// "needs attention" categories already built elsewhere in the app.
// No LLM involved - everything here is real Postgres data, same as
// every other view.
// The Parts page's rows grouped per sub: built subs whose rank now calls for different parts, and new subs to build in
// an open slot (rank 0, isNew), as the plugin's Summary.
function subsReadyForParts(partRows) {
  const subs = new Map();
  for (const r of partRows) {
    const key = `${r.cid}|${r.sub_name}`;
    if (!subs.has(key)) subs.set(key, { cid: r.cid, sub_name: r.sub_name, rank: r.rank, isNew: !(Number(r.rank) > 0), character_name: r.character_name, world: r.world, sort_index: r.sort_index, parts: [] });
    subs.get(key).parts.push({ slot: r.slot, part: `${r.needed_modified ? 'Modified ' : ''}${r.needed_class}`, spare: r.spare_location || null });
  }
  return [...subs.values()].sort((a, b) => (a.sort_index ?? 1e9) - (b.sort_index ?? 1e9) || String(a.sub_name).localeCompare(String(b.sub_name)));
}

const HOUSE_WARNING_COLUMN_DEFS = [
  { key: 'fc', label: 'Free Company', locked: true, cell: (h) => <>{h.fc_name ? <span className="fc-name">{h.fc_name}</span> : '—'}<WorldAfter world={h.fc_world} /></>, sort: (h) => h.fc_name },
  { key: 'account', label: 'Account', cell: (h) => h.account_label || '—', sort: (h) => h.account_label },
  { key: 'house', label: 'House', cell: (h) => <span className="address">{formatHouse(h)}</span>, sort: (h) => formatHouse(h) },
  { key: 'last_entered', label: 'Last entered', td: (h) => <td><HouseAge row={h} /></td>, sort: (h) => h.house_days },
  {
    key: 'demolition', label: 'Can be demolished in',
    td: (h) => (
      <td className={`house-age ${h.house_level}`}>
        {h.demolition_in_days === null ? 'Unknown, check in game'
          : h.demolition_in_days === 0 ? 'Any time now'
            : `about ${h.demolition_in_days} day${h.demolition_in_days === 1 ? '' : 's'}`}
      </td>
    ),
    sort: (h) => h.demolition_in_days,
  },
];
// "7 subs are ready for new parts, 1 new sub to build" (as the plugin's PartsPlanner.ReadyText).
function readyCountText(subs) {
  const built = subs.filter((s) => !s.isNew).length;
  const fresh = subs.length - built;
  return [built > 0 ? `${built} sub${built === 1 ? ' is' : 's are'} ready for new parts` : null, fresh > 0 ? `${fresh} new sub${fresh === 1 ? '' : 's'} to build` : null]
    .filter(Boolean).join(', ');
}

const HOUSE_WARNING_DUPLICATE_EXTRAS = ['x_account'];

const READY_SUB_COLUMN_DEFS = [
  { key: 'character', label: 'Character', locked: true, cell: (r) => <CharacterName name={r.character_name} world={r.world} />, sort: (r) => r.character_name },
  { key: 'sub', label: 'Sub', cell: (r) => r.sub_name, sort: (r) => r.sub_name },
  { key: 'rank', label: 'Rank', cell: (r) => (r.isNew ? <span className="dim" title="A sub not built yet: its first build">new</span> : r.rank), sort: (r) => Number(r.rank) },
  // One part to a line, the class then the slot ("Shark Hull (to craft)"); a long one wraps.
  { key: 'parts', label: 'New parts', cell: (r) => r.parts.map((p, i) => (
    <div key={i} className="summary-part">{`${p.part} ${p.slot}`} <span className={p.spare ? 'dim' : 'tone-warn'}>({p.spare ? `spare in ${p.spare}` : 'to craft'})</span></div>
  )), sortable: false },
];

const LOW_SUPPLY_COLUMN_DEFS = [
  { key: 'character', label: 'Character', locked: true, cell: (w) => <CharacterName name={w.character_name} world={w.world} />, sort: (w) => w.character_name },
  { key: 'account', label: 'Account', cell: (w) => w.account_label, sort: (w) => w.account_label },
  { key: 'repair_kits', label: 'Repair kits', cellStyle: (w) => ({ color: w.low_repair ? 'var(--danger)' : undefined }), cell: (w) => w.repair_kits, sort: (w) => w.repair_kits },
  { key: 'ceruleum', label: 'Ceruleum', cellStyle: (w) => ({ color: w.low_ceruleum ? 'var(--danger)' : undefined }), cell: (w) => w.ceruleum, sort: (w) => w.ceruleum },
];
const SUMMARY_CHARACTER_DUPLICATE_EXTRAS = ['x_world', 'x_account', 'x_ceruleum', 'x_repair_kits'];

const RETAINER_IDLE_COLUMN_DEFS = [
  { key: 'character', label: 'Character', locked: true, cell: (r) => <CharacterName name={r.owner_name} world={r.world} />, sort: (r) => r.owner_name },
  { key: 'account', label: 'Account', cell: (r) => r.account_label || '—', sort: (r) => r.account_label },
  { key: 'retainer', label: 'Retainer', cell: (r) => r.retainer_name, sort: (r) => r.retainer_name },
  { key: 'class', label: 'Class', cell: (r) => r.job_abbreviation || '—', sort: (r) => r.job_abbreviation },
];

const summaryGil = (n) => Math.round(Number(n) || 0).toLocaleString();

function SummaryTile({ label, value, note, className = '', children }) {
  return (
    <div className={`account-group ${className}`} style={{ flex: 1, minWidth: '200px', padding: '16px' }}>
      <div style={{ color: 'var(--dim)', fontSize: '13px' }}>{label}</div>
      <div style={{ fontSize: '22px', fontWeight: 600 }}>{value}</div>
      {note && <div style={{ color: 'var(--dim)', fontSize: '13px' }}>{note}</div>}
      {children}
    </div>
  );
}

// The subs right now, as the plugin's Summary Subs box: how many are back (green), how many are out with the next one
// back counting down (the Subs page's one clock and format), and how many are in port (not sent out). Back and out
// follow the clock, so a sub coming back moves across without a refresh.
function SubsNowTile({ refreshKey }) {
  const [subs, setSubs] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    let live = true;
    window.api.getSubmarines().then((r) => {
      if (!live) return;
      if (r.success) { setSubs(r.rows.map((x) => Number(x.return_time) || 0)); setError(null); } else setError(r.error);
    }).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [refreshKey]);
  const now = React.useSyncExternalStore(subs && subs.length ? subscribeSubsClock : noSubscription, () => Math.max(Math.floor(Date.now() / 1000), subsClock.now));
  if (!subs) {
    return <SummaryTile className="subs-now-tile" label="Subs" value="—" note={error ? "Couldn't read the subs." : undefined} />;
  }
  const back = subs.filter((t) => t > 0 && t <= now).length;
  const out = subs.filter((t) => t > now);
  const inPort = subs.filter((t) => t <= 0).length;
  return (
    <SummaryTile className="subs-now-tile" label="Subs" value={<span className={back > 0 ? 'tone-good' : undefined}>{back > 0 ? `${back.toLocaleString()} back` : 'None back'}</span>}>
      <div className="subs-now-out" style={{ fontSize: '13px' }}>{out.length === 0 ? 'None out' : `${out.length.toLocaleString()} out, the next back in ${formatCountdown(Math.min(...out) - now)}`}</div>
      {inPort > 0 && <div className="subs-now-port tone-warn" style={{ fontSize: '13px' }}>{inPort.toLocaleString()} in port (not sent out)</div>}
    </SummaryTile>
  );
}

// Retainers right now (retainer-summary.js), venture income (Income page) and listings unsold for a while
// (Gil & Market page). Shown when the player runs retainers (Settings → What do you run?).
function RetainerSummarySection({ refreshKey, onNavigate }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [ventures, setVentures] = useState(null);
  const [market, setMarket] = useState(null);
  const idleSort = useColumnSort();
  const idleCols = useTableColumns({
    tableKey: 'summaryIdleRetainers', ownDefs: RETAINER_IDLE_COLUMN_DEFS, subject: 'character', excludeExtras: SUMMARY_CHARACTER_DUPLICATE_EXTRAS,
    rows: data ? data.idle : null, idOf: (r) => r.owner_cid, refreshKey,
  });

  useEffect(() => {
    window.api.getRetainerSummary().then((r) => { if (r.success) { setData(r); setError(null); } else setError(r.error); });
    // false: the database needs an update for it; { error }: it couldn't be loaded (said as it is).
    // A failed refresh keeps a figure already shown.
    const keepShown = (prev, r) => (prev && !prev.error ? prev : { error: r.error });
    window.api.getLoot().then((r) => setVentures((prev) => (r.success ? (r.missing ? false : r) : keepShown(prev, r))));
    window.api.getMarket().then((r) => setMarket((prev) => (r.success ? r : keepShown(prev, r))));
  }, [refreshKey]);

  const m = market && !market.error ? market.market : null;
  const failed = (answer) => (answer && answer.error ? `couldn't be loaded: ${answer.error}` : '');
  const v = ventures && !ventures.error ? ventures : null;
  const needs008 = 'needs a database update (see the banner at the top)';
  return (
    <div className="summary-retainers">
      <h2 style={{ padding: '8px 24px', display: 'flex', alignItems: 'center', gap: '12px' }}>
        Retainers
        <button onClick={() => onNavigate('retainers')} style={{ fontSize: '13px', fontWeight: 400 }}>View Retainers</button>
      </h2>
      {error && <div className="error">Failed to load: {error}</div>}
      <div style={{ display: 'flex', gap: '16px', padding: '0 24px 16px', flexWrap: 'wrap' }}>
        <SummaryTile className="retainers-idle-tile" label="Without a Venture" value={data ? data.idle.length : '—'}
          note={data ? `of ${data.total} retainer${data.total === 1 ? '' : 's'} with a class` : ''} />
        <SummaryTile className="retainers-ventures-tile" label="Ventures" value={data ? `${data.ready} ready to collect` : '—'}
          note={data ? `${data.away} out, ${data.soon} back within an hour` : ''} />
        <SummaryTile className="retainers-income-tile" label="Venture Income"
          value={v ? <><span className="gil">{summaryGil(v.ventureTotals.perDay)} gil</span> a day</> : '—'}
          note={v ? <>last {v.windowDays} days, at what a vendor pays{v.market && v.market.ventures
            ? <> · market: {['world', 'dc', 'region'].map((sc, i) => <React.Fragment key={sc}>{i > 0 ? ', ' : ''}<span className="gil">{summaryGil(v.market.ventures[sc].perDay)}</span> ({{ world: 'World', dc: 'DC', region: 'Region' }[sc]})</React.Fragment>)}</> : ''}<LivePricesNote market={v.market} /></>
            : ventures === false ? needs008 : failed(ventures)}>
          <button onClick={() => onNavigate('income')} style={{ marginTop: '8px' }}>View Income</button>
        </SummaryTile>
        <SummaryTile className="retainers-listings-tile" label="Listings Unsold for a While" value={m ? m.totals.stale.toLocaleString() : '—'}
          note={m ? <>up for {market.minDays}+ days, <span className="gil">{summaryGil(m.totals.staleValue)} gil</span>{m.live && m.live.undercut ? ` · ${m.live.undercut.length} undercut` : ''}</> : market && market.error ? failed(market) : market ? needs008 : ''}>
          <button onClick={() => onNavigate('market')} style={{ marginTop: '8px' }}>View Gil & Market</button>
        </SummaryTile>
      </div>
      {data && data.idle.length === 0 && <div className="status retainers-all-busy">Every retainer with a class is on a venture.</div>}
      {data && data.idle.length > 0 && (
        <React.Fragment>
          <div className="controls"><ColumnPicker cols={idleCols} /></div>
          <ColumnTable cols={idleCols} sort={idleSort} rows={idleCols.rows} rowKey={(r) => `${r.owner_cid}|${r.retainer_name}`} className="idle-retainers" />
        </React.Fragment>
      )}
    </div>
  );
}

// uses: what the player runs (play-style.js): sections for subs or for retainers only when they are run.
function SummaryView({ onNavigate, onOpenTrend, refreshKey, onOpenSettings, uses = { subs: true, retainers: true } }) {
  const [warnings, setWarnings] = useState(null);
  const [notSynced, setNotSynced] = useState([]);
  const [sharedSync, setSharedSync] = useState([]);
  const [thresholds, setThresholds] = useState({ repairKitThreshold: 0, ceruleumThreshold: 0, houseWarnDays: 7 });
  const [houseWarnings, setHouseWarnings] = useState(null);
  const [salvageTotal, setSalvageTotal] = useState(null);
  const [partsNeeded, setPartsNeeded] = useState(null);
  const [readySubs, setReadySubs] = useState(null);
  const [routeOptCount, setRouteOptCount] = useState(null);
  // Each of the two loads' last error (null once it loads), so one that works doesn't hide the other's.
  const [errors, setErrors] = useState({});
  const error = errors.fleet || errors.houses;
  const houseSort = useColumnSort();
  const houseCols = useTableColumns({
    tableKey: 'summaryHouses', ownDefs: HOUSE_WARNING_COLUMN_DEFS, subject: 'fc', excludeExtras: HOUSE_WARNING_DUPLICATE_EXTRAS,
    rows: houseWarnings, idOf: (h) => h.fc_id, refreshKey,
  });
  const readySort = useColumnSort();
  const readyCols = useTableColumns({
    tableKey: 'summaryReadySubs', ownDefs: READY_SUB_COLUMN_DEFS, subject: 'character', excludeExtras: SUMMARY_CHARACTER_DUPLICATE_EXTRAS,
    rows: readySubs, idOf: (r) => r.cid, refreshKey,
  });
  const lowSort = useColumnSort();
  const lowCols = useTableColumns({
    tableKey: 'summaryLowSupplies', ownDefs: LOW_SUPPLY_COLUMN_DEFS, subject: 'character', excludeExtras: SUMMARY_CHARACTER_DUPLICATE_EXTRAS,
    rows: warnings, idOf: (w) => w.cid, refreshKey,
  });

  function loadWarnings() {
    window.api.getFleetWarnings().then((result) => {
      if (result.success) {
        setWarnings(result.rows);
        setNotSynced(result.notSynced || []);
        setSharedSync(result.sharedSync || []);
        setThresholds((t) => ({ ...t, repairKitThreshold: result.repairKitThreshold, ceruleumThreshold: result.ceruleumThreshold }));
      }
      setErrors((e) => ({ ...e, fleet: result.success ? null : result.error }));
    });
    window.api.getHouseWarnings().then((result) => {
      if (result.success) {
        setHouseWarnings(result.rows);
        setThresholds((t) => ({ ...t, houseWarnDays: result.warnDays }));
      }
      setErrors((e) => ({ ...e, houses: result.success ? null : result.error }));
    });
  }

  useEffect(() => {
    loadWarnings();

    window.api.getSalvage().then((result) => {
      if (result.success) {
        setSalvageTotal(result.rows.reduce((sum, r) => sum + Number(r.calculated_gil), 0));
      }
    });

    window.api.getPartsNeeded().then((result) => {
      if (result.success) {
        setPartsNeeded(result.rows);
        setReadySubs(subsReadyForParts(result.rows));
      }
    });

    window.api.getSubmarines().then((result) => {
      if (result.success) {
        setRouteOptCount(computeSuboptimalSubs(result.rows).length);
      }
    });
  }, [refreshKey]);

  if (error && warnings === null && houseWarnings === null) return <div className="error">Failed to load: {error}</div>;
  // Characters no longer synced keep their old subs; they are left out here as in the alerts.
  const notSyncedCids = new Set(notSynced.map((c) => String(c.cid)));
  const readyShown = readyCols.rows === null ? null : readyCols.rows.filter((s) => !notSyncedCids.has(String(s.cid)));
  // Counted from the same characters as the list beside it.
  const partsNeededCount = partsNeeded === null ? null
    : partsNeeded.filter((r) => !r.spare_location && !notSyncedCids.has(String(r.cid))).length;

  return (
    <div>
      {error && <div className="error">Could not update: {error}. Showing what was loaded before.</div>}
      <SharedSyncWarning characters={sharedSync} />
      <div className="controls summary-thresholds">
        <span>
          Warnings: {uses.subs && (
            <React.Fragment>
              {thresholds.repairKitThreshold ? `repair kits below ${thresholds.repairKitThreshold}` : 'low repair kits: off'},
              {' '}{thresholds.ceruleumThreshold ? `ceruleum below ${thresholds.ceruleumThreshold}` : 'low ceruleum: off'},{' '}
            </React.Fragment>
          )}FC house not entered for {thresholds.houseWarnDays} days.
        </span>
        <button onClick={onOpenSettings}>Change in Settings</button>
      </div>

      <h2 style={{ padding: '8px 24px', display: 'flex', alignItems: 'center', gap: '12px' }}>
        FC Houses Not Entered Recently
        <button onClick={() => onNavigate('fcDirectory')} style={{ fontSize: '13px', fontWeight: 400 }}>View Free Companies</button>
      </h2>
      {houseWarnings === null && <div className="status">Loading...</div>}
      {houseWarnings !== null && houseWarnings.length === 0 && (
        <div className="status house-warnings-none">Every FC house was entered in the last {thresholds.houseWarnDays} days.</div>
      )}
      {houseWarnings !== null && houseWarnings.length > 0 && (
        <React.Fragment>
          <div className="controls"><ColumnPicker cols={houseCols} /></div>
          <ColumnTable cols={houseCols} sort={houseSort} rows={houseCols.rows} rowKey={(h) => h.fc_id} className="house-warnings" />
        </React.Fragment>
      )}

      {uses.subs && (<React.Fragment>
      <div style={{ display: 'flex', gap: '16px', padding: '8px 24px 16px', flexWrap: 'wrap' }}>
        <SubsNowTile refreshKey={refreshKey} />
        <div className="account-group" style={{ flex: 1, minWidth: '200px', padding: '16px' }}>
          <div style={{ color: 'var(--dim)', fontSize: '13px' }}>Fleet-Wide Salvage Total</div>
          <div className="gil" style={{ fontSize: '22px', fontWeight: 600 }}>
            {salvageTotal === null ? '—' : `${salvageTotal.toLocaleString()} gil`}
          </div>
        </div>
        <div className="account-group" style={{ flex: 1, minWidth: '200px', padding: '16px' }}>
          <div style={{ color: 'var(--dim)', fontSize: '13px' }}>Parts That Need Crafting</div>
          <div style={{ fontSize: '22px', fontWeight: 600 }}>{partsNeededCount === null ? '—' : partsNeededCount}</div>
          <button onClick={() => onNavigate('parts')} style={{ marginTop: '8px' }}>View Parts</button>
        </div>
        <div className="account-group" style={{ flex: 1, minWidth: '200px', padding: '16px' }}>
          <div style={{ color: 'var(--dim)', fontSize: '13px' }}>Route Optimizations Possible</div>
          <div style={{ fontSize: '22px', fontWeight: 600 }}>{routeOptCount === null ? '—' : routeOptCount}</div>
          <button onClick={() => onNavigate('routeOpt')} style={{ marginTop: '8px' }}>View Route Optimization</button>
        </div>
      </div>

      <h2 style={{ padding: '8px 24px', display: 'flex', alignItems: 'center', gap: '12px' }}>
        Subs Ready for New Parts
        <button onClick={() => onNavigate('parts')} style={{ fontSize: '13px', fontWeight: 400 }}>View Parts</button>
      </h2>
      {readySubs === null && <div className="status">Loading...</div>}
      {readyShown !== null && readyShown.length === 0 && <div className="status">No sub has reached the rank of its next build, and no new sub to build.</div>}
      {readyShown !== null && readyShown.length > 0 && (
        <React.Fragment>
          <div className="status ready-subs-count">{readyCountText(readyShown)}</div>
          <div className="controls"><ColumnPicker cols={readyCols} /></div>
          <ColumnTable cols={readyCols} sort={readySort} rows={readyShown} rowKey={(sub) => `${sub.cid}|${sub.sub_name}`} className="ready-subs" />
        </React.Fragment>
      )}
      </React.Fragment>)}

      {uses.retainers && <RetainerSummarySection refreshKey={refreshKey} onNavigate={onNavigate} />}

      <SummaryTrendTiles refreshKey={refreshKey} onOpenTrend={onOpenTrend} uses={uses} />

      {uses.subs && (<React.Fragment>
      <h2 style={{ padding: '8px 24px' }}>Low Repair kits / Ceruleum</h2>
      {warnings === null && <div className="status">Loading...</div>}
      {warnings !== null && warnings.length === 0 && (
        <div className="status">No characters below the current thresholds.</div>
      )}
      {warnings !== null && warnings.length > 0 && (
        <React.Fragment>
          <div className="controls"><ColumnPicker cols={lowCols} /></div>
          <ColumnTable cols={lowCols} sort={lowSort} rows={lowCols.rows} rowKey={(w) => w.cid} className="low-supplies" />
        </React.Fragment>
      )}
      </React.Fragment>)}
      {notSynced.length > 0 && (
        <div className="warning not-synced-note">
          Not counted: {notSynced.length} character{notSynced.length === 1 ? ' is' : 's are'} no longer synced while the rest of
          their account is ({notSynced.map((c) => `${c.name} for ${formatSpan(c.behind_ms)}`).join(', ')}). Untick them in the
          plugin and remove them on the Roster, or tick them again.
        </div>
      )}
    </div>
  );
}
