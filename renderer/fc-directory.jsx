// Free Companies page: every Free Company with its members and house.

function HouseCell({ row }) {
  const [hovering, setHovering] = useState(false);
  const showTooltip = !row.has_house && !!row.eligible_at;

  return (
    <td
      style={{ position: 'relative', cursor: showTooltip ? 'help' : 'default' }}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
    >
      {row.has_house
        ? <span className="address">{formatHouse(row)}</span>
        : <span className={row.eligibility === 'Eligible' ? 'tone-good' : row.eligibility ? undefined : 'dim'}>{row.eligibility || '—'}</span>}
      {hovering && showTooltip && (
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
          <div style={{ padding: '2px 6px', whiteSpace: 'nowrap' }}>
            {whenText(row.eligible_at)}
          </div>
        </div>
      )}
    </td>
  );
}

// The Free Companies page's own columns. Anything else (members' totals, the FC chest, ...) comes from the master list.
const FC_COLUMN_DEFS = [
  { key: 'fcName', label: 'FC name', locked: true, cell: (r) => <>{r.fc_name ? <span className="fc-name">{r.fc_name}</span> : <span className="dim">—</span>}<WorldAfter world={r.fc_world} />{r.fc_id && <TrendDetailLink kind="fc" id={r.fc_id} name={r.fc_name || 'Free Company'} />}</>, sort: (r) => r.fc_name },
  { key: 'leader', label: 'Leader', cell: (r) => r.fc_master || '—', sort: (r) => r.fc_master },
  { key: 'points', label: 'FC points', td: (r) => <td className="num fc-points">{typeof r.fc_points === 'number' ? r.fc_points.toLocaleString() : '—'}</td>, sort: (r) => (typeof r.fc_points === 'number' ? r.fc_points : null) },
  { key: 'members', label: 'Members', td: (r) => <td className="num">{typeof r.total_members === 'number' ? r.total_members : '—'}</td>, sort: (r) => (typeof r.total_members === 'number' ? r.total_members : null) },
  { key: 'house', label: 'House', td: (r) => <HouseCell row={r} />, sort: (r) => (r.has_house ? 1 : 0) },
  // Unknown dates sort as the oldest, since they are the ones to check.
  { key: 'lastEntered', label: 'Last entered', cell: (r) => <HouseAge row={r} />, sort: (r) => (!r.has_house ? null : (r.house_days ?? 9999)) }
];
// Master-list columns the Free Companies page already has of its own: none (the "Rank" and "Account" ones are new here).
const FC_DUPLICATE_EXTRAS = [];

function FCDirectoryView({ refreshKey }) {
  const [rows, setRows] = useState(null);
  const loadedAt = useLoadedAt(rows);
  const [error, setError] = useState(null);
  const [groupByAccountEnabled, setGroupByAccountEnabled] = useState(true);

  const fcCols = useTableColumns({
    tableKey: 'fcDirectory',
    ownDefs: FC_COLUMN_DEFS,
    subject: 'fc',
    excludeExtras: FC_DUPLICATE_EXTRAS,
    rows,
    idOf: (r) => r.fc_id,
    refreshKey
  });
  const fcSort = useColumnSort();
  const fcSortOnClick = (col) => fcSort.handleSortClick(col, groupByAccountEnabled, setGroupByAccountEnabled);

  useEffect(() => {
    window.api.getFcDirectory().then((result) => {
      if (result.success) {
        setRows(result.rows);
        setError(null);
      } else {
        setError(result.error);
      }
    });
  }, [refreshKey]);

  // The Filter box, as the plugin's: name, leader, account, house and world.
  const [fcsFilter, setFcsFilter] = usePageFilter('fcs');

  if (error && rows === null) return <div className="error">Failed to load: {error}</div>;
  if (rows === null) return <div className="status">Loading...</div>;

  const shownRows = fcCols.rows.filter((r) => matchesFilter(fcsFilter, r.fc_name, r.fc_master, r.account_label, r.has_house ? formatHouse(r) : null, r.fc_world));
  const table = (rowsToShow) => (
    <table>
      <thead>
        <tr><ColumnHeadCells cols={fcCols} sortColumn={fcSort.sortColumn} sortDirection={fcSort.sortDirection} onSortClick={fcSortOnClick} /></tr>
      </thead>
      <tbody>
        {rowsToShow.map((r) => (
          <tr key={r.fc_id}><ColumnBodyCells cols={fcCols} row={r} /></tr>
        ))}
      </tbody>
    </table>
  );

  const fcSorted = applyColumnSort(shownRows, fcSort.sortColumn, fcSort.sortDirection, fcCols.accessors);

  return (
    <div className="fc-directory-view">
      {error && <div className="error">Could not update: {error}. Showing what was loaded before.</div>}
      <div className="controls">
        {!fcSort.sortColumn && (
          <label>
            <input
              type="checkbox"
              checked={groupByAccountEnabled}
              onChange={(e) => setGroupByAccountEnabled(e.target.checked)}
            />
            {' '}Group by account
          </label>
        )}
        {fcSort.sortColumn && (
          <button title={RESET_SORT_HOVER} onClick={() => fcSort.resetSort(setGroupByAccountEnabled)}>Reset Sorting</button>
        )}
        <span style={{ marginLeft: '16px' }}><ColumnPicker cols={fcCols} /></span>
        <FilterBox page="fcs" value={fcsFilter} onChange={setFcsFilter} />
      </div>
      <UpdatedLine at={loadedAt} />

      <TrendCard title="FC points, all Free Companies (total)" metricKey="fc_points" collapsible storageKey="trendCard:fcPoints" refreshKey={refreshKey} />

      {rows.length === 0 && <div className="status">No Free Companies yet. They appear once FC Tracker has seen them on a PC running the plugin.</div>}
      {rows.length > 0 && shownRows.length === 0 && <div className="status">Nothing matches.</div>}

      {shownRows.length > 0 && fcSort.sortColumn && table(fcSorted)}

      {shownRows.length > 0 && !fcSort.sortColumn && groupByAccountEnabled &&
        groupByAccount(shownRows).map((group) => (
          <div key={group.label} className="account-group">
            <h1 style={{ fontSize: '17px', padding: '16px 24px 4px' }}>{group.label} <span className="count">· {group.rows.length} Free Compan{group.rows.length === 1 ? 'y' : 'ies'}</span></h1>
            {table(group.rows)}
          </div>
        ))}

      {shownRows.length > 0 && !fcSort.sortColumn && !groupByAccountEnabled && table(shownRows)}
    </div>
  );
}
