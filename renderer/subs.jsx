// Subs page: each submarine's status, build, rank and route, with the Fight Club builds toggle (once Craft?).

function formatCountdown(secondsRemaining) {
  // As the plugin's (FleetReader.Countdown): "45:10", "3:05:09" or "2d 4:00:00". Subs and retainers alike.
  const t = Math.max(0, Math.floor(secondsRemaining));
  const d = Math.floor(t / 86400);
  const h = Math.floor((t % 86400) / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = t % 60;
  const two = (n) => String(n).padStart(2, '0');
  if (d >= 1) return `${d}d ${h}:${two(m)}:${two(sec)}`;
  return h > 0 ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`;
}

// One clock for every countdown on the tab: a single timer that ticks once a second while any countdown is
// showing, so all of them change together (and subs back at the same moment always show the same time) instead
// of each running its own timer. It starts when a cell first reads it, so every cell drawn in one go reads the same
// second, even when drawing a long table crosses into the next one; and it stops itself once nothing is listening.
const subsClock = { now: Math.floor(Date.now() / 1000), listeners: new Set(), timer: null };
function startSubsClock() {
  subsClock.now = Math.floor(Date.now() / 1000);
  subsClock.timer = setInterval(() => {
    subsClock.now = Math.floor(Date.now() / 1000);
    if (subsClock.listeners.size === 0) { clearInterval(subsClock.timer); subsClock.timer = null; return; }
    for (const l of subsClock.listeners) l();
  }, 1000);
}
function subsClockNow() {
  if (!subsClock.timer) startSubsClock();
  return subsClock.now;
}
function subscribeSubsClock(listener) {
  subsClock.listeners.add(listener);
  if (!subsClock.timer) startSubsClock();
  return () => { subsClock.listeners.delete(listener); };
}
const noSubscription = () => () => {};

// Status cell for a sub row, as the plugin's: In port, Back (waiting to be collected), or while it is out, a live
// countdown to return_time. Only ticks while it is out - no clock listener for In port or Back rows.
function SubStatusCell({ returnTime }) {
  const returnEpoch = returnTime ? Number(returnTime) : 0;
  const ticking = returnEpoch > 0 && returnEpoch > subsClockNow();
  const nowEpoch = React.useSyncExternalStore(ticking ? subscribeSubsClock : noSubscription, subsClockNow);
  const isDeployed = returnEpoch > 0 && returnEpoch > nowEpoch;

  // Back in green, in port softer (as the plugin's).
  if (!returnEpoch) return <span className="dim">In port</span>;
  if (!isDeployed) return <span className="tone-good" title="Back and waiting to be collected">Back</span>;
  return formatCountdown(returnEpoch - nowEpoch);
}

// Rank displayed as rank.progress (e.g. "68.81" = rank 68, 81% of the
// way to 69), matching AutoRetainer's own in-game display convention.
// Progress omitted if unknown (rank blank/null).
function formatRank(rank, progressPct) {
  if (rank === null || rank === undefined) return '—';
  if (progressPct === null || progressPct === undefined) return String(rank);
  return `${rank}.${String(progressPct).padStart(2, '0')}`;
}

// A thin bar for how far a sub is to its next rank (none at the top rank or when unknown).
function RankBar({ pct, rank }) {
  if (pct === null || pct === undefined) return null;
  return (
    <span className="rank-bar" title={`${pct}% of the way to rank ${Number(rank) + 1}`}>
      <span style={{ width: `${Math.max(0, Math.min(100, Number(pct)))}%` }} />
    </span>
  );
}

// "W-S-U-C" with the dashes softer, so the four parts stand out.
function BuildText({ build }) {
  if (!build) return '—';
  return String(build).split('-').map((part, i) => (
    <React.Fragment key={i}>{i > 0 && <span className="dim">-</span>}{part}</React.Fragment>
  ));
}

function formatGilDay(value) {
  return value === '' || value === null || value === undefined ? '—' : Number(value).toLocaleString();
}

// Gil a day in gold (large amounts as "5.86M"), a softer dash when unknown: as the plugin.
// A Fight Club target the sub's Free Company can't run yet (a sector on it not discovered): "needs R", and the best
// Fight Club route it can run now. Sectors open by chance from the one before (Route Finder → Unlocks).
function FightClubBlocked({ blocked }) {
  if (!blocked) return null;
  const needs = blocked.needs.map((n) => n.letter).join(', ');
  const why = blocked.needs.map((n) => `${n.letter} isn't discovered yet${n.from ? ` (it opens from ${n.from}, by chance)` : ''}`).join('; ');
  const alt = blocked.alt ? ` Best your FC can run now: ${blocked.alt.route}, ${Number(blocked.alt.gilPerDay).toLocaleString()} gil a day.` : '';
  const short = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(Math.round(n)));
  return (
    <React.Fragment>
      <span className="fc-blocked-tag" title={`${why}.${alt}`}>needs {needs}</span>
      {blocked.alt && <span className="fc-blocked-alt" title={alt.trim()}>now: {blocked.alt.route} · {short(Number(blocked.alt.gilPerDay))}/day</span>}
    </React.Fragment>
  );
}

// A gil/day figure; a blank one dimmed, with why on hover when given.
// The Subs page's "On a Fight Club route" hover, as the plugin's.
const SUBS_ON_FIGHT_CLUB = "Subs whose current route is one Fight Club lists, at a rank it lists it for (those with a Current gil/day), whether or not Fight Club builds is ticked. The tick only decides the parts: from rank 85 a ticked sub follows Fight Club's best build.";

function GilDay({ value, why }) {
  return value === '' || value === null || value === undefined ? <span className="dim" title={why}>—</span> : <GilText gil={Number(value)} />;
}

// "in 2d 5h" / "in 7h" / "in 40 min" until a time; "now" once it is past.
function formatTimeUntil(at, now = Date.now()) {
  const minutes = Math.round((at - now) / 60000);
  if (minutes <= 0) return 'now';
  if (minutes < 60) return `in ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `in ${hours}h`;
  const days = Math.floor(hours / 24);
  return hours % 24 ? `in ${days}d ${hours % 24}h` : `in ${days}d`;
}

// How a sub's rank-up date was worked out, for the hover text. None of them looks ahead to better routes.
const RANK_UP_AHEAD = 'Assumes it carries on as now: moving to higher-experience routes as they unlock, or a faster build, would make it sooner.';
const RANK_UP_ROUTE = 'Assumes it stays on its current route: moving to a higher-experience route would make it sooner.';
function rankUpBasis(r) {
  const later = r.buildAhead ? ' Voyages get shorter as it ranks up and once it switches to its next build.' : ' Voyages get shorter as it ranks up.';
  if (r.method === 'voyages') {
    return `Worked out voyage by voyage: ${r.voyage.exp.toLocaleString()} experience a voyage on its route, ` +
      `including its bonus (×${r.bonus.factor.toFixed(2)} from its last ${r.bonus.voyages} voyages), ${r.voyage.hours.toFixed(1)}h each.${later} ${RANK_UP_ROUTE}`;
  }
  if (r.method === 'measured') {
    return `From its experience over the last week: ${Math.round(r.perDay).toLocaleString()} a day. ${RANK_UP_AHEAD}` +
      (r.outAtSea ? ' Experience comes in when a voyage is collected, so this is when it is back.' : '');
  }
  if (r.method === 'calculated') {
    return `Calculated from its route: ${r.voyage.exp.toLocaleString()} experience per ${r.voyage.hours.toFixed(1)}h voyage, ` +
      `without bonus experience.${later} ${RANK_UP_ROUTE} Its own bonus is used once the plugin (0.7.0+) has recorded a few of its voyages.`;
  }
  return '';
}

// "≈ in 2d 5h" (≈ when calculated rather than measured), with the date and how it was worked out on hover.
function RankUpWhen({ rankUp, at, voyages, label }) {
  if (!at) {
    const why = rankUp.method === 'measured' ? 'No experience gained over the last week.' : 'No route or game data to work it out from.';
    return <span className="dim" title={why}>{rankUp.method === 'measured' ? 'No progress' : '—'}</span>;
  }
  const date = new Date(at).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const count = voyages ? ` (${voyages} voyage${voyages === 1 ? '' : 's'})` : '';
  return (
    <span title={`${label} about ${date}${count}. ${rankUpBasis(rankUp)}`}>
      {rankUp.method === 'calculated' ? '≈ ' : ''}{formatTimeUntil(at)}
    </span>
  );
}

// "2 · O-J": the map's number (dimmed, its name on hover) before the route's letters, which every map reuses.
function RouteCell({ sub }) {
  if (!sub.current_route) return <span className="dim">—</span>;
  const map = sub.current_map;
  if (!map) return sub.current_route;
  return (
    <span>
      <span className="subs-dim route-map" title={map.name || `Map ${map.id}`}>{map.id} · </span>{sub.current_route}
    </span>
  );
}

function NextRankCell({ sub }) {
  const r = sub.rank_up;
  if (!r) return <span className="dim">—</span>;
  if (!r.nextRank) return <span className="dim" title={`Rank ${r.maxRank} is the highest.`}>Max rank</span>;
  return <RankUpWhen rankUp={r} at={r.nextRankAt} voyages={r.voyages} label={`Rank ${r.nextRank}`} />;
}

function NextBuildCell({ sub }) {
  const r = sub.rank_up;
  const b = r && r.nextBuild;
  if (!b) return <span className="dim" title="No build change ahead in Sub Rules, and nothing in Fight Club makes more after repair kits.">—</span>;
  const fc = b.fightClub;
  const why = fc
    ? `From Fight Club (your Sub Rules have no change ahead): on ${fc.route}, ${fc.net.toLocaleString()} gil a day after repair kits` +
      (fc.gain !== null ? `, ${fc.gain.toLocaleString()} more than now.` : '.')
    : undefined;
  return (
    <span>
      <span className={`next-build${b.rank <= sub.rank ? ' tone-good' : ''}`} title={why}>{b.build} at {b.rank}</span>
      {b.rank <= sub.rank
        ? <span className="subs-dim"> · now</span>
        : b.at ? <span className="subs-dim"> · <RankUpWhen rankUp={r} at={b.at} voyages={b.voyages} label={`Rank ${b.rank}`} /></span> : null}
    </span>
  );
}

// Repair in: how many more voyages the part closest to 0% can go on (on the current route, after the voyage it is on
// now), from the plugin's last workshop reading. Amber at 1, red when it needs repairing before it can go again.
const REPAIR_SLOTS = ['Hull', 'Stern', 'Bow', 'Bridge'];
function RepairDueCell({ due }) {
  if (!due) return <span className="dim" title="No workshop reading of this sub's parts yet (the plugin reads them while a character is in the Free Company's workshop).">—</span>;
  const when = new Date(due.readAt * 1000).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const title = `${REPAIR_SLOTS[due.slot]} at ${due.condition.toFixed(1)}% when read on ${when}; voyages on the current route after the one it is on now.`;
  if (due.voyages === 0) return <span className="tone-danger" title={title}>Repair now</span>;
  return <span className={due.voyages <= 1 ? 'tone-warn' : undefined} title={title}>{due.voyages} voyage{due.voyages === 1 ? '' : 's'}</span>;
}

// The Subs page's own columns: one table (per account while grouped), as the plugin's. The character is named once,
// on its first sub (while the table isn't sorted by a column), with its account on hover.
const SUB_COLUMN_DEFS = [
  { key: 'character', label: 'Character', locked: true, cell: (s) => (s.sameCharacterAbove ? '' : (
      <span title={s.account_label ? `Account: ${s.account_label}` : undefined}><CharacterName name={s.character_name} world={s.world} /></span>
    )), sort: (r) => r.character_name },
  { key: 'sub', label: 'Sub', locked: true, cell: (s) => s.sub_name, sort: (r) => r.sub_name },
  { key: 'status', label: 'Status', cell: (s) => <SubStatusCell returnTime={s.return_time} />, sort: (r) => (Number(r.return_time) > 0 ? Number(r.return_time) : null) },
  // The rank, with a thin bar for how far to the next.
  { key: 'rank', label: 'Rank', cell: (s) => <><RankBar pct={s.rank_progress_pct} rank={s.rank} /><span title={s.rank_progress_pct === null || s.rank_progress_pct === undefined ? undefined : `${s.rank_progress_pct}% of the way to rank ${Number(s.rank) + 1}`}>{formatRank(s.rank, s.rank_progress_pct)}</span></>, sort: (r) => r.rank + (Number(r.rank_progress_pct) || 0) / 100 },
  { key: 'nextRank', label: 'Next rank', cell: (s) => <NextRankCell sub={s} />, sort: (r) => (r.rank_up && r.rank_up.nextRankAt) || null },
  { key: 'nextBuild', label: 'Next build', cell: (s) => <NextBuildCell sub={s} />, sort: (r) => (r.rank_up && r.rank_up.nextBuild && r.rank_up.nextBuild.at) || null },
  { key: 'currentSetup', label: 'Build', cell: (s) => <BuildText build={s.current_setup} />, sort: (r) => r.current_setup },
  { key: 'repair', label: 'Repair in', cell: (s) => <RepairDueCell due={s.repair_due} />, sort: (r) => (r.repair_due ? r.repair_due.voyages : null) },
  { key: 'speed', label: 'Speed', cell: (s) => (s.speed === '' ? <span className="dim">—</span> : s.speed), sort: (r) => (r.speed === '' ? null : r.speed) },
  { key: 'range', label: 'Range', cell: (s) => (s.range === '' ? <span className="dim">—</span> : s.range), sort: (r) => (r.range === '' ? null : r.range) },
  { key: 'currentRoute', label: 'Current route', cell: (s) => <RouteCell sub={s} />, sort: (r) => (r.current_route ? `${r.current_map ? r.current_map.id : 0}|${r.current_route}` : null) },
  { key: 'currentGilDay', label: 'Current gil/day', cell: (s) => <GilDay value={s.current_gil_day} why={ROUTES_NO_CURRENT_GIL} />, sort: (r) => (typeof r.current_gil_day === 'number' ? r.current_gil_day : null) },
  // Green when it's on it, amber when it isn't (Route Optimization lists those).
  { key: 'targetRoute', label: 'Target route', cell: (s) => (s.target_route
    ? <React.Fragment><span className={s.target_route === s.current_route ? 'tone-good' : 'tone-warn'} title={s.target_route === s.current_route ? undefined : 'Not on this route now: see Route Optimization.'}>{s.target_route}</span><FightClubBlocked blocked={s.target_blocked} /></React.Fragment>
    : <span className="dim">—</span>), sort: (r) => r.target_route || null },
  { key: 'targetGilDay', label: 'Target gil/day', cell: (s) => <GilDay value={s.target_gil_day} why={ROUTES_NO_TARGET_GIL} />, sort: (r) => (typeof r.target_gil_day === 'number' ? r.target_gil_day : null) },
  { key: 'planner', label: 'Voyage Planner', cell: (s, ctx) => (ctx && ctx.onOpenPlanner
    ? <button type="button" className="link-button" onClick={() => ctx.onOpenPlanner(s.cid, s.sub_name)} title="Open this sub's build and route in Sub Calculator → Voyage Planner.">Open in Voyage Planner</button>
    : null) },
  { key: 'craft', label: 'Fight Club builds', cell: (s, ctx) => (
      <input type="checkbox" checked={s.craft_enabled} onChange={(e) => ctx.onToggleCraft(s.cid, s.sub_name, e.target.checked)}
        title="Ticked: from rank 85 this sub follows Fight Club's best build after repair kits (Parts, Route Optimization). Unticked: its Sub Rules." />
    ), sort: (r) => (r.craft_enabled ? 1 : 0) }
];
// Master-list columns the Subs page already has of its own.
const SUB_DUPLICATE_EXTRAS = ['x_world'];

// One table of subs; each character named once, on its first sub, while not sorted by a column.
function SubsTable({ rows, cols, sort, onSortClick, onToggleCraft, onOpenPlanner }) {
  return (
    <table>
      <thead>
        <tr><ColumnHeadCells cols={cols} sortColumn={sort.sortColumn} sortDirection={sort.sortDirection} onSortClick={onSortClick} /></tr>
      </thead>
      <tbody>
        {rows.map((sub, i) => (
          <tr key={`${sub.cid}-${sub.sub_name}`}>
            <ColumnBodyCells cols={cols} row={{ ...sub, sameCharacterAbove: !sort.sortColumn && i > 0 && String(rows[i - 1].cid) === String(sub.cid) }}
              ctx={{ onToggleCraft, onOpenPlanner }} />
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// "3 hours", "40 minutes", "2.5 days": how far a Next rank date was off.
function forecastOffText(ms) {
  const minutes = Math.round(Math.abs(ms) / 60000);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'}`;
  const hours = minutes / 60;
  if (hours < 48) {
    const shown = hours < 10 ? Math.round(hours * 10) / 10 : Math.round(hours);
    return `${shown} hour${shown === 1 ? '' : 's'}`;
  }
  return `${Math.round((hours / 24) * 10) / 10} days`;
}

// The line at the top of the Subs page: how close the Next rank dates (worked out a day or more before) came to
// the real rank-ups, with each recent rank-up on hover. ipc/subs.js saves the dates while the app is open.
function ForecastAccuracy({ refreshKey }) {
  const [accuracy, setAccuracy] = useState(null);
  useEffect(() => {
    window.api.getForecastAccuracy().then((result) => setAccuracy(result && result.success ? result.accuracy : null)).catch(() => setAccuracy(null));
  }, [refreshKey]);
  if (!accuracy) return null;

  const when = (ms) => new Date(ms).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const lines = accuracy.checks.map((c) => {
    const off = Math.abs(c.off) < 60000 ? 'on time' : `${forecastOffText(c.off)} ${c.off > 0 ? 'late' : 'early'}`;
    return `${c.subName}${c.characterName ? ` (${c.characterName})` : ''} rank ${c.rank}: said ${when(c.predictedAt)}, ranked up ${when(c.at)}, ${off}; ` +
      `worked out ${forecastOffText(c.at - c.madeAt)} before`;
  });
  const how = 'The app saves each sub\'s Next rank date every hour while it\'s open. The average counts dates worked out a day or more ' +
    'before the rank-up, early or late; a rank-up counts from when its voyage came back.';
  const title = lines.length ? `${how}\n\nRecent rank-ups:\n${lines.join('\n')}` : how;
  const text = accuracy.count
    ? `within ${forecastOffText(accuracy.averageOff)} on average over the last ${accuracy.count} rank-up${accuracy.count === 1 ? '' : 's'}`
    : 'no rank-ups to check yet';
  return <span className="save-status forecast-accuracy" title={title}>Next rank forecasts: {text}</span>;
}

function SubmarinesView({ refreshKey, onOpenPlanner }) {
  const [rows, setRows] = useState(null);
  const loadedAt = useLoadedAt(rows);
  const [error, setError] = useState(null);
  const [groupByAccountEnabled, setGroupByAccountEnabled] = useState(true);
  const subSort = useColumnSort();
  const subCols = useTableColumns({
    tableKey: 'subs',
    ownDefs: SUB_COLUMN_DEFS,
    subject: 'character',
    excludeExtras: SUB_DUPLICATE_EXTRAS,
    rows,
    idOf: (r) => r.cid,
    refreshKey
  });
  // The Filter box, as the plugin's: character, sub, account and build.
  const [subsFilter, setSubsFilter] = usePageFilter('subs');
  const subRows = subCols.rows && subCols.rows.filter((r) => matchesFilter(subsFilter, r.character_name, r.sub_name, r.account_label, r.current_setup));

  // The newest load only: an older answer arriving late doesn't replace a newer one.
  const latestLoad = useRef(0);
  function load() {
    const call = ++latestLoad.current;
    window.api.getSubmarines().then((result) => {
      if (call !== latestLoad.current) return;
      if (result.success) {
        setRows(sortRows(result.rows)); // characters in the same order as the other tabs
        setError(null);
      } else {
        setError(result.error);
      }
    });
  }
  useEffect(load, [refreshKey]);

  // The tick shows at once. Once saved, the rows are read again, since Next build, Target route and Target gil/day
  // follow it (as the plugin does). If it isn't saved, the tick goes back and the reason shows.
  async function handleToggleCraft(cid, subName, enabled) {
    setRows((prev) =>
      prev.map((r) => (r.cid === cid && r.sub_name === subName ? { ...r, craft_enabled: enabled } : r))
    );

    const result = await runEdit(`Fight Club builds for ${subName}`, () => window.api.setCraftEnabled({ cid, subName, enabled }));
    if (result.success) {
      load();
    } else {
      setRows((prev) =>
        prev.map((r) => (r.cid === cid && r.sub_name === subName ? { ...r, craft_enabled: !enabled } : r))
      );
    }
  }

  if (error && rows === null) return <div className="error">Failed to load: {error}</div>;
  if (rows === null) return <div className="status">Loading...</div>;
  if (rows.length === 0) return <div className="status">No built submarines found.</div>;

  const subSortOnClick = (col) => subSort.handleSortClick(col, groupByAccountEnabled, setGroupByAccountEnabled);
  const table = (shown) => (
    <SubsTable rows={shown} cols={subCols} sort={subSort} onSortClick={subSortOnClick} onToggleCraft={handleToggleCraft} onOpenPlanner={onOpenPlanner} />
  );

  return (
    <div>
      {error && <div className="error">Could not update: {error}. Showing what was loaded before.</div>}
      <div className="controls" style={{ display: 'flex', alignItems: 'center' }}>
        {!subSort.sortColumn && (
          <label>
            <input
              type="checkbox"
              checked={groupByAccountEnabled}
              onChange={(e) => setGroupByAccountEnabled(e.target.checked)}
            />
            {' '}Group by account
          </label>
        )}
        {subSort.sortColumn && (
          <button title={RESET_SORT_HOVER} onClick={() => subSort.resetSort(setGroupByAccountEnabled)}>
            Reset Sorting
          </button>
        )}
        <span style={{ marginLeft: '16px' }}><ColumnPicker cols={subCols} /></span>
        <FilterBox page="subs" value={subsFilter} onChange={setSubsFilter} />
      </div>
      <UpdatedLine at={loadedAt} />
      <EditLine />
      {/* Each on its own line under the controls, as the plugin's: how close the Next rank dates came, and how many subs
          are on a route Fight Club lists, at a rank it lists it for (those with a Current gil/day), ticked or not: the
          Fight Club builds tick is only for parts. */}
      <div className="page-note"><ForecastAccuracy refreshKey={refreshKey} /></div>
      <div className="dim page-note subs-fc-count" title={SUBS_ON_FIGHT_CLUB}>
        On a Fight Club route: {rows.filter((r) => typeof r.current_gil_day === 'number').length.toLocaleString()} of {rows.length.toLocaleString()} subs
      </div>

      {subRows.length === 0 && <div className="status">Nothing matches.</div>}

      {subRows.length > 0 && subSort.sortColumn && table(applyColumnSort(subRows, subSort.sortColumn, subSort.sortDirection, subCols.accessors))}

      {subRows.length > 0 && !subSort.sortColumn && groupByAccountEnabled &&
        groupByAccount(subRows).map((group) => (
          <div key={group.label} className="account-group">
            <h2>{group.label} <span className="count">· {group.rows.length} sub{group.rows.length === 1 ? '' : 's'}</span></h2>
            {table(group.rows)}
          </div>
        ))}

      {subRows.length > 0 && !subSort.sortColumn && !groupByAccountEnabled && table(subRows)}
    </div>
  );
}
