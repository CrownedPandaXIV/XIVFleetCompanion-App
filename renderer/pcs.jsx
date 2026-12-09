// PCs page: every PC running the plugin (0.10.0 and later, with database version 8), what it found and could not
// see at its last sync, and its last "Check what I can see" result (ipc/details.js).

// How long ago, as the plugin writes it ("5m ago"; app.jsx formatAge).
const pcAgo = (at) => {
  if (!at) return 'never';
  const s = Math.max(0, (Date.now() - new Date(at).getTime()) / 1000);
  if (s < 60) return `${Math.floor(s)}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 48 * 3600) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)} days ago`;
};
const pcYes = (value) => (value ? 'Yes' : value === false ? 'No' : '—');
// Yes in green; No in amber when it's needed ('warn'), dim when it's optional; unknown dim (as the plugin's PCs page).
const pcYesClass = (value, noTone = 'dim') => (value ? 'tone-good' : value === false ? (noTone === 'warn' ? 'tone-warn' : 'dim') : 'dim');

// Compares "0.10.0"-style versions.
function pcVersionCompare(a, b) {
  const pa = String(a || '0').split('.').map(Number);
  const pb = String(b || '0').split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
}

function PcProblemsCell({ problems }) {
  const list = problems || [];
  return (
    <td className="pcs-problems">
      {list.length === 0 ? <span className="tone-good">Nothing</span> : (
        <details>
          <summary className="tone-warn">{list.length} thing{list.length === 1 ? '' : 's'}</summary>
          <ul>{list.map((text) => <li key={text}>{text}</li>)}</ul>
        </details>
      )}
    </td>
  );
}

// ctx.newest: the newest plugin version any PC runs; ctx.minVersion: the oldest this app works fully with.
// "12 (2 left out) (3 left to another PC or account)": the characters a setup synced, those unticked in its settings, and
// those it left to the setup they last logged in on (plugin 1.0.2).
const pcCharacters = (p) => `${p.characters_synced ?? '—'}${p.characters_left_out ? ` (${p.characters_left_out} left out)` : ''}${p.characters_elsewhere ? ` (${p.characters_elsewhere} left to another PC or account)` : ''}`;

// Its last sync; a PC that has never synced but reads says so.
const pcLastSync = (p) => (!p.last_sync_at && p.last_read_at ? `Only reads (seen ${pcAgo(p.last_read_at)})` : pcAgo(p.last_sync_at));

const PC_COLUMN_DEFS = [
  {
    key: 'pc', label: 'PC', locked: true, sort: (p) => p.pc_name,
    td: (p, ctx) => (
      <td>
        {p.pc_name}
        <RemoveButton what={`${p.pc_name}${p.account_label ? ` (${p.account_label})` : ''}`} title="Remove this PC from the list (a PC no longer used, or renamed)"
          onRemove={() => ctx.onRemove(p)}>
          <p>This removes the PC's row and its last "Check what I can see" result. Characters and their data stay.</p>
          <p>If the plugin still runs there, the PC comes back at its next sync.</p>
        </RemoveButton>
      </td>
    ),
  },
  { key: 'account', label: 'Account', cell: (p) => p.account_label || '—', sort: (p) => p.account_label },
  {
    key: 'plugin', label: 'Plugin',
    td: (p, ctx) => {
      const tooOld = pcVersionCompare(p.plugin_version, ctx.minVersion) < 0;
      const old = pcVersionCompare(p.plugin_version, ctx.newest) < 0;
      const title = tooOld ? `Too old for this app: update the plugin to ${ctx.minVersion} or newer` : old ? `Older than ${ctx.newest} on another PC` : '';
      return <td className={tooOld ? 'supply-danger' : old ? 'supply-warn' : ''} title={title}>{p.plugin_version || '—'}{tooOld ? ' (update)' : ''}</td>;
    },
    sort: (p) => String(p.plugin_version || '').split('.').map((n) => n.padStart(5, '0')).join('.'),
  },
  {
    key: 'last_sync', label: 'Last sync', sort: (p) => (p.last_sync_at ? -Date.parse(p.last_sync_at) : null),
    cell: (p) => pcLastSync(p),
    // A PC whose plugin only reads (it syncs no characters) checks in too (plugin 2.0).
    td: (p) => <td title={p.last_read_at ? `Its plugin last read the database ${pcAgo(p.last_read_at)}.` : undefined}>{pcLastSync(p)}</td>,
  },
  { key: 'characters', label: 'Characters', sort: (p) => p.characters_synced,
    cell: (p) => pcCharacters(p),
    td: (p) => (
      <td title={p.characters_elsewhere
        ? `${p.characters_elsewhere} of the characters its AutoRetainer knows last played on another PC or account, so that one syncs them (the Roster's Synced by column says which).`
        : undefined}>
        {pcCharacters(p)}
      </td>
    ) },
  {
    key: 'autoretainer', label: 'AutoRetainer',
    td: (p) => <td className={pcYesClass(p.autoretainer_ready, 'warn')} title="AutoRetainer running (needed: nothing syncs without it)">{pcYes(p.autoretainer_ready)}</td>,
    sort: (p) => pcYes(p.autoretainer_ready),
  },
  { key: 'allagan', label: 'Allagan Tools', td: (p) => <td className={pcYesClass(p.allagantools_ready, 'warn')} title="Allagan Tools running (bags, retainers' items, FC chests and listings)">{pcYes(p.allagantools_ready)}</td>, sort: (p) => pcYes(p.allagantools_ready) },
  { key: 'fctracker', label: 'FC Tracker', td: (p) => <td className={pcYesClass(p.fctracker_found)} title="FC Tracker running in that game (optional: Free Company house details).">{pcYes(p.fctracker_found)}</td>, sort: (p) => pcYes(p.fctracker_found) },
  { key: 'subtracker', label: 'Submarine Tracker', td: (p) => <td className={pcYesClass(p.submarinetracker_found)} title="Submarine Tracker running in that game (loot per voyage; only needed with subs).">{pcYes(p.submarinetracker_found)}</td>, sort: (p) => pcYes(p.submarinetracker_found) },
  {
    key: 'ventures', label: 'Venture Log',
    td: (p) => <td className={pcYesClass(p.venture_stats_found)} title="AutoRetainer's venture statistics files found: what each retainer's ventures brought back, for venture income (only with retainers)">{pcYes(p.venture_stats_found)}</td>,
    sort: (p) => pcYes(p.venture_stats_found),
  },
  { key: 'problems', label: 'Could not see', td: (p) => <PcProblemsCell problems={p.problems} />, sort: (p) => (p.problems || []).length },
];

function PcsView({ refreshKey }) {
  const pcSort = useColumnSort();
  const pcCols = useTableColumns({ tableKey: 'pcs', ownDefs: PC_COLUMN_DEFS, rows: null, idOf: () => null });
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const [removeError, setRemoveError] = useState(null);
  const load = () => window.api.getPcs().then((result) => {
    if (result.success) { setData(result); setError(null); } else setError(result.error);
  });

  useEffect(() => { load(); }, [refreshKey]);

  // A PC no longer used (or renamed) stays listed until removed here.
  const removePc = async (p) => {
    const result = await window.api.removePc(p.pc_name, p.account_label);
    if (!result.success) { setRemoveError(result.error); return false; }
    setRemoveError(null);
    await load();
    return true;
  };

  if (error && data === null) return <div className="error">Failed to load: {error}</div>;
  if (data === null) return <div className="status">Loading...</div>;
  if (data.missing) {
    return (
      <div className="supplies-note pcs-missing" style={{ paddingTop: '16px' }}>
        The database isn't up to date for this page yet. The app updates it when it connects; if it couldn't, the banner at the top says why.
        Each PC then reports here at its next sync.
      </div>
    );
  }
  const newest = data.pcs.reduce((v, p) => (pcVersionCompare(p.plugin_version, v) > 0 ? p.plugin_version : v), '0');
  const minVersion = data.minPluginVersion || '0';
  const tooOld = data.pcs.filter((p) => pcVersionCompare(p.plugin_version, minVersion) < 0);

  return (
    <div className="pcs">
      {error && <div className="error">Could not update: {error}. Showing what was loaded before.</div>}
      <div className="supplies-note" style={{ paddingTop: '12px' }}>
        Each PC running the plugin, per account label, as of its last sync. The plugin's "Check what I can see" (/xivfleet check)
        on a PC also shows its result here. A PC no longer used can be removed with the × beside its name.
      </div>
      {removeError && <div className="error">Could not remove the PC: {removeError}</div>}
      <SharedSyncWarning characters={data.sharedSync} />
      <NoLabelNote setups={data.pcs.filter((p) => !p.account_label).length} />
      <NotSyncedAnywhereNote characters={data.ownerSkips} />
      {data.moved && data.moved.waiting.length > 0 && (
        <div className="pcs-update-plugin pcs-moved" role="status">
          <strong>The database moved here from {data.moved.from} {pcAgo(data.moved.at)}.</strong> Still to switch over:
          {' '}{data.moved.waiting.join(', ')}. Each switches by itself at its next sync, while {data.moved.from} is still on. A PC
          that's no longer used can be removed with the × beside its name.
        </div>
      )}
      {data.moved && data.moved.waiting.length === 0 && (Date.now() - new Date(data.moved.at).getTime()) < 14 * 24 * 60 * 60 * 1000 && (
        <div className="supplies-note pcs-moved-done" style={{ paddingTop: '8px' }}>
          The database moved here from {data.moved.from} {pcAgo(data.moved.at)}, and every PC has switched over. The old copy on
          {' '}{data.moved.from} isn't used any more; you can remove it there (Settings → Database → Leftovers from moving the database).
        </div>
      )}
      {tooOld.length > 0 && (
        <div className="pcs-update-plugin" role="status">
          <strong>Update the plugin on {tooOld.map((p) => `${p.pc_name}${p.account_label ? ` (${p.account_label})` : ''}`).join(', ')}.</strong>
          {' '}Fleet Companion needs plugin {data.minPluginVersion} or newer; some columns stay empty until then. In the game:
          type /xlplugins, open Installed Plugins, and update XIV Fleet Companion.
        </div>
      )}
      {data.pcs.length === 0 && <div className="status">No PC has reported yet. Each one appears here at its next sync.</div>}
      {data.pcs.length > 0 && (
        <React.Fragment>
          <div className="controls"><ColumnPicker cols={pcCols} /></div>
          <ColumnTable cols={pcCols} sort={pcSort} rows={data.pcs} rowKey={(p) => `${p.pc_name}|${p.account_label}`} className="pcs-table" ctx={{ newest, minVersion, onRemove: removePc }} />
        </React.Fragment>
      )}

      {data.pcs.filter((p) => p.check_text).map((p) => (
        <details key={`check|${p.pc_name}|${p.account_label}`} className="account-group pcs-check">
          <summary>
            Check what I can see: {p.pc_name}{p.account_label ? ` (${p.account_label})` : ''}, {pcAgo(p.check_at)},
            {' '}{p.check_to_fix ? `${p.check_to_fix} thing${p.check_to_fix === 1 ? '' : 's'} to fix` : 'nothing to fix'}
          </summary>
          <pre>{p.check_text}</pre>
        </details>
      ))}

      {data.unreported.length > 0 && (
        <div className="warning pcs-unreported">
          No PC has reported for: {data.unreported.map((a) => `${a.account_label || 'no account label'} (${a.characters} character${a.characters === 1 ? '' : 's'}, last synced ${pcAgo(a.last_synced_at)})`).join(', ')}.
          {data.unreported.length === 1 ? 'Its PC runs a plugin older than 0.10.0.' : 'Their PCs run a plugin older than 0.10.0.'}
        </div>
      )}
    </div>
  );
}
