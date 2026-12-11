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
  { key: 'rank', label: 'Rank', cell: (r) => (r.isNew ? <span className="dim" title="A sub not built yet: its first build">new</span> : r.rank), sort: (r) => Number(r.rank), cellStyle: () => ({ textAlign: 'right' }) },
  // One part to a line, the class then the slot ("Shark Hull (to craft)"); a long one wraps.
  { key: 'parts', label: 'New parts', cell: (r) => r.parts.map((p, i) => (
    <div key={i} className="summary-part">{`${p.part} ${p.slot}`} <span className={p.spare ? 'dim' : 'tone-warn'}>({p.spare ? `spare in ${p.spare}` : 'to craft'})</span></div>
  )), sortable: false },
];

const LOW_SUPPLY_COLUMN_DEFS = [
  { key: 'character', label: 'Character', locked: true, cell: (w) => <CharacterName name={w.character_name} world={w.world} />, sort: (w) => w.character_name },
  { key: 'account', label: 'Account', cell: (w) => w.account_label || '—', sort: (w) => w.account_label },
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
const plural = (n, one, many) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

// One of the Summary's three boxes (Subs, Retainers, Supplies), as the plugin's: the title, the main figure large, the
// rest beneath it, and buttons to the pages it comes from.
function SummaryBox({ className = '', title, figure, tone, links = [], onNavigate, children }) {
  return (
    <div className={`account-group summary-box ${className}`} style={{ flex: 1, minWidth: '220px', padding: '16px' }}>
      <div style={{ color: 'var(--dim)', fontSize: '13px' }}>{title}</div>
      <div className={`summary-box-figure ${tone || ''}`} style={{ fontSize: '22px', fontWeight: 600 }}>{figure}</div>
      <div className="summary-box-lines" style={{ fontSize: '13px' }}>{children}</div>
      {links.length > 0 && (
        <div className="summary-box-links" style={{ marginTop: '8px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {links.map(([label, view]) => <button key={view} onClick={() => onNavigate(view)}>{label}</button>)}
        </div>
      )}
    </div>
  );
}

// The warning settings in one line, with the way to change them (Settings → General), as the plugin's.
function WarningsLine({ thresholds, uses, onOpenSettings }) {
  return (
    <div className="summary-thresholds dim" style={{ marginTop: '6px' }}>
      Warnings: {uses.subs && (
        <React.Fragment>
          {thresholds.repairKitThreshold ? `repair kits below ${thresholds.repairKitThreshold}` : 'low repair kits: off'},
          {' '}{thresholds.ceruleumThreshold ? `ceruleum below ${thresholds.ceruleumThreshold}` : 'low ceruleum: off'},{' '}
        </React.Fragment>
      )}FC house not entered for {thresholds.houseWarnDays} days.{' '}
      <button onClick={onOpenSettings} style={{ marginLeft: '4px' }}>Change in Settings</button>
    </div>
  );
}

// The subs right now (back, out with the next one counting down, in port), how many aren't on their best route and
// the gil a day switching them would add, the parts to craft and the salvage held. Back and out follow the clock.
function SubsBox({ subs, now, error, partsToCraft, salvageHeld, salvageBack, onNavigate }) {
  const links = [['View Subs', 'subs'], ['View Route Optimization', 'routeOpt'], ['View Parts', 'parts']];
  if (!subs) {
    return (
      <SummaryBox className="subs-now-tile" title="Subs" figure="—" links={links} onNavigate={onNavigate}>
        {error && <div className="tone-warn">Couldn&apos;t read the subs.</div>}
      </SummaryBox>
    );
  }
  const times = subs.map((x) => Number(x.return_time) || 0);
  const back = times.filter((t) => t > 0 && t <= now).length;
  const out = times.filter((t) => t > now);
  const inPort = times.filter((t) => t <= 0).length;
  const switchable = computeSuboptimalSubs(subs);
  const more = switchable.reduce((sum, s) => sum + (s.gain > 0 ? s.gain : 0), 0);
  return (
    <SummaryBox className="subs-now-tile" title="Subs" figure={back > 0 ? `${back.toLocaleString()} back` : 'None back'} tone={back > 0 ? 'tone-good' : ''}
      links={links} onNavigate={onNavigate}>
      <div className="subs-now-out">{out.length === 0 ? 'None out' : `${out.length.toLocaleString()} out, the next back in ${formatCountdown(Math.min(...out) - now)}`}</div>
      {inPort > 0 && <div className="subs-now-port tone-warn">{inPort.toLocaleString()} in port (not sent out)</div>}
      {switchable.length === 0
        ? <div className="subs-now-routes dim">{routesNothingText(subs)}</div>
        : <div className="subs-now-routes"><span className="tone-warn">{plural(switchable.length, 'route', 'routes')} to switch</span>
          {more > 0 && <>, about <span className="gil">{summaryGil(more)}</span> more a day</>}</div>}
      {partsToCraft !== null && (partsToCraft > 0
        ? <div className="subs-now-parts tone-warn">{plural(partsToCraft, 'part', 'parts')} to craft</div>
        : <div className="subs-now-parts dim">No parts to craft</div>)}
      {salvageHeld !== null && <div className="subs-now-salvage">Salvage Held: <span className="gil">{summaryGil(salvageHeld)} gil</span></div>}
      {salvageHeld !== null && <BroughtBackLine back={salvageBack} />}
    </SummaryBox>
  );
}

// The retainers right now (retainer-summary.js), venture income (Income page) and listings unsold for a while (Gil &
// Market page), in one box as the plugin's.
function RetainersBox({ data, ventures, market, onNavigate }) {
  const m = market && !market.error ? market.market : null;
  const failed = (answer) => (answer && answer.error ? `couldn't be loaded: ${answer.error}` : '');
  const v = ventures && !ventures.error ? ventures : null;
  const needs008 = 'needs a database update (see the banner at the top)';
  const links = [['View Retainers', 'retainers'], ['View Income', 'income'], ['View Gil & Market', 'market']];
  if (!data) return <SummaryBox className="retainers-box" title="Retainers" figure="—" links={links} onNavigate={onNavigate} />;
  const undercut = m && m.live && m.live.undercut ? m.live.undercut.length : 0;
  const unsoldTone = m && (m.totals.stale > 0 || undercut > 0) ? 'tone-warn' : '';
  return (
    <SummaryBox className="retainers-box" title="Retainers" figure={data.ready > 0 ? plural(data.ready, 'venture done', 'ventures done') : 'No ventures done'}
      tone={data.ready > 0 ? 'tone-good' : ''} links={links} onNavigate={onNavigate}>
      <div className="retainers-total">{plural(data.total, 'retainer', 'retainers')} with a class</div>
      <div className="retainers-away">{data.away.toLocaleString()} out, {data.soon.toLocaleString()} back within an hour</div>
      {data.idle.length > 0 && <div className="retainers-idle tone-warn">{data.idle.length.toLocaleString()} without a venture</div>}
      <div className="retainers-income">
        {v && v.ventureTotals && v.ventureTotals.rewards === 0 ? <span className="dim">No venture rewards recorded yet (AutoRetainer: "Record statistics")</span>
          : v && v.ventureTotals ? (
          <>
            <span title={`The last ${v.windowDays} days of venture rewards, at what a vendor pays (Income page).`}>
              Ventures: <span className="gil">{summaryGil(v.ventureTotals.perDay)}</span> a day
            </span>
            {v.market && v.market.ventures && (
              <div className="dim">Market: {['world', 'dc', 'region'].map((sc, i) => <React.Fragment key={sc}>{i > 0 ? ', ' : ''}<span className="gil">{summaryGil(v.market.ventures[sc].perDay)}</span> ({MARKET_SCOPE_LABELS[sc]})</React.Fragment>)}</div>
            )}
            <LivePricesNote market={v.market} />
          </>
        ) : <span className="dim">{ventures === false ? `Venture income ${needs008}` : ventures && ventures.error ? `Venture income ${failed(ventures)}` : ''}</span>}
      </div>
      <div className="retainers-listings">
        {m ? <span className={unsoldTone}>{m.totals.stale.toLocaleString()} unsold for {market.minDays}+ days (<span className="gil">{summaryGil(m.totals.staleValue)}</span>)</span>
          : <span className="dim">{market && market.error ? `Listings ${failed(market)}` : market ? `Listings ${needs008}` : ''}</span>}
        {undercut > 0 && <span className="tone-warn"> · {undercut} undercut</span>}
      </div>
    </SummaryBox>
  );
}

// Characters low on each supply and the soonest one runs out (fleet_summary_view), and the warning settings.
// The low counts are the Low Repair Kits / Ceruleum table's characters (as fleet_summary_view counts them).
function SuppliesBox({ warnings, soonest, thresholds, uses, onOpenSettings, onNavigate }) {
  const links = [['View Supplies', 'supplies']];
  if (!warnings) {
    return (
      <SummaryBox className="supplies-box" title="Supplies" figure="—" links={links} onNavigate={onNavigate}>
        <WarningsLine thresholds={thresholds} uses={uses} onOpenSettings={onOpenSettings} />
      </SummaryBox>
    );
  }
  const attention = { lowCeruleum: warnings.filter((w) => w.low_ceruleum).length, lowRepairKits: warnings.filter((w) => w.low_repair).length };
  const low = attention.lowCeruleum + attention.lowRepairKits;
  return (
    <SummaryBox className="supplies-box" title="Supplies" figure={low === 0 ? 'Nobody low' : `${low.toLocaleString()} low`} tone={low === 0 ? 'tone-good' : 'tone-warn'}
      links={links} onNavigate={onNavigate}>
      {attention.lowCeruleum > 0 && <div className="tone-warn">{plural(attention.lowCeruleum, 'character', 'characters')} low on ceruleum</div>}
      {attention.lowRepairKits > 0 && <div className="tone-warn">{plural(attention.lowRepairKits, 'character', 'characters')} low on repair kits</div>}
      {soonest !== null && soonest !== undefined && <div className={`supplies-soonest ${supplyDaysClass(soonest)}`}>The first runs out in {supplyDaysText(soonest).toLowerCase()}</div>}
      <WarningsLine thresholds={thresholds} uses={uses} onOpenSettings={onOpenSettings} />
    </SummaryBox>
  );
}

// uses: what the player runs (play-style.js): sections for subs or for retainers only when they are run.
// In the plugin's order: Needs Attention, the boxes (Subs, Retainers, Supplies), Subs Ready for New Parts, then the
// tables of FC houses, low supplies and idle retainers (each only when something is in it), then the trends.
// The Summary reads on several timings, so its line says when without "(every ...)" and these on hover, as the plugin's.
const SUMMARY_SCHEDULE = 'Subs and what needs attention every 30 seconds; characters, Free Companies and retainers every minute; the rest every 5 minutes.';

function SummaryView({ onNavigate, onOpenTrend, refreshKey, fastKey, onOpenSettings, uses = { subs: true, retainers: true } }) {
  const [warnings, setWarnings] = useState(null);
  const loadedAt = useLoadedAt(warnings);
  const [notSynced, setNotSynced] = useState([]);
  const [sharedSync, setSharedSync] = useState([]);
  const [thresholds, setThresholds] = useState({ repairKitThreshold: 0, ceruleumThreshold: 0, houseWarnDays: 7 });
  const [houseWarnings, setHouseWarnings] = useState(null);
  const [salvageTotal, setSalvageTotal] = useState(null);
  const [salvageBack, setSalvageBack] = useState(null);
  const [partsNeeded, setPartsNeeded] = useState(null);
  const [readySubs, setReadySubs] = useState(null);
  const [subs, setSubs] = useState(null);
  const [subsError, setSubsError] = useState(null);
  const [attention, setAttention] = useState(null);
  const [retainers, setRetainers] = useState(null);
  const [ventures, setVentures] = useState(null);
  const [market, setMarket] = useState(null);
  // Each load's last error (null once it loads), so one that works doesn't hide another's.
  const [errors, setErrors] = useState({});
  const error = errors.fleet || errors.houses || errors.attention || errors.retainers;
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
  const idleSort = useColumnSort();
  const idleCols = useTableColumns({
    tableKey: 'summaryIdleRetainers', ownDefs: RETAINER_IDLE_COLUMN_DEFS, subject: 'character', excludeExtras: SUMMARY_CHARACTER_DUPLICATE_EXTRAS,
    rows: retainers ? retainers.idle : null, idOf: (r) => r.owner_cid, refreshKey,
  });

  useEffect(() => {
    let live = true;
    const setError = (key, result) => live && setErrors((e) => ({ ...e, [key]: result.success ? null : result.error }));
    window.api.getFleetWarnings().then((result) => {
      if (!live) return;
      if (result.success) {
        setWarnings(result.rows);
        setNotSynced(result.notSynced || []);
        setSharedSync(result.sharedSync || []);
        setThresholds((t) => ({ ...t, repairKitThreshold: result.repairKitThreshold, ceruleumThreshold: result.ceruleumThreshold }));
      }
      setError('fleet', result);
    });
    window.api.getHouseWarnings().then((result) => {
      if (!live) return;
      if (result.success) {
        setHouseWarnings(result.rows);
        setThresholds((t) => ({ ...t, houseWarnDays: result.warnDays }));
      }
      setError('houses', result);
    });
    window.api.getSalvage().then((result) => {
      if (!live || !result.success) return;
      setSalvageTotal(result.rows.reduce((sum, r) => sum + Number(r.calculated_gil), 0));
      setSalvageBack(result.broughtBack || null);
    });
    window.api.getPartsNeeded().then((result) => {
      if (!live) return;
      if (result.success) {
        setPartsNeeded(result.rows);
        setReadySubs(subsReadyForParts(result.rows));
      }
      setError('parts', result);
    });
    if (uses.retainers) {
      window.api.getRetainerSummary().then((result) => {
        if (!live) return;
        if (result.success) setRetainers(result);
        setError('retainers', result);
      });
      // false: the database needs an update for it; { error }: it couldn't be loaded (said as it is).
      // A failed refresh keeps a figure already shown.
      const keepShown = (prev, r) => (prev && !prev.error ? prev : { error: r.error });
      // Vendor prices at once, then the market's when Universalis answers (as the plugin's).
      let marketShown = false;
      const showLoot = (r) => live && setVentures((prev) => (r.success ? (r.missing ? false : r) : keepShown(prev, r)));
      window.api.getLoot({ vendorOnly: true }).then((r) => {
        if (!marketShown) showLoot(r);
        if (r.success && r.liveOn) window.api.getLoot().then((m) => { marketShown = true; showLoot(m); });
      });
      window.api.getMarket().then((r) => live && setMarket((prev) => (r.success ? r : keepShown(prev, r))));
    }
    return () => { live = false; };
  }, [refreshKey, uses.retainers]);

  // Subs and what needs attention every 30 seconds, as the plugin's (the rest above every 5 minutes).
  useEffect(() => {
    let live = true;
    const setError = (key, result) => live && setErrors((e) => ({ ...e, [key]: result.success ? null : result.error }));
    window.api.getNeedsAttention().then((result) => {
      if (!live) return;
      if (result.success) setAttention(result);
      setError('attention', result);
    });
    window.api.getSubmarines().then((result) => {
      if (!live) return;
      if (result.success) { setSubs(result.rows); setSubsError(null); } else setSubsError(result.error);
    }).catch((e) => live && setSubsError(e.message));
    return () => { live = false; };
  }, [fastKey === undefined ? refreshKey : fastKey]);

  // One clock for the subs back and out, as the Subs page's.
  const subTimes = subs ? subs.map((x) => Number(x.return_time) || 0) : [];
  const now = React.useSyncExternalStore(subTimes.length ? subscribeSubsClock : noSubscription, () => Math.max(Math.floor(Date.now() / 1000), subsClock.now));

  // Characters no longer synced keep their old subs; they are left out here as in the alerts.
  const notSyncedCids = new Set(notSynced.map((c) => String(c.cid)));
  const readyShown = readyCols.rows === null ? null : readyCols.rows.filter((s) => !notSyncedCids.has(String(s.cid)));
  // Counted from the same characters as the list below.
  const partsToCraft = partsNeeded === null ? null
    : partsNeeded.filter((r) => !r.spare_location && !notSyncedCids.has(String(r.cid))).length;
  const back = subTimes.filter((t) => t > 0 && t <= now).length;
  const loading = attention === null && !errors.attention;

  return (
    <div className="summary">
      {error && <div className="error">Could not update: {error}. Showing what was loaded before.</div>}
      <UpdatedLine at={loadedAt} every={null} title={SUMMARY_SCHEDULE} />
      <SharedSyncWarning characters={sharedSync} />

      <h2 style={{ padding: '8px 24px 0' }}>Needs Attention</h2>
      <div className="needs-attention" style={{ padding: '4px 24px 8px' }}>
        {uses.subs && back > 0 && <div className="tone-good">{back.toLocaleString()} sub{back === 1 ? ' is' : 's are'} back and waiting to be collected (Subs page)</div>}
        {uses.subs && readyShown && readyShown.length > 0 && <div className="tone-good">{readyCountText(readyShown)} (Parts page)</div>}
        {attention && attention.alerts.map((a, i) => (
          <div key={i} className={a.level === 'danger' ? 'tone-danger' : 'tone-warn'}>{a.subject}: {a.detail}</div>
        ))}
        {attention && attention.alerts.length === 0 && back === 0 && !(readyShown && readyShown.length > 0) && (
          <div className="tone-good">Nothing needs you right now.</div>
        )}
        {loading && <div className="dim">Loading...</div>}
        {!uses.subs && <WarningsLine thresholds={thresholds} uses={uses} onOpenSettings={onOpenSettings} />}
      </div>

      <div className="summary-boxes" style={{ display: 'flex', gap: '16px', padding: '8px 24px 16px', flexWrap: 'wrap' }}>
        {uses.subs && <SubsBox subs={subs} now={now} error={subsError} partsToCraft={partsToCraft} salvageHeld={salvageTotal} salvageBack={salvageBack} onNavigate={onNavigate} />}
        {uses.retainers && <RetainersBox data={retainers} ventures={ventures} market={market} onNavigate={onNavigate} />}
        {uses.subs && <SuppliesBox warnings={warnings} soonest={attention ? attention.soonestRunsOutDays : null} thresholds={thresholds} uses={uses} onOpenSettings={onOpenSettings} onNavigate={onNavigate} />}
      </div>

      {uses.subs && (<React.Fragment>
        <h2 style={{ padding: '8px 24px' }}>Subs Ready for New Parts</h2>
        {readySubs === null && !errors.parts && <div className="status">Loading...</div>}
        {readyShown !== null && readyShown.length === 0 && <div className="status">No sub has reached the rank of its next build, and no new sub to build.</div>}
        {readyShown !== null && readyShown.length > 0 && (
          <React.Fragment>
            <div className="controls"><ColumnPicker cols={readyCols} /></div>
            <ColumnTable cols={readyCols} sort={readySort} rows={readyShown} rowKey={(sub) => `${sub.cid}|${sub.sub_name}`} className="ready-subs" />
          </React.Fragment>
        )}
      </React.Fragment>)}

      {houseWarnings !== null && houseWarnings.length > 0 && (
        <React.Fragment>
          <h2 style={{ padding: '8px 24px', display: 'flex', alignItems: 'center', gap: '12px' }}>
            FC Houses Not Entered Recently
            <button onClick={() => onNavigate('fcDirectory')} style={{ fontSize: '13px', fontWeight: 400 }}>View Free Companies</button>
          </h2>
          <div className="controls"><ColumnPicker cols={houseCols} /></div>
          <ColumnTable cols={houseCols} sort={houseSort} rows={houseCols.rows} rowKey={(h) => h.fc_id} className="house-warnings" />
        </React.Fragment>
      )}

      {uses.subs && warnings !== null && warnings.length > 0 && (
        <React.Fragment>
          <h2 style={{ padding: '8px 24px' }}>Low Repair Kits / Ceruleum</h2>
          <div className="controls"><ColumnPicker cols={lowCols} /></div>
          <ColumnTable cols={lowCols} sort={lowSort} rows={lowCols.rows} rowKey={(w) => w.cid} className="low-supplies" />
        </React.Fragment>
      )}

      {uses.retainers && idleCols.rows && idleCols.rows.length > 0 && (
        <React.Fragment>
          <h2 style={{ padding: '8px 24px' }}>Retainers Without a Venture</h2>
          <div className="controls"><ColumnPicker cols={idleCols} /></div>
          <ColumnTable cols={idleCols} sort={idleSort} rows={idleCols.rows} rowKey={(r) => `${r.owner_cid}|${r.retainer_name}`} className="idle-retainers" />
        </React.Fragment>
      )}

      <SummaryTrendTiles refreshKey={refreshKey} onOpenTrend={onOpenTrend} uses={uses} />
    </div>
  );
}
