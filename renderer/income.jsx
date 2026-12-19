// Income page: each character's real net income from its subs over the last few days (salvage that came
// in, at its vendor price, less the repair kits used) against what Fight Club says their routes should
// earn (the Subs page's Current gil/day). ipc/income.js and income.js do the working out. Characters in
// Roster order, grouped by account like other tabs.

const incomeGil = (value) => (value === null || value === undefined ? '—' : Math.round(value).toLocaleString());
const incomeSigned = (value) => (value === null || value === undefined ? '—' : `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(Math.round(value)).toLocaleString()}`);
const incomeShare = (share) => (share === null || share === undefined ? '—' : `${Math.round(share * 100)}%`);

function IncomeExpectedCell({ row }) {
  const unmatched = row.subs_unmatched > 0
    ? `${row.subs_unmatched} of ${row.subs} sub${row.subs === 1 ? ' is' : 's are'} on a route Fight Club does not list, so ${row.subs_unmatched === 1 ? 'it is' : 'they are'} left out of expected.`
    : '';
  // Gold, as gil everywhere.
  return <td className="num" title={unmatched}>{row.expectedPerDay === null || row.expectedPerDay === undefined ? <span className="dim">—</span>
    : <span className="gil">{incomeGil(row.expectedPerDay)}</span>}{unmatched ? ' *' : ''}</td>;
}

const incomeIf = (r, value) => (r.enough ? value : null);

// The Income table's own columns (rows are characters with subs). A character with less than a day of
// salvage history says so in the Salvage column and leaves the other real-income columns blank.
const INCOME_COLUMN_DEFS = [
  { key: 'character', label: 'Character', locked: true, cell: (r) => <CharacterName name={r.name} world={r.world} />, sort: (r) => r.name },
  { key: 'subs', label: 'Subs', td: (r) => <td className="num">{r.subs}</td>, sort: (r) => r.subs },
  {
    key: 'salvage', label: 'Salvage / day',
    td: (r) => (r.enough
      ? <td title={`${r.pieces.toLocaleString()} salvage pieces came in over ${r.spanDays.toFixed(1)} days`
          + (r.fromChest ? `; ${r.fromChest.toLocaleString()} taken out of the FC chest are not counted` : '')
          + (r.firstStored ? `; ${r.firstStored.toLocaleString()} seen for the first time (a retainer first opened on a PC) are not counted` : '')} className="num tone-good">{incomeGil(r.salvagePerDay)}</td>
      : <td className="income-none">Not enough history</td>),
    sort: (r) => incomeIf(r, r.salvagePerDay),
  },
  {
    key: 'repairs', label: 'Repairs / day',
    td: (r) => (r.enough
      ? <td className={`num ${r.kitPerDay ? 'tone-warn' : ''}`} title={`${r.kitsUsed.toLocaleString()} repair kits used over ${r.spanDays.toFixed(1)} days`}>{r.kitPerDay ? `−${incomeGil(r.kitPerDay)}` : '0'}</td>
      : <td></td>),
    sort: (r) => incomeIf(r, r.kitPerDay),
  },
  { key: 'real', label: 'Real net / day', td: (r) => <td className={`income-real num ${r.enough ? (r.perDay > 0 ? 'tone-good' : 'tone-danger') : ''}`}>{r.enough ? incomeGil(r.perDay) : ''}</td>, sort: (r) => incomeIf(r, r.perDay) },
  { key: 'expected', label: 'Expected / day', td: (r) => <IncomeExpectedCell row={r} />, sort: (r) => r.expectedPerDay },
  { key: 'difference', label: 'Difference / day', td: (r) => <td className={`num ${r.status || ''}`}>{r.enough ? incomeSigned(r.differencePerDay) : ''}</td>, sort: (r) => incomeIf(r, r.differencePerDay) },
  { key: 'share', label: 'Of expected', td: (r) => <td className={`num ${r.enough && (r.share === null || r.share === undefined) ? 'dim' : (r.status || '')}`}>{r.enough ? incomeShare(r.share) : ''}</td>, sort: (r) => incomeIf(r, r.share) },
];
const INCOME_DUPLICATE_EXTRAS = ['x_world'];

const LOOT_SUB_COLUMN_DEFS = [
  { key: 'character', label: 'Character', locked: true, cell: (s) => <CharacterName name={s.character_name} world={s.world} />, sort: (s) => s.character_name },
  { key: 'sub', label: 'Sub', cell: (s) => s.subName || '—', sort: (s) => s.subName },
  { key: 'route', label: 'Route', cell: (s) => s.route, sort: (s) => s.route },
  { key: 'voyages', label: 'Voyages', cell: (s) => s.voyages, sort: (s) => s.voyages },
  // As the plugin: gil a voyage and expected in gold, value a day in green.
  { key: 'per_voyage', label: 'Vendor gil / voyage', td: (s) => <td className="num"><GilText gil={Math.round(s.perVoyage)} /></td>, sort: (s) => s.perVoyage },
  { key: 'real', label: 'Vendor value / day', td: (s) => <td className="income-real num tone-good">{incomeGil(s.perDay)}</td>, sort: (s) => s.perDay },
  { key: 'expected', label: 'Expected / day', td: (s) => <td className="num">{s.expectedPerDay === null || s.expectedPerDay === undefined ? <span className="dim">—</span> : <GilText gil={Math.round(s.expectedPerDay)} />}</td>, sort: (s) => s.expectedPerDay },
];
const LOOT_ROUTE_COLUMN_DEFS = [
  { key: 'route', label: 'Route', locked: true, cell: (r) => r.route, sort: (r) => r.route },
  { key: 'subs', label: 'Subs', cell: (r) => r.subs, sort: (r) => r.subs },
  { key: 'voyages', label: 'Voyages', cell: (r) => r.voyages, sort: (r) => r.voyages },
  { key: 'per_voyage', label: 'Vendor gil / voyage', td: (r) => <td className="num"><GilText gil={Math.round(r.perVoyage)} /></td>, sort: (r) => r.perVoyage },
];
const VENTURE_COLUMN_DEFS = [
  { key: 'character', label: 'Character', locked: true, cell: (r) => <CharacterName name={r.name} world={r.world} />, sort: (r) => r.name },
  { key: 'retainers', label: 'Retainers', td: (r) => <td className="num">{r.retainers}</td>, sort: (r) => r.retainers },
  { key: 'rewards', label: 'Rewards', td: (r) => <td className="num">{r.rewards}</td>, sort: (r) => r.rewards },
  { key: 'per_day', label: 'Vendor value / day', td: (r) => <td className="income-real num tone-good">{incomeGil(r.perDay)}</td>, sort: (r) => r.perDay },
  { key: 'top', label: 'Most valuable', cell: (r) => r.top.map((t) => `${t.name} ×${t.n.toLocaleString()}`).join(', '), sortable: false },
];

// With live prices (Settings → Live Market Prices): the same value at the cheapest listing on the
// character's world, data center and region (universalis.js). `field`: 'perVoyage' or 'perDay'.
const MARKET_SCOPE_LABELS = { world: 'World', dc: 'DC', region: 'Region' };
function marketColumnDefs(field, unit) {
  return ['world', 'dc', 'region'].map((scope) => ({
    key: `market_${scope}`,
    label: `${MARKET_SCOPE_LABELS[scope]} market ${unit}`,
    td: (r) => {
      const m = r.market && r.market[scope];
      // As the plugin: a day's value in green, a voyage's gil in gold.
      const value = !m ? <span className="dim">—</span> : field === 'perDay' ? <span className="tone-good">{incomeGil(m[field])}</span> : <GilText gil={Math.round(m[field])} />;
      return <td className={`income-market market-${scope} num`} title={`At the market price on the ${scope === 'world' ? "character's world" : scope === 'dc' ? 'data center' : 'region'} (Universalis: the cheapest listing, a lone low one skipped, checked against recent sales); items not on the market board at what a vendor pays.`}>{value}</td>;
    },
    sort: (r) => (r.market && r.market[scope] ? r.market[scope][field] : null),
  }));
}
const LOOT_SUB_MARKET_DEFS = marketColumnDefs('perDay', '/ day');
const LOOT_ROUTE_MARKET_DEFS = marketColumnDefs('perVoyage', '/ voyage');
const VENTURE_MARKET_DEFS = marketColumnDefs('perDay', '/ day');

// Universalis did not answer this time, so some prices are from an earlier check.
// A quiet note after a "market prices" line when live prices fell back this time (Summary, Route Finder, Compare): none
// came (vendor prices shown) or some are from an earlier check. The reason is on hover. market: { error } or { stale }.
function LivePricesNote({ market }) {
  if (!market) return null;
  if (market.error) return <span className="dim live-prices-note" title={market.error}> · live prices didn't arrive this time, vendor prices shown</span>;
  if (!market.stale) return null;
  const at = market.stale.since ? new Date(market.stale.since).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'earlier';
  return <span className="dim live-prices-note" title={market.stale.problem}> · some live prices are from {at}</span>;
}

function MarketStaleNote({ stale }) {
  if (!stale) return null;
  // Date and time, as the plugin's.
  const at = new Date(stale.since).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
  return <div className="warning market-stale-note">Some live prices are from {at}: {stale.problem} They update at the next refresh.</div>;
}

// Prices the outlier checks changed (a lone low listing skipped, or recent sales used), in amber, each on hover.
const MARKET_ADJUSTED_SCOPES = { world: 'world', dc: 'data center', region: 'region' };
function MarketAdjustedNote({ adjusted }) {
  if (!adjusted || !adjusted.length) return null;
  const items = [...new Set(adjusted.map((a) => a.name))];
  const detail = adjusted.map((a) => `${a.name} (${a.world}, ${MARKET_ADJUSTED_SCOPES[a.scope] || a.scope}): ${a.note}`).join('\n');
  return (
    <div className="supplies-note market-adjusted-note tone-warn" title={detail}>
      {items.length} item price{items.length === 1 ? ' was' : 's were'} adjusted for odd listings: {items.slice(0, 5).join(', ')}{items.length > 5 ? ` and ${items.length - 5} more` : ''} (hover for why).
    </div>
  );
}

// Where the live prices came from, or why there are none.
function MarketNote({ market }) {
  if (!market) return null;
  if (market.error) return <div className="warning market-error">Live prices: {market.error} Vendor prices are shown.</div>;
  const places = (market.places || []).map((p) => [p.world, p.dc, p.region].filter(Boolean).join(' / ')).join('; ');
  return (
    <React.Fragment>
      <div className="supplies-note market-note">Live prices from Universalis on {places || 'your worlds'}: the cheapest listing, skipping a lone listing far below the
        others and checked against the last week's sales. Items not sold on the market board count at what a vendor pays.</div>
      <MarketAdjustedNote adjusted={market.adjusted} />
      <MarketStaleNote stale={market.stale} />
    </React.Fragment>
  );
}

// Loot per voyage and venture income (ipc/details.js, loot.js): what Submarine Tracker recorded for each
// voyage and AutoRetainer for each venture, copied by plugin 0.10.0 (database version 8).
// A table's Group by account, as the plugin's: a tickbox while the table isn't sorted, Reset Sorting while it is.
function GroupControls({ sort, group, setGroup }) {
  return sort.sortColumn
    ? <button title={RESET_SORT_HOVER} onClick={() => sort.resetSort(setGroup)}>Reset Sorting</button>
    : <label><input type="checkbox" checked={group} onChange={(e) => setGroup(e.target.checked)} />{' '}Group by account</label>;
}

// One table per account under its heading ("acct0 · 3 subs"), as Subs and the plugin's account bands; one table while
// sorted or not grouped.
function GroupedTables({ rows, sort, group, noun, table }) {
  if (sort.sortColumn || !group) return table(rows);
  return groupByAccount(rows).map((g) => (
    <div key={g.label} className="account-group">
      <h2>{g.label} <span className="count">· {g.rows.length} {g.rows.length === 1 ? noun[0] : noun[1]}</span></h2>
      {table(g.rows)}
    </div>
  ));
}

// One of the Income page's tabs (part): Loot per Voyage ('loot') or Retainer Ventures ('ventures').
function IncomeLootSection({ refreshKey, part, filter = '' }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  // The market columns only exist while live prices are on.
  const live = !!(data && data.market && !data.market.error);
  const lootDefs = React.useMemo(() => (live ? [...LOOT_SUB_COLUMN_DEFS, ...LOOT_SUB_MARKET_DEFS] : LOOT_SUB_COLUMN_DEFS), [live]);
  const routeDefs = React.useMemo(() => (live ? [...LOOT_ROUTE_COLUMN_DEFS, ...LOOT_ROUTE_MARKET_DEFS] : LOOT_ROUTE_COLUMN_DEFS), [live]);
  const ventureDefs = React.useMemo(() => (live ? [...VENTURE_COLUMN_DEFS.slice(0, -1), ...VENTURE_MARKET_DEFS, VENTURE_COLUMN_DEFS[VENTURE_COLUMN_DEFS.length - 1]] : VENTURE_COLUMN_DEFS), [live]);
  const lootSort = useColumnSort();
  const lootCols = useTableColumns({ tableKey: 'lootSubs', ownDefs: lootDefs, rows: data && data.subs ? data.subs : null, idOf: () => null });
  const routeSort = useColumnSort();
  const routeCols = useTableColumns({ tableKey: 'lootRoutes', ownDefs: routeDefs, rows: null, idOf: () => null });
  const ventureSort = useColumnSort();
  const [lootGroup, setLootGroup] = useState(true);
  const [ventureGroup, setVentureGroup] = useState(true);
  const ventureCols = useTableColumns({
    tableKey: 'ventureIncome', ownDefs: ventureDefs, subject: 'character', excludeExtras: INCOME_DUPLICATE_EXTRAS,
    rows: data && data.ventures ? data.ventures : null, idOf: (r) => r.ownerCid, refreshKey,
  });
  useEffect(() => {
    // Vendor prices at once, then the market's when Universalis answers (as the plugin's).
    let live = true;
    let marketShown = false;
    const show = (result) => {
      if (!live) return;
      if (result.success) { setData(result); setError(null); } else setError(result.error);
    };
    window.api.getLoot({ vendorOnly: true }).then((result) => {
      if (!marketShown) show(result);
      if (result.success && result.liveOn) window.api.getLoot().then((m) => { marketShown = true; show(m); });
    });
    return () => { live = false; };
  }, [refreshKey]);

  if (error && data === null) return <div className="error">Loot per voyage failed to load: {error}</div>;
  if (data === null) return null;
  if (data.missing) {
    return (
      <div className="supplies-note income-loot-missing">
        Loot per voyage and venture income: the database doesn't have these tables yet. The app adds them when it connects; if it
        couldn't, the banner at the top says why. Submarine Tracker records each voyage's loot; AutoRetainer records venture rewards.
      </div>
    );
  }
  // The page's Filter box, as the plugin's: character, world, account, sub and route; the routes by route.
  const subs = sortRows(lootCols.rows.map((s) => ({ ...s, name: s.character_name })))
    .filter((s) => matchesFilter(filter, s.character_name, s.world, s.account_label, s.subName, s.route));
  const routesShown = data.routes.filter((r) => matchesFilter(filter, r.route));
  const venturesShown = sortRows(ventureCols.rows).filter((r) => matchesFilter(filter, r.name, r.world, r.account_label));
  const v = data.ventureTotals;
  return (
    <div className="income-loot">
      {error && <div className="error">Could not update: {error}. Showing what was loaded before.</div>}
      <MarketNote market={data.market} />
      {part === 'loot' && (<React.Fragment>
      <h2 style={{ padding: '16px 24px 0' }}>Loot per Voyage: <span className="gil">{incomeGil(data.totals.perDay)} gil</span> a day</h2>
      <div className="supplies-note">
        What each voyage really brought back over the last {data.windowDays} days, from Submarine Tracker (items at what a vendor pays;
        salvage at the Salvage page's prices). Market prices: the cheapest listing, skipping a lone listing far below the others and
        checked against the last week's sales.
        <div className="income-counts">{data.totals.voyages.toLocaleString()} voyage{data.totals.voyages === 1 ? '' : 's'},
        {' '}<span className="gil">{incomeGil(data.totals.gil)} gil</span>, {(data.totals.salvage || 0).toLocaleString()} pieces of salvage.</div>
        {live && <div>At market prices: {['world', 'dc', 'region'].map((sc, i) => <React.Fragment key={sc}>{i > 0 ? ', ' : ''}<span className="gil">{incomeGil(data.market.loot[sc].perDay)}</span> a day ({MARKET_SCOPE_LABELS[sc]})</React.Fragment>)}, from Universalis.</div>}
      </div>
      {subs.length === 0 && lootCols.rows.length > 0 && <div className="status">Nothing matches.</div>}
      {lootCols.rows.length === 0 && <div className="status">No voyages recorded in this time. Submarine Tracker records a voyage when its loot is collected on a PC running it.</div>}
      {subs.length > 0 && (
        <React.Fragment>
          <div className="controls"><GroupControls sort={lootSort} group={lootGroup} setGroup={setLootGroup} /><ColumnPicker cols={lootCols} /></div>
          <GroupedTables rows={subs} sort={lootSort} group={lootGroup} noun={['sub', 'subs']}
            table={(list) => <ColumnTable cols={lootCols} sort={lootSort} rows={list} rowKey={(s) => `${s.fcId}|${s.register}`} className="income-table loot-subs" />} />
        </React.Fragment>
      )}
      {routesShown.length > 0 && (
        <React.Fragment>
          <h2 style={{ padding: '16px 24px 0' }}>By Route</h2>
          <div className="supplies-note">Each route's voyages, best gil a voyage first.</div>
          <div className="controls"><ColumnPicker cols={routeCols} /></div>
          <ColumnTable cols={routeCols} sort={routeSort} rows={routesShown} rowKey={(r) => r.route} className="income-table loot-routes" />
        </React.Fragment>
      )}
      </React.Fragment>)}

      {part === 'ventures' && (<React.Fragment>
      <h2 style={{ padding: '16px 24px 0' }}>Retainer Ventures: <span className="gil">{incomeGil(v.perDay)} gil</span> a day</h2>
      <div className="supplies-note">
        Venture rewards AutoRetainer recorded over the last {data.windowDays} days, at what a vendor pays (items are often worth more on
        the market board).
        <div className="income-counts">{v.rewards.toLocaleString()} reward{v.rewards === 1 ? '' : 's'}, <span className="gil">{incomeGil(v.gil)} gil</span>.</div>
        {live && <div>At market prices: {['world', 'dc', 'region'].map((sc, i) => <React.Fragment key={sc}>{i > 0 ? ', ' : ''}<span className="gil">{incomeGil(data.market.ventures[sc].perDay)}</span> ({MARKET_SCOPE_LABELS[sc]})</React.Fragment>)} a day, from Universalis.</div>}
      </div>
      {data.ventures.length === 0 && <div className="status">No venture rewards recorded in this time (AutoRetainer: "Record statistics").</div>}
      {data.ventures.length > 0 && venturesShown.length === 0 && <div className="status">Nothing matches.</div>}
      {venturesShown.length > 0 && (
        <React.Fragment>
          <div className="controls"><GroupControls sort={ventureSort} group={ventureGroup} setGroup={setVentureGroup} /><ColumnPicker cols={ventureCols} /></div>
          <GroupedTables rows={venturesShown} sort={ventureSort} group={ventureGroup} noun={['character', 'characters']}
            table={(list) => <ColumnTable cols={ventureCols} sort={ventureSort} rows={list} rowKey={(r) => r.ownerCid} className="income-table venture-income" />} />
        </React.Fragment>
      )}
      </React.Fragment>)}
    </div>
  );
}

let incomeTabShown = 'subs';
function IncomeView({ refreshKey, uses = { subs: true, retainers: true } }) {
  const [data, setData] = useState(null);
  const loadedAt = useLoadedAt(data);
  const incomeSort = useColumnSort();
  const incomeCols = useTableColumns({
    tableKey: 'income', ownDefs: INCOME_COLUMN_DEFS, subject: 'character', excludeExtras: INCOME_DUPLICATE_EXTRAS,
    rows: data ? data.rows : null, idOf: (r) => r.cid, refreshKey,
  });
  const [error, setError] = useState(null);
  const [groupByAccountEnabled, setGroupByAccountEnabled] = useState(true);
  // Loot per Voyage and Retainer Ventures use the same saved window: they load again when it changes.
  const [windowSaves, setWindowSaves] = useState(0);
  // The Filter box, as the plugin's: every table on the page (characters by character, world and account).
  const [incomeFilter, setIncomeFilter] = usePageFilter('income');
  // The tab shown, kept while the app is open (as the plugin's tab bar keeps it).
  const [incomeTab, setIncomeTab] = useState(() => incomeTabShown);
  const chooseTab = (k) => { incomeTabShown = k; setIncomeTab(k); };

  function load() {
    window.api.getIncome().then((result) => {
      if (result.success) {
        setData(result);
        setError(null);
      } else {
        setError(result.error);
      }
    });
  }

  useEffect(load, [refreshKey]);

  async function saveWindow(windowDays) {
    const result = await runEdit('the Income window', () => window.api.saveIncomeSettings({ windowDays }));
    if (result.success) {
      load();
      setWindowSaves((n) => n + 1);
    }
  }

  if (error && data === null) return <div className="error">Failed to load: {error}</div>;
  if (data === null) return <div className="status">Loading...</div>;

  const windowChoice = (
    <label>
      Income over the last{' '}
      <select value={data.windowDays} onChange={(e) => saveWindow(Number(e.target.value))}>
        {data.windowChoices.map((d) => <option key={d} value={d}>{d} days</option>)}
      </select>
    </label>
  );
  // The tabs, as the plugin's: Subs, Loot per Voyage and Retainer Ventures, leaving out those for what isn't run
  // (What do you run?). The window and the Filter box sit above them: they're for all three.
  const tabs = [...(uses.subs ? [['subs', 'Subs'], ['loot', 'Loot per Voyage']] : []), ...(uses.retainers ? [['ventures', 'Retainer Ventures']] : [])];
  const shownTab = tabs.some(([k]) => k === incomeTab) ? incomeTab : (tabs[0] ? tabs[0][0] : null);
  const tabButtons = (
    <div className="controls income-tabs">
      {tabs.map(([k, label]) => (
        <React.Fragment key={k}>
          <button onClick={() => chooseTab(k)} className={`sub-tab${shownTab === k ? ' active' : ''}`} aria-pressed={shownTab === k}>{label}</button>{' '}
        </React.Fragment>
      ))}
    </div>
  );
  const topControls = (
    <div className="controls income-controls">
      {windowChoice}
      <FilterBox page="income" value={incomeFilter} onChange={setIncomeFilter} />
      <EditLine inline />
    </div>
  );
  if (shownTab !== 'subs') {
    return (
      <div className="income">
        {error && <div className="error">Could not update: {error}. Showing what was loaded before.</div>}
        {topControls}
        <UpdatedLine at={loadedAt} />
        {tabButtons}
        {shownTab && <IncomeLootSection refreshKey={`${refreshKey}|${windowSaves}`} part={shownTab} filter={incomeFilter} />}
      </div>
    );
  }

  const allRows = sortRows(incomeCols.rows);
  const rows = allRows.filter((r) => matchesFilter(incomeFilter, r.name, r.world, r.account_label));
  const incomeTable = (list) => <ColumnTable cols={incomeCols} sort={incomeSort} rows={list} rowKey={(r) => r.cid} className="income-table" />;
  const t = data.totals;
  const behind = allRows.filter((r) => r.status === 'income-danger' || r.status === 'income-warn').length;

  return (
    <div className="income">
      {error && <div className="error">Could not update: {error}. Showing what was loaded before.</div>}
      {topControls}
      <UpdatedLine at={loadedAt} />
      {tabButtons}
      <div className="controls">
        {!incomeSort.sortColumn && (
          <label>
            <input type="checkbox" checked={groupByAccountEnabled} onChange={(e) => setGroupByAccountEnabled(e.target.checked)} />
            {' '}Group by account
          </label>
        )}
        {incomeSort.sortColumn && <button title={RESET_SORT_HOVER} onClick={() => incomeSort.resetSort(setGroupByAccountEnabled)}>Reset Sorting</button>}
        <span style={{ marginLeft: '16px' }}><ColumnPicker cols={incomeCols} /></span>
      </div>

      <div className="supplies-summary">
        <div className="account-group supply-card">
          <div className="supply-card-label">Fleet real net per day</div>
          <div className="supply-card-value gil">{incomeGil(t.perDay)} gil</div>
          <div className="supply-card-note"><span className="gil">{incomeGil(t.salvagePerDay)}</span> salvage − <span className="gil">{incomeGil(t.kitPerDay)}</span> repairs</div>
        </div>
        <div className="account-group supply-card">
          <div className="supply-card-label">Against expected</div>
          <div className="supply-card-value">
            {t.share === null ? '—' : <>{incomeShare(t.share)} of <span className="gil">{incomeGil(t.expectedPerDay)} gil</span> a day</>}
          </div>
          <div className="supply-card-note">
            {t.compared} character{t.compared === 1 ? '' : 's'} compared{t.share === null ? '' : <>: <span className="gil">{incomeSigned(t.comparedPerDay - t.expectedPerDay)} gil</span> a day</>}
          </div>
        </div>
        <div className="account-group supply-card">
          <div className="supply-card-label">Below expected</div>
          <div className="supply-card-value">{behind === 0 ? 'Nobody' : `${behind} character${behind === 1 ? '' : 's'}`}</div>
          <div className="supply-card-note">Amber under 90% of expected, red under 75%.</div>
        </div>
      </div>

      <div className="supplies-note">
        Salvage: every piece that came into a character's bags or retainers over the last {data.windowDays} days, at its
        vendor price (selling or moving it is not counted). Repairs: repair kits used
        {data.kitCost ? <> at <span className="gil">{data.kitCost.toLocaleString()} gil</span> each</> : ' (set the repair kit price on the Supplies page to count them)'}.
        Expected: the subs' Current gil/day from the Subs page, for the routes they are on now.
        {t.notEnough ? ` ${t.notEnough} character${t.notEnough === 1 ? ' has' : 's have'} less than a day of salvage history.` : ''}
        {data.withoutSubs ? ` ${data.withoutSubs} character${data.withoutSubs === 1 ? '' : 's'} with no subs built ${data.withoutSubs === 1 ? 'is' : 'are'} left out.` : ''}
      </div>

      {allRows.length === 0 && <div className="status">No characters with subs built yet.</div>}
      {allRows.length > 0 && rows.length === 0 && <div className="status">Nothing matches.</div>}
      {/* One table per account under its heading, as Subs, Supplies and the plugin's account bands; one table while sorted. */}
      {rows.length > 0 && !incomeSort.sortColumn && groupByAccountEnabled && groupByAccount(rows).map((group) => (
        <div key={group.label} className="account-group">
          <h2>{group.label} <span className="count">· {group.rows.length} character{group.rows.length === 1 ? '' : 's'}</span></h2>
          {incomeTable(group.rows)}
        </div>
      ))}
      {rows.length > 0 && (incomeSort.sortColumn || !groupByAccountEnabled) && incomeTable(rows)}
    </div>
  );
}
