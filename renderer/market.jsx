// Gil & Market page: gil held per account (characters and their retainers) and the retainers' market
// listings that have sat unsold a long time (ipc/details.js, market.js). Listings need plugin 0.10.0
// and database version 8. With live prices (Settings → Live Market Prices, universalis.js), each listing also shows
// what someone else sells it for on its world, data center and region (the market price), and undercut listings are listed.

const marketGil = (n) => Math.round(Number(n) || 0).toLocaleString();
const marketAge = (days) => (days < 1 ? 'under a day' : `${Math.floor(days)} day${Math.floor(days) === 1 ? '' : 's'}`);

const MARKET_ACCOUNT_COLUMN_DEFS = [
  { key: 'account', label: 'Account', locked: true, cell: (a) => a.label, sort: (a) => a.label },
  { key: 'characters', label: 'Characters', cell: (a) => a.characters, sort: (a) => a.characters },
  { key: 'character_gil', label: 'Character gil', cell: (a) => <GilText gil={a.characterGil} />, sort: (a) => a.characterGil },
  { key: 'retainers', label: 'Retainers', cell: (a) => a.retainers, sort: (a) => a.retainers },
  { key: 'retainer_gil', label: 'Retainer gil', cell: (a) => <GilText gil={a.retainerGil} />, sort: (a) => a.retainerGil },
  { key: 'total', label: 'Total', cell: (a) => <GilText gil={a.total} />, sort: (a) => a.total },
];
// What someone else sells the same item and quality for (market.js compareListings): amber, with a hover saying why,
// where a lone low listing was skipped or recent sales were used.
const MARKET_SCOPE_NAMES = { world: 'World', dc: 'DC', region: 'Region' };
const MARKET_CHEAPEST_DEFS = ['world', 'dc', 'region'].map((scope) => ({
  key: `cheapest_${scope}`,
  label: `Market on ${MARKET_SCOPE_NAMES[scope]}`,
  td: (l) => {
    const o = l.others && l.others[scope];
    const cheaper = o && o.price < Number(l.unit_price);
    return (
      <td className={`market-cheapest market-${scope}${cheaper ? ' supply-warn' : ''}`} title={[o && o.world ? `On ${o.world}` : '', o && o.note ? o.note : ''].filter(Boolean).join('. ')}>
        {o ? <span className={o.adjusted ? 'tone-warn' : cheaper ? '' : 'gil'}>{marketGil(o.price)}{o.world && scope !== 'world' ? ` (${o.world})` : ''}</span> : 'None'}
      </td>
    );
  },
  sort: (l) => (l.others && l.others[scope] ? l.others[scope].price : null),
}));

const MARKET_LISTING_COLUMN_DEFS = [
  { key: 'item', label: 'Item', locked: true, cell: (l) => `${l.item_name}${l.hq ? ' (HQ)' : ''}`, sort: (l) => l.item_name },
  { key: 'qty', label: 'Quantity', cell: (l) => l.quantity, sort: (l) => l.quantity },
  { key: 'price', label: 'Price each', cell: (l) => <GilText gil={l.unit_price} />, sort: (l) => Number(l.unit_price) },
  {
    key: 'vendor', label: 'Vendor price',
    td: (l) => <td className="market-vendor" title="What a vendor pays for one (salvage at the Salvage page's prices)"><GilText gil={l.vendor_price || null} /></td>,
    sort: (l) => l.vendor_price,
  },
  { key: 'total', label: 'Total', cell: (l) => <GilText gil={l.value} />, sort: (l) => l.value },
  { key: 'age', label: 'Up for', cell: (l) => marketAge(l.ageDays), sort: (l) => l.ageDays },
  { key: 'retainer', label: 'Retainer', cell: (l) => l.retainer_name || '—', sort: (l) => l.retainer_name },
  { key: 'character', label: 'Character', cell: (l) => <CharacterName name={l.owner_name} world={l.world} />, sort: (l) => l.owner_name },
  { key: 'account', label: 'Account', cell: (l) => l.account_label || '—', sort: (l) => l.account_label },
];
const MARKET_UNDERCUT_COLUMN_DEFS = [
  ...MARKET_LISTING_COLUMN_DEFS.slice(0, 4), // item, qty, price each, vendor price
  { key: 'cheaper_by', label: 'Cheaper by', cell: (l) => <GilText gil={l.undercutBy} />, sort: (l) => l.undercutBy },
  ...MARKET_CHEAPEST_DEFS,
  ...MARKET_LISTING_COLUMN_DEFS.slice(5), // up for, retainer, character, account
];

// uses: what the player runs (play-style.js); listings are only for retainers.
function MarketView({ refreshKey, uses = { subs: true, retainers: true } }) {
  const accountSort = useColumnSort();
  const accountCols = useTableColumns({ tableKey: 'marketAccounts', ownDefs: MARKET_ACCOUNT_COLUMN_DEFS, rows: null, idOf: () => null });
  const listingSort = useColumnSort();
  const [data, setData] = useState(null);
  const loadedAt = useLoadedAt(data);
  const live = !!(data && data.market && data.market.live && !data.market.live.error);
  const listingDefs = React.useMemo(() => (live ? [...MARKET_LISTING_COLUMN_DEFS.slice(0, 5), ...MARKET_CHEAPEST_DEFS, ...MARKET_LISTING_COLUMN_DEFS.slice(5)] : MARKET_LISTING_COLUMN_DEFS), [live]);
  const listingCols = useTableColumns({ tableKey: 'marketListings', ownDefs: listingDefs, rows: null, idOf: () => null });
  const undercutSort = useColumnSort();
  const undercutCols = useTableColumns({ tableKey: 'marketUndercut', ownDefs: MARKET_UNDERCUT_COLUMN_DEFS, rows: null, idOf: () => null });
  const [error, setError] = useState(null);
  const [daysInput, setDaysInput] = useState('');
  // A refresh doesn't replace what is being typed in the box.
  const typing = useRef(false);
  // The Filter box, as the plugin's: the undercut and unsold listings by item, retainer, character, world and account.
  const [marketFilter, setMarketFilter] = usePageFilter('market');
  const listingMatches = (l) => matchesFilter(marketFilter, `${l.item_name}${l.hq ? ' (HQ)' : ''}`, l.retainer_name, l.owner_name, l.world, l.account_label);

  function load() {
    window.api.getMarket().then((result) => {
      if (result.success) {
        setData(result);
        if (!typing.current) setDaysInput(String(result.minDays));
        setError(null);
      } else {
        setError(result.error);
      }
    });
  }

  useEffect(load, [refreshKey]);

  async function saveDays() {
    const minDays = Number(daysInput);
    if (minDays === data.minDays) return;
    const result = await runEdit('the unsold days', () => window.api.saveMarketSettings({ minDays }));
    if (result.success) { load(); } else {
      // Not saved: the box goes back to what is saved, and the reason shows beside it (the edit line).
      setDaysInput(String(data.minDays));
    }
  }

  if (error && data === null) return <div className="error">Failed to load: {error}</div>;
  if (data === null) return <div className="status">Loading...</div>;
  const f = data.fleet;
  const m = uses.retainers ? data.market : null;

  return (
    <div className="market">
      {error && <div className="error">Could not update: {error}. Showing what was loaded before.</div>}
      <div className="controls"><FilterBox page="market" value={marketFilter} onChange={setMarketFilter} /></div>
      <UpdatedLine at={loadedAt} />
      <div className="supplies-summary">
        <div className="account-group supply-card">
          <div className="supply-card-label">Fleet gil</div>
          <div className="supply-card-value gil">{marketGil(f.total)} gil</div>
          <div className="supply-card-note"><span className="gil">{marketGil(f.characterGil)}</span> on {f.characters} characters · <span className="gil">{marketGil(f.retainerGil)}</span> on {f.retainers} retainers</div>
        </div>
        {m && (
          <div className="account-group supply-card">
            <div className="supply-card-label">Up for sale</div>
            <div className="supply-card-value">{m.totals.listings.toLocaleString()} listing{m.totals.listings === 1 ? '' : 's'} · <span className="gil">{marketGil(m.totals.value)} gil</span></div>
            <div className="supply-card-note">{m.totals.stale.toLocaleString()} up for {data.minDays}+ days (<span className="gil">{marketGil(m.totals.staleValue)} gil</span>)</div>
          </div>
        )}
      </div>

      <h2 style={{ padding: '8px 24px 0' }}>Gil per Account</h2>
      <div className="controls"><ColumnPicker cols={accountCols} /></div>
      <ColumnTable cols={accountCols} sort={accountSort} rows={data.accounts} rowKey={(a) => a.label} className="market-accounts" />

      {m && m.live && m.live.error && <div className="warning market-error">Live prices: {m.live.error}</div>}
      {live && <MarketStaleNote stale={m.live.stale} />}
      {live && (
        <React.Fragment>
          <h2 style={{ padding: '16px 24px 0' }}>Undercut Listings</h2>
          <div className="supplies-note">
            Your listings that someone else sells cheaper on the same world (same item and quality), from Universalis, with the price on
            the data center and region. A lone listing far below the others isn't counted, and prices are checked against the last week's
            sales: an amber price says what was skipped. Biggest gap first.
          </div>
          {m.live.undercut.length === 0 && <div className="status market-undercut-none">None of your listings is undercut on its world.</div>}
          {m.live.undercut.length > 0 && !m.live.undercut.some(listingMatches) && <div className="status">Nothing matches.</div>}
          {m.live.undercut.some(listingMatches) && (
            <React.Fragment>
              <div className="controls"><ColumnPicker cols={undercutCols} /></div>
              <ColumnTable cols={undercutCols} sort={undercutSort} rows={m.live.undercut.filter(listingMatches)} className="market-undercut"
                rowKey={(l) => `${l.retainer_id}|${l.slot}|${l.item_id}|${l.first_seen_at}`} />
            </React.Fragment>
          )}
        </React.Fragment>
      )}

      {uses.retainers && <h2 style={{ padding: '16px 24px 0' }}>Listings Unsold for a While</h2>}
      {uses.retainers && !m && (
        <div className="supplies-note market-missing">
          Market listings: the database doesn't have this table yet. The app adds it when it connects; if it couldn't, the banner at
          the top says why. A retainer's listings are seen when it is opened at a summoning bell with Allagan Tools running.
        </div>
      )}
      {m && (
        <React.Fragment>
          <div className="controls">
            <label>
              Up for at least{' '}
              <input type="number" min={1} max={data.maxStaleDays} value={daysInput} style={{ width: '60px' }}
                onChange={(e) => setDaysInput(e.target.value)} onFocus={() => { typing.current = true; }}
                onBlur={() => { typing.current = false; saveDays(); }}
                onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }} />
              {' '}days
            </label>
            <ColumnPicker cols={listingCols} />
            <EditLine inline />
          </div>
          <div className="supplies-note">
            Since the plugin first saw each listing (a repriced listing keeps its time). Prices are what you listed them at
            {live ? '.' : '; whether they are undercut is checked only with Live Market Prices on (Settings).'}
          </div>
          {m.stale.length === 0 && <div className="status">Nothing has been up for {data.minDays} days or more.</div>}
          {m.stale.length > 0 && !m.stale.some(listingMatches) && <div className="status">Nothing matches.</div>}
          {m.stale.some(listingMatches) && (
            <ColumnTable cols={listingCols} sort={listingSort} rows={m.stale.filter(listingMatches)} className="market-stale"
              rowKey={(l) => `${l.retainer_id}|${l.slot}`} />
          )}
        </React.Fragment>
      )}
    </div>
  );
}
