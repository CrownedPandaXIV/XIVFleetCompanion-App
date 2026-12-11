// Salvage page: salvage counts and gil value per character.

function SalvageBreakdownCell({ total, breakdown }) {
  const [hovering, setHovering] = useState(false);

  return (
    <td
      className="num"
      style={{ position: 'relative', cursor: breakdown.length > 0 ? 'help' : 'default' }}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
    >
      {total}
      {hovering && breakdown.length > 0 && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            right: 0,
            zIndex: 20,
            textAlign: 'left',
            background: 'var(--panel)',
            border: '1px solid var(--border-strong)',
            padding: '8px',
            minWidth: '260px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.4)'
          }}
        >
          <table style={{ width: '100%' }}>
            <thead>
              <tr>
                <th style={{ padding: '2px 6px' }}>Piece</th>
                <th style={{ padding: '2px 6px' }}>Qty</th>
                <th style={{ padding: '2px 6px' }}>Price</th>
                <th style={{ padding: '2px 6px' }}>Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {breakdown.map((item) => (
                <tr key={item.item_id}>
                  <td style={{ padding: '2px 6px' }}>{item.name}</td>
                  <td className="num" style={{ padding: '2px 6px' }}>{item.qty.toLocaleString()}</td>
                  <td className="num" style={{ padding: '2px 6px' }}>{item.price.toLocaleString()}</td>
                  <td className="num" style={{ padding: '2px 6px' }}>{item.subtotal.toLocaleString()}</td>
                </tr>
              ))}
              <tr style={{ borderTop: '1px solid var(--border-strong)' }}>
                <td style={{ padding: '4px 6px', fontWeight: 600 }}>Total</td>
                <td className="num" style={{ padding: '4px 6px', fontWeight: 600 }}>{breakdown.reduce((sum, item) => sum + item.qty, 0).toLocaleString()}</td>
                <td />
                <td className="num" style={{ padding: '4px 6px', fontWeight: 600 }}>
                  {breakdown.reduce((sum, item) => sum + item.subtotal, 0).toLocaleString()}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </td>
  );
}

// The Salvage page's own columns (rows are characters).
const SALVAGE_COLUMN_DEFS = [
  { key: 'character', label: 'Character', locked: true, cell: (r) => <>{r.character_name}<WorldAfter world={r.world} /><TrendDetailLink kind="character" id={r.cid} name={r.character_name} /></>, sort: (r) => r.character_name },
  { key: 'standard', label: 'Standard Salvage', td: (r) => <SalvageBreakdownCell total={r.standard_total} breakdown={r.standard_breakdown} />, sort: (r) => r.standard_total },
  { key: 'extravagant', label: 'Extravagant Salvage', td: (r) => <SalvageBreakdownCell total={r.extravagant_total} breakdown={r.extravagant_breakdown} />, sort: (r) => r.extravagant_total },
  { key: 'value', label: 'Value', td: (r) => <td className="num"><GilText gil={r.calculated_gil} /></td>, sort: (r) => Number(r.calculated_gil) }
];
// Master-list columns the Salvage page already has of its own.
const SALVAGE_DUPLICATE_EXTRAS = ['x_world'];

function SalvageView({ refreshKey }) {
  const [rows, setRows] = useState(null);
  const [back, setBack] = useState(null);
  const loadedAt = useLoadedAt(rows);
  const [error, setError] = useState(null);
  const [groupByAccountEnabled, setGroupByAccountEnabled] = useState(true);

  const salvageSort = useColumnSort();
  const salvageCols = useTableColumns({
    tableKey: 'salvage',
    ownDefs: SALVAGE_COLUMN_DEFS,
    subject: 'character',
    excludeExtras: SALVAGE_DUPLICATE_EXTRAS,
    rows,
    idOf: (r) => r.cid,
    refreshKey
  });
  const salvageSortOnClick = (col) => salvageSort.handleSortClick(col, groupByAccountEnabled, setGroupByAccountEnabled);

  useEffect(() => {
    window.api.getSalvage().then((result) => {
      if (result.success) {
        setRows(sortRows(result.rows));
        setBack(result.broughtBack || null);
        setError(null);
      } else {
        setError(result.error);
      }
    });
  }, [refreshKey]);

  // The Filter box, as the plugin's: character, world and account. The total is the characters shown.
  const [salvageFilter, setSalvageFilter] = usePageFilter('salvage');

  if (error && rows === null) return <div className="error">Failed to load: {error}</div>;
  if (rows === null) return <div className="status">Loading...</div>;

  const shown = salvageCols.rows.filter((r) => matchesFilter(salvageFilter, r.character_name, r.world, r.account_label));
  const fleetTotal = shown.reduce((sum, r) => sum + Number(r.calculated_gil), 0);
  const shownStandard = shown.reduce((sum, r) => sum + Number(r.standard_total), 0);
  const shownExtravagant = shown.reduce((sum, r) => sum + Number(r.extravagant_total), 0);

  const table = (rowsToShow) => (
    <table>
      <thead>
        <tr><ColumnHeadCells cols={salvageCols} sortColumn={salvageSort.sortColumn} sortDirection={salvageSort.sortDirection} onSortClick={salvageSortOnClick} /></tr>
      </thead>
      <tbody>
        {rowsToShow.map((r) => (
          <tr key={r.cid}><ColumnBodyCells cols={salvageCols} row={r} /></tr>
        ))}
      </tbody>
    </table>
  );

  const salvageSorted = salvageSort.sortColumn
    ? applyColumnSort(shown, salvageSort.sortColumn, salvageSort.sortDirection, salvageCols.accessors)
    : shown;

  return (
    <div>
      {error && <div className="error">Could not update: {error}. Showing what was loaded before.</div>}
      <div className="controls">
        {!salvageSort.sortColumn && (
          <label>
            <input
              type="checkbox"
              checked={groupByAccountEnabled}
              onChange={(e) => setGroupByAccountEnabled(e.target.checked)}
            />
            {' '}Group by account
          </label>
        )}
        {salvageSort.sortColumn && (
          <button title={RESET_SORT_HOVER} onClick={() => salvageSort.resetSort(setGroupByAccountEnabled)}>Reset Sorting</button>
        )}
        <span style={{ marginLeft: '16px' }}><ColumnPicker cols={salvageCols} /></span>
        <FilterBox page="salvage" value={salvageFilter} onChange={setSalvageFilter} />
      </div>
      <UpdatedLine at={loadedAt} />

      <h2 data-export-skip style={{ padding: '8px 24px' }}>Fleet-Wide Salvage Total: <span className="gil">{fleetTotal.toLocaleString()} gil</span>{shown.length < rows.length ? <span className="dim"> (the characters shown)</span> : null}</h2>
      <div style={{ padding: '0 24px 6px' }}><BroughtBackLine back={back} full /><BroughtBackAccounts back={back} /></div>
      <div className="salvage-counts" style={{ padding: '0 24px' }}>{shownStandard.toLocaleString()} standard, {shownExtravagant.toLocaleString()} extravagant</div>
      <div className="dim" style={{ padding: '0 24px 8px' }}>Salvage in bags, retainers and saddlebags, and in the FC chest (counted on one member), at the fixed salvage prices.</div>

      <TrendCard title="Salvage value, whole fleet (gil)" metricKey="salvage_value" collapsible storageKey="trendCard:salvage" refreshKey={refreshKey} />

      {rows.length === 0 && <div className="status">No salvage held.</div>}
      {rows.length > 0 && shown.length === 0 && <div className="status">Nothing matches.</div>}

      {shown.length > 0 && salvageSort.sortColumn && table(salvageSorted)}

      {shown.length > 0 && !salvageSort.sortColumn && groupByAccountEnabled &&
        groupByAccount(shown).map((group) => (
          <div key={group.label} className="account-group">
            <h2>{group.label} <span className="count">· {group.rows.length} {group.rows.length === 1 ? 'character' : 'characters'}</span></h2>
            {table(group.rows)}
          </div>
        ))}

      {shown.length > 0 && !salvageSort.sortColumn && !groupByAccountEnabled && table(shown)}
    </div>
  );
}
