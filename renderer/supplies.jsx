// Supplies page: days until each character runs out of ceruleum and repair kits, worked out from how
// fast it used them over the last few days (ipc/supplies.js, supply-runway.js), and how many to buy so
// they last a chosen number of days. Characters in Roster order, grouped by account like other tabs.

// "6.2 days", "No use" or "Not enough history".
function supplyDaysText(days) {
  if (days === 'never') return 'No use';
  if (days === null || days === undefined) return 'Not enough history';
  if (days < 1) return 'Under a day';
  return `${days < 10 ? days.toFixed(1) : Math.round(days)} days`;
}

// Red under 3 days, amber under 7, green otherwise or when none are used; dim without enough history (as the plugin's).
function supplyDaysClass(days) {
  if (days === 'never') return 'tone-good';
  if (typeof days !== 'number') return 'dim';
  if (days < 3) return 'supply-danger';
  if (days < 7) return 'supply-warn';
  return 'tone-good';
}

// Red under 3 days, amber under 7, else as usual (as the plugin's "Runs out first" and "Tanks last").
const supplyDaysAlert = (days) => (typeof days !== 'number' || days === Infinity ? '' : days < 3 ? 'supply-danger' : days < 7 ? 'supply-warn' : '');
const PER_DAY_UNKNOWN = 'Not enough history yet (needs a day).';

const supplyPerDayText = (perDay) => (perDay === null || perDay === undefined ? '—' : perDay < 100 ? perDay.toFixed(1) : Math.round(perDay).toLocaleString());
const supplyRunsOut = (at) => (at ? `Runs out about ${new Date(at).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}` : '');

// Below the low-supply warning, on hover (Settings → General → Warnings).
const supplyLowTitle = (s, what) => (s.tone === 'danger' || s.tone === 'warn' ? `Below the low-${what} warning of ${s.warning.toLocaleString()} (Settings → General → Warnings)` : undefined);

// Four columns per supply: held (coloured against the low-supply warning, as the Roster), used per day, days left and
// how many to buy (both coloured by days left: amber under 7, red under 3; the date on hover).
function supplyColumnDefs(metric, label) {
  const what = metric === 'ceruleum' ? 'ceruleum' : 'repair-kit';
  return [
    { key: `${metric}_have`, label, td: (r) => <td className={`num ${toneClass(r[metric].tone) || 'dim'}`} title={supplyLowTitle(r[metric], what)}>{r[metric].have.toLocaleString()}</td>, sort: (r) => r[metric].have },
    {
      key: `${metric}_per_day`, label: `${label} / day`,
      td: (r) => <td className={r[metric].perDay === null || r[metric].perDay === undefined ? 'dim' : undefined} title={r[metric].perDay === null || r[metric].perDay === undefined ? PER_DAY_UNKNOWN : undefined}>{supplyPerDayText(r[metric].perDay)}</td>,
      sort: (r) => r[metric].perDay,
    },
    {
      key: `${metric}_days`, label: `${label}: days left`,
      td: (r) => <td className={supplyDaysClass(r[metric].days)} title={supplyRunsOut(r[metric].runsOutAt)}>{supplyDaysText(r[metric].days)}</td>,
      sort: (r) => (r[metric].days === 'never' ? Number.MAX_SAFE_INTEGER : r[metric].days),
    },
    { key: `${metric}_buy`, label: `Buy ${label.toLowerCase()}`, td: (r) => <td className={r[metric].restock ? supplyDaysClass(r[metric].days) : undefined} title={supplyRunsOut(r[metric].runsOutAt)}>{r[metric].restock ? r[metric].restock.toLocaleString() : ''}</td>, sort: (r) => r[metric].restock || null },
  ];
}

// The Supplies table's own columns (rows are characters with subs).
const SUPPLY_COLUMN_DEFS = [
  {
    key: 'character', label: 'Character', locked: true, sort: (r) => r.name,
    td: (r) => <td title={`Account: ${r.account_label || 'none'}${r.last_synced_at ? `\nLast synced ${new Date(r.last_synced_at).toLocaleString()}` : ''}`}><CharacterName name={r.name} world={r.world} /></td>,
  },
  ...supplyColumnDefs('ceruleum', 'Ceruleum'),
  ...supplyColumnDefs('repair_kits', 'Repair kits'),
];
const SUPPLY_DUPLICATE_EXTRAS = ['x_world', 'x_ceruleum', 'x_repair_kits'];

// How long FC credits' tanks last: "12 days", "No use", "Not enough history".
const creditDaysText = (days) => supplyDaysText(days === Infinity ? 'never' : days);

// Ceruleum from FC credits: what each Free Company's company credits can buy, and how long that lasts
// at the fleet's use, for the fleet, each account and each Free Company (fc-credits.js).
const creditNumber = (v) => Number(v || 0).toLocaleString();
const creditDaysSort = (d) => (d === Infinity ? Number.MAX_SAFE_INTEGER : d);
const FC_CREDIT_ACCOUNT_COLUMN_DEFS = [
  { key: 'account', label: 'Account', locked: true, cell: (a) => a.label, sort: (a) => a.label },
  { key: 'fcs', label: 'Free Companies', cell: (a) => a.fcCount, sort: (a) => a.fcCount },
  { key: 'credits', label: 'Credits', cell: (a) => creditNumber(a.credits), sort: (a) => a.credits },
  { key: 'tanks', label: 'Tanks they buy', cell: (a) => creditNumber(a.tanks), sort: (a) => a.tanks },
  { key: 'held', label: 'Ceruleum held', cell: (a) => creditNumber(a.held), sort: (a) => a.held },
  { key: 'chest', label: 'In FC chests', cell: (a) => creditNumber(a.chest), sort: (a) => a.chest },
  { key: 'per_day', label: 'Use per day', cell: (a) => supplyPerDayText(a.perDay), sort: (a) => a.perDay },
  { key: 'days', label: 'Tanks last', td: (a) => <td className={a.days === null || a.days === undefined ? 'dim' : supplyDaysAlert(a.days) || undefined}>{creditDaysText(a.days)}</td>, sort: (a) => creditDaysSort(a.days) },
];
const FC_CREDIT_FC_COLUMN_DEFS = [
  { key: 'fc', label: 'Free Company', locked: true, cell: (fc) => <>{fc.fc_name ? <span className="fc-name">{fc.fc_name}</span> : '—'}<WorldAfter world={fc.fc_world} /></>, sort: (fc) => fc.fc_name },
  { key: 'account', label: 'Account', cell: (fc) => fc.account_label, sort: (fc) => fc.account_label },
  { key: 'credits', label: 'Credits', cell: (fc) => creditNumber(fc.credits), sort: (fc) => fc.credits },
  { key: 'tanks', label: 'Tanks they buy', cell: (fc) => creditNumber(fc.tanks), sort: (fc) => fc.tanks },
  { key: 'chest', label: 'In FC chest', cell: (fc) => creditNumber(fc.chest), sort: (fc) => fc.chest },
  { key: 'per_day', label: "Members' use per day", cell: (fc) => supplyPerDayText(fc.perDay), sort: (fc) => fc.perDay },
  { key: 'days', label: 'Tanks last', td: (fc) => <td className={fc.days === null || fc.days === undefined ? 'dim' : supplyDaysAlert(fc.days) || undefined}>{creditDaysText(fc.days)}</td>, sort: (fc) => creditDaysSort(fc.days) },
];
const FC_CREDIT_DUPLICATE_EXTRAS = ['x_account', 'x_chest_ceruleum'];

function FcCreditsSection({ credits, onSaveTankCost, refreshKey }) {
  const [costInput, setCostInput] = useState(String(credits.tankCost));
  const [costError, setCostError] = useState(null);
  const typing = useRef(false);
  async function saveCost() {
    typing.current = false;
    if (Number(costInput) === credits.tankCost) return;
    const result = await onSaveTankCost(Number(costInput));
    if (result.success) setCostError(null);
    else { setCostError(result.error); setCostInput(String(credits.tankCost)); }
  }
  const accountSort = useColumnSort();
  const accountCols = useTableColumns({ tableKey: 'fcCreditAccounts', ownDefs: FC_CREDIT_ACCOUNT_COLUMN_DEFS, rows: credits.accounts, idOf: () => null });
  const fcSort = useColumnSort();
  const fcCols = useTableColumns({
    tableKey: 'fcCreditFcs', ownDefs: FC_CREDIT_FC_COLUMN_DEFS, subject: 'fc', excludeExtras: FC_CREDIT_DUPLICATE_EXTRAS,
    rows: credits.fcs, idOf: (fc) => fc.fc_id, refreshKey,
  });
  useEffect(() => { if (!typing.current) setCostInput(String(credits.tankCost)); }, [credits.tankCost]);
  const f = credits.fleet;
  const n = creditNumber;
  return (
    <div className="fc-credits">
      <h2 style={{ padding: '8px 24px 0' }}>Ceruleum from FC Credits</h2>
      <div className="controls supplies-controls">
        <label>
          Company credits per ceruleum tank{' '}
          <input type="number" min={1} value={costInput} style={{ width: '80px' }}
            onChange={(e) => setCostInput(e.target.value)} onFocus={() => { typing.current = true; }}
            onBlur={saveCost}
            onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }} />
        </label>
        {costError && <span className="error-inline">{costError}</span>}
        <span className="supplies-note-inline">From the OIC Quartermaster at your Grand Company; check the price in game.</span>
      </div>
      <div className="supplies-summary">
        <div className="account-group supply-card">
          <div className="supply-card-label">Fleet: FC credits buy</div>
          <div className="supply-card-value">{n(f.tanks)} tanks</div>
          <div className="supply-card-note">{n(f.credits)} credits across {f.fcCount} Free Compan{f.fcCount === 1 ? 'y' : 'ies'}</div>
        </div>
        <div className="account-group supply-card">
          <div className="supply-card-label">Fleet: those tanks last</div>
          <div className={`supply-card-value ${f.days === null || f.days === undefined ? 'dim' : supplyDaysAlert(f.days)}`}>{creditDaysText(f.days)}</div>
          <div className="supply-card-note">at {supplyPerDayText(f.perDay)} ceruleum a day, on top of the {n(f.held)} held and {n(f.chest)} in FC chests</div>
        </div>
      </div>
      {credits.accounts.length > 0 && (
        <React.Fragment>
          <div className="controls"><ColumnPicker cols={accountCols} /></div>
          <ColumnTable cols={accountCols} sort={accountSort} rows={accountCols.rows} rowKey={(a) => a.label} className="supplies-table fc-credit-accounts" />
        </React.Fragment>
      )}
      {credits.fcs.length > 0 && (
        <React.Fragment>
          <div className="controls"><ColumnPicker cols={fcCols} /></div>
          <ColumnTable cols={fcCols} sort={fcSort} rows={fcCols.rows} rowKey={(fc) => fc.fc_id} className="supplies-table fc-credit-fcs" />
        </React.Fragment>
      )}
      {credits.fcs.length === 0 && <div className="status">No Free Company credits recorded yet (they come from FC Tracker).</div>}
    </div>
  );
}

function SuppliesView({ refreshKey }) {
  const [data, setData] = useState(null);
  const supplySort = useColumnSort();
  const supplyCols = useTableColumns({
    tableKey: 'supplies', ownDefs: SUPPLY_COLUMN_DEFS, subject: 'character', excludeExtras: SUPPLY_DUPLICATE_EXTRAS,
    rows: data ? data.rows : null, idOf: (r) => r.cid, refreshKey,
  });
  const [error, setError] = useState(null);
  const [groupByAccountEnabled, setGroupByAccountEnabled] = useState(true);
  const [targetInput, setTargetInput] = useState('');
  const [saveError, setSaveError] = useState(null);
  const typing = useRef(false);
  // The price of a Magitek repair material (repair kit): for the gil of what to buy here, Fight Club's gil a day after
  // repairs and the Voyage Planner's repair cost. Saved when the box is left.
  const [kitInput, setKitInput] = useState('');
  const [kitError, setKitError] = useState(null);
  const typingKit = useRef(false);

  function load() {
    window.api.getSupplies().then((result) => {
      if (result.success) {
        setData(result);
        if (!typing.current) setTargetInput(String(result.targetDays));
        if (!typingKit.current) setKitInput(result.repairKitCost ? String(result.repairKitCost) : '');
        setError(null);
      } else {
        setError(result.error);
      }
    });
  }

  useEffect(load, [refreshKey]);

  async function save(windowDays, targetDays, tankCost) {
    const result = await window.api.saveSupplySettings({ windowDays, targetDays, tankCost });
    if (result.success) {
      setSaveError(null);
      load();
    } else if (tankCost === undefined) {
      setSaveError(result.error);
      setTargetInput(String(data.targetDays));
    }
    return result;
  }

  async function saveKitCost() {
    typingKit.current = false;
    const gil = Number(kitInput) || 0;
    if (gil === (Number(data.repairKitCost) || 0)) return;
    const result = await window.api.saveRepairKitCost(gil);
    if (result.success) { setKitError(null); load(); } else { setKitError(result.error); setKitInput(data.repairKitCost ? String(data.repairKitCost) : ''); }
  }

  if (error && data === null) return <div className="error">Failed to load: {error}</div>;
  if (data === null) return <div className="status">Loading...</div>;

  const rows = sortRows(supplyCols.rows);
  const suppliesTable = (list) => <ColumnTable cols={supplyCols} sort={supplySort} rows={list} rowKey={(r) => r.cid} className="supplies-table" />;
  const t = data.totals;
  const soonest = rows
    .flatMap((r) => [['ceruleum', r.ceruleum], ['repair kits', r.repair_kits]].map(([what, s]) => ({ r, what, days: s.days })))
    .filter((x) => typeof x.days === 'number')
    .sort((a, b) => a.days - b.days)[0];
  const kitGil = data.repairKitCost ? t.repairKitsRestock * data.repairKitCost : null;

  return (
    <div className="supplies">
      {error && <div className="error">Could not update: {error}. Showing what was loaded before.</div>}
      <div className="controls supplies-controls">
        <label>
          Use over the last{' '}
          <select value={data.windowDays} onChange={(e) => save(Number(e.target.value), data.targetDays)}>
            {data.windowChoices.map((d) => <option key={d} value={d}>{d} days</option>)}
          </select>
        </label>
        <label>
          Buy enough for{' '}
          <input type="number" min={1} max={data.maxTargetDays} value={targetInput} style={{ width: '60px' }}
            onChange={(e) => setTargetInput(e.target.value)} onFocus={() => { typing.current = true; }}
            onBlur={() => { typing.current = false; if (Number(targetInput) !== data.targetDays) save(data.windowDays, Number(targetInput)); }}
            onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }} />
          {' '}days
        </label>
        <label title="What one Magitek repair material (repair kit) costs you, in gil: for the cost of what to buy, Fight Club's gil a day after repairs and the Voyage Planner's repairs">
          Repair kit price{' '}
          <input type="number" min={0} value={kitInput} placeholder="e.g. 2000" style={{ width: '80px' }}
            onChange={(e) => setKitInput(e.target.value)} onFocus={() => { typingKit.current = true; }}
            onBlur={saveKitCost}
            onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }} />
          {' '}gil
        </label>
        {kitError && <span className="error-inline">{kitError}</span>}
        {!supplySort.sortColumn && (
          <label>
            <input type="checkbox" checked={groupByAccountEnabled} onChange={(e) => setGroupByAccountEnabled(e.target.checked)} />
            {' '}Group by account
          </label>
        )}
        {supplySort.sortColumn && <button title={RESET_SORT_HOVER} onClick={() => supplySort.resetSort(setGroupByAccountEnabled)}>Reset Sorting</button>}
        <ColumnPicker cols={supplyCols} />
        {saveError && <span className="error-inline">{saveError}</span>}
      </div>

      <div className="supplies-summary">
        <div className="account-group supply-card">
          <div className="supply-card-label">Fleet use per day</div>
          <div className="supply-card-value">{supplyPerDayText(t.ceruleumPerDay)} ceruleum · {supplyPerDayText(t.repairKitsPerDay)} repair kits</div>
        </div>
        <div className="account-group supply-card">
          <div className="supply-card-label">To last {data.targetDays} days, buy</div>
          <div className="supply-card-value">
            {t.ceruleumRestock.toLocaleString()} ceruleum · {t.repairKitsRestock.toLocaleString()} repair kits
          </div>
          <div className="supply-card-note">
            {kitGil !== null ? <>Repair kits ≈ <span className="gil">{kitGil.toLocaleString()} gil</span>. </> : ''}
            FC chests hold {t.fcChestCeruleum.toLocaleString()} ceruleum.
          </div>
        </div>
        <div className="account-group supply-card">
          <div className="supply-card-label">Runs out first</div>
          <div className={`supply-card-value ${soonest ? supplyDaysAlert(soonest.days) : ''}`}>
            {soonest ? `${soonest.r.name}: ${soonest.what} in ${supplyDaysText(soonest.days).toLowerCase()}` : 'Nothing is running out'}
          </div>
        </div>
      </div>

      <div className="supplies-note">
        Use per day is every drop in the count over the last {data.windowDays} days (restocks are ignored), as of each
        character's last sync. Days left: what the character holds now at that rate (hover for the date).
        {data.withoutSubs ? ` ${data.withoutSubs} character${data.withoutSubs === 1 ? '' : 's'} with no subs built ${data.withoutSubs === 1 ? 'is' : 'are'} left out.` : ''}
      </div>

      {rows.length === 0 && <div className="status">No characters with subs built yet.</div>}
      {/* One table per account under its heading, as Subs and the plugin's account bands; one table while sorted. */}
      {rows.length > 0 && !supplySort.sortColumn && groupByAccountEnabled && groupByAccount(rows).map((group) => (
        <div key={group.label} className="account-group">
          <h2>{group.label} <span className="count">· {group.rows.length} character{group.rows.length === 1 ? '' : 's'}</span></h2>
          {suppliesTable(group.rows)}
        </div>
      ))}
      {rows.length > 0 && (supplySort.sortColumn || !groupByAccountEnabled) && suppliesTable(rows)}

      {data.credits && <FcCreditsSection credits={data.credits} refreshKey={refreshKey} onSaveTankCost={(cost) => save(data.windowDays, data.targetDays, cost)} />}
    </div>
  );
}
