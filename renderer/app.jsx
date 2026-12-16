// The app window: the sidebar, the header's plugin data note, and the tab that is showing.

// Central list of every view in the sidebar.
// The pages, in sidebar order, by group (the same groups as the plugin's sidebar).
// helper: also shown in the Database Helper (this PC shows only the database tools); helperOnly: only there.
const VIEWS = [
  { key: 'helper', icon: 'house', label: 'Home', title: 'Database Helper', group: 'Database Helper', helper: true, helperOnly: true },
  { key: 'summary', icon: 'clipboard-list', label: 'Summary', group: 'Overview' },
  { key: 'trends', icon: 'chart-line', label: 'Trends', group: 'Overview' },
  { key: 'subs', icon: 'ship', label: 'Subs', group: 'Submarines' },
  { key: 'routeOpt', icon: 'route', label: 'Route Optimization', group: 'Submarines' },
  { key: 'parts', icon: 'wrench', label: 'Parts', group: 'Submarines' },
  { key: 'supplies', icon: 'gas-pump', label: 'Supplies', group: 'Submarines' },
  { key: 'salvage', icon: 'recycle', label: 'Salvage', group: 'Submarines' },
  { key: 'planner', icon: 'calculator', label: 'Voyage Planner', group: 'Sub Calculator' },
  { key: 'routeFinder', icon: 'route', label: 'Route Finder', group: 'Sub Calculator' },
  { key: 'buildFinder', icon: 'magnifying-glass', label: 'Build Finder', group: 'Sub Calculator' },
  { key: 'compare', icon: 'table-columns', label: 'Compare Builds', group: 'Sub Calculator' },
  { key: 'levelling', icon: 'chart-line', label: 'Levelling Plan', group: 'Sub Calculator' },
  { key: 'roster', icon: 'users', label: 'Character Roster', group: 'Characters' },
  { key: 'retainers', icon: 'user-tie', label: 'Retainers', group: 'Characters' },
  { key: 'fcDirectory', icon: 'house', label: 'Free Companies', group: 'Characters' },
  { key: 'inventory', icon: 'box-open', label: 'Inventory', group: 'Characters' },
  { key: 'income', icon: 'coins', label: 'Income', group: 'Gil' },
  { key: 'market', icon: 'store', label: 'Gil & Market', group: 'Gil' },
  { key: 'pcs', icon: 'desktop', label: 'PCs', group: 'System', helper: true },
];

// What each page's sidebar line says beside it, as the plugin's sidebar: a count in green (something done) or amber
// (something to look at), and a hover. Pages with no count have a hover saying what they are.
const SIDEBAR_HOVERS = {
  trends: 'Gil, supplies, FC points and salvage over time',
  routeOpt: "Subs not on Fight Club's best route for their rank",
  parts: "What each sub's next build needs",
  salvage: 'The salvage each character holds',
  planner: 'Try a build and a route: stats, voyage, loot, gil and wear',
  routeFinder: 'The best routes for a build, and what your Free Company can explore next',
  buildFinder: 'The builds that get what you want from chosen sectors',
  compare: 'Up to three builds side by side, on one route or each on its best',
  levelling: "A sub's routes and time from its rank to a target rank",
  inventory: 'What the fleet holds, and Where is it?',
  income: 'Real income from the subs, and venture rewards',
  market: 'Gil per account, and listings unsold for a while',
};

// The counts behind the sidebar, loaded with every refresh (the subs back follow the clock). off: nothing to load
// (the Database Helper).
function useSidebarBadges({ refreshKey, uses, off }) {
  const [data, setData] = useState({});
  useEffect(() => {
    if (off) { setData({}); return undefined; }
    let live = true;
    const put = (key, value) => live && setData((d) => ({ ...d, [key]: value }));
    const ok = (r) => r && r.success;
    window.api.getNeedsAttention().then((r) => put('alerts', ok(r) ? r.alerts : null)).catch(() => {});
    if (uses.subs) {
      window.api.getSubmarines().then((r) => put('subs', ok(r) ? r.rows : null)).catch(() => {});
      window.api.getPartsNeeded().then((r) => put('parts', ok(r) ? r.rows : null)).catch(() => {});
      window.api.getFleetWarnings().then((r) => put('notSynced', ok(r) ? (r.notSynced || []) : null)).catch(() => {});
    }
    if (uses.retainers) window.api.getRetainerSummary().then((r) => put('retainers', ok(r) ? r : null)).catch(() => {});
    window.api.getMarket().then((r) => put('market', ok(r) ? r.market : null)).catch(() => {});
    return () => { live = false; };
  }, [refreshKey, uses.subs, uses.retainers, off]);

  const times = uses.subs && data.subs ? data.subs.map((x) => Number(x.return_time) || 0) : [];
  const now = React.useSyncExternalStore(times.length ? subscribeSubsClock : noSubscription, () => Math.max(Math.floor(Date.now() / 1000), subsClock.now));
  if (off) return {};

  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const alerts = data.alerts || [];
  const kinds = (...k) => alerts.filter((a) => k.includes(a.kind));
  const back = times.filter((t) => t > 0 && t <= now).length;
  // As the Summary: characters no longer synced are left out of the subs ready for new parts.
  const notSyncedCids = new Set((data.notSynced || []).map((c) => String(c.cid)));
  const ready = uses.subs && data.parts && data.notSynced ? subsReadyForParts(data.parts).filter((s) => !notSyncedCids.has(String(s.cid))) : [];
  const toSwitch = uses.subs && data.subs ? computeSuboptimalSubs(data.subs).length : 0;
  const low = new Set(kinds('low_ceruleum', 'low_repair_kits').map((a) => a.subject)).size;
  const notSynced = kinds('not_synced').length;
  const houses = kinds('house').length;
  const setups = kinds('autoretainer').length;
  const done = data.retainers ? data.retainers.ready : 0;
  const undercut = data.market && data.market.live && !data.market.live.error && data.market.live.undercut ? data.market.live.undercut.length : 0;
  const attention = back + alerts.length + ready.length;
  const badge = (count, text, tone, hover) => (count > 0 ? { text, tone, hover } : null);
  return {
    summary: attention > 0
      ? { text: String(attention), tone: 'tone-warn', hover: `${attention} thing${attention === 1 ? '' : 's'} need${attention === 1 ? 's' : ''} attention` }
      : { hover: 'Nothing needs you' },
    subs: badge(back, `${back} back`, 'tone-good', `${back} back and waiting`),
    routeOpt: badge(toSwitch, `${toSwitch} to switch`, 'tone-warn',
      `${toSwitch} sub${toSwitch === 1 ? " isn't" : "s aren't"} on the best route for ${toSwitch === 1 ? 'its' : 'their'} rank`),
    parts: badge(ready.length, `${ready.length} ready`, 'tone-good', readyCountText(ready)),
    supplies: badge(low, `${low} low`, 'tone-warn', `${plural(low, 'character', 'characters')} low`),
    roster: badge(notSynced, `${notSynced} not synced`, 'tone-warn', `${plural(notSynced, 'character', 'characters')} no longer synced`),
    retainers: badge(done, `${done} done`, 'tone-good', `${plural(done, 'venture', 'ventures')} done`),
    fcDirectory: badge(houses, plural(houses, 'house', 'houses'), 'tone-warn', `${plural(houses, 'house', 'houses')} not entered for a while`),
    market: badge(undercut, `${undercut} undercut`, 'tone-warn', `${undercut} listing${undercut === 1 ? ' is' : 's are'} undercut on its world`),
    pcs: badge(setups, String(setups), 'tone-warn', `${plural(setups, 'game', 'games')} without AutoRetainer running`),
  };
}

// hidden: the views left out for what the player does not run (Settings → What do you run?). badges: each page's
// count and hover (useSidebarBadges).
// This PC's sync, as the foot of the plugin's sidebar: when this PC's games last synced (null: not loaded, or nothing
// to load in the Database Helper).
function useThisPcSync({ refreshKey, off }) {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    if (off) { setRows(null); return undefined; }
    let live = true;
    window.api.getThisPcSync().then((r) => { if (live) setRows(r && r.success && !r.missing ? r.rows : null); }).catch(() => {});
    return () => { live = false; };
  }, [refreshKey, off]);
  return rows;
}

// The sidebar's foot: "Synced 5m ago" (", partly" when a game here couldn't see everything), or "Not synced yet".
// Folded: the sync icon, coloured. The plugin also knows when its own sync failed or is turned off; the app only
// sees what this PC's games wrote.
function SidebarSync({ rows, folded }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  if (!rows) return null;
  const times = rows.map((r) => (r.last_sync_at ? new Date(r.last_sync_at).getTime() : 0)).filter((t) => t > 0);
  const last = times.length ? Math.max(...times) : null;
  const problems = [...new Set(rows.flatMap((r) => r.problems || []))];
  const elsewhere = rows.reduce((n, r) => n + (Number(r.characters_elsewhere) || 0), 0);
  const line = last ? `Synced ${formatAge(now - last)}${problems.length ? ', partly' : ''}` : 'Not synced yet';
  const tone = problems.length ? 'tone-warn' : last ? 'tone-good' : 'dim';
  const hover = (last ? `This PC last synced ${whenText(last)}. ${line}.` : 'No game on this PC has synced to this database yet.')
    + (problems.length ? `\n${problems.join('\n')}` : '')
    + (elsewhere > 0 ? `\n${elsewhere} character(s) are synced by another PC or account, where they last logged in.` : '');
  return (
    <div className="sidebar-sync" title={hover} data-testid="sidebar-sync">
      {folded
        ? <i className={`fa-solid fa-rotate ${tone}`} aria-label={line} />
        : <span className={problems.length ? 'tone-warn' : 'dim'}>{line}</span>}
    </div>
  );
}

function SidebarNav({ currentView, onSelect, hidden = [], badges = {}, sync = null }) {
  // Folded down to its icons, and the groups folded shut, as the plugin's sidebar; remembered on this PC.
  const [folded, setFolded] = useState(() => { try { return localStorage.getItem('sidebarFolded') === 'true'; } catch { return false; } });
  const [shut, setShut] = useState(() => { try { return JSON.parse(localStorage.getItem('sidebarShutGroups') || '[]'); } catch { return []; } });
  function fold() {
    setFolded((f) => { try { localStorage.setItem('sidebarFolded', String(!f)); } catch { /* not remembered */ } return !f; });
  }
  function toggleGroup(group) {
    setShut((list) => {
      const next = list.includes(group) ? list.filter((g) => g !== group) : [...list, group];
      try { localStorage.setItem('sidebarShutGroups', JSON.stringify(next)); } catch { /* not remembered */ }
      return next;
    });
  }
  return (
    <div className={`sidebar${folded ? ' folded' : ''}`}>
      <div className="sidebar-fold">
        <button type="button" className="sidebar-fold-button" onClick={fold} title={folded ? 'Show the sidebar' : 'Fold the sidebar down to its icons'} aria-label={folded ? 'Show the sidebar' : 'Fold the sidebar'}>
          <i className={`fa-solid ${folded ? 'fa-angles-right' : 'fa-angles-left'}`} />
        </button>
      </div>
      <img className="sidebar-submarine" src="submarine.png" alt="" />
      {[...new Set(VIEWS.map((v) => v.group))].map((group) => {
        const views = VIEWS.filter((v) => v.group === group && !hidden.includes(v.key));
        if (views.length === 0) return null;
        const open = folded || !shut.includes(group);
        return (
          <div className="sidebar-group" key={group}>
            {folded
              ? <div className="sidebar-group-line" />
              : (
                <button type="button" className="sidebar-group-title" onClick={() => toggleGroup(group)} aria-expanded={open}>
                  <span className="sidebar-group-arrow">{open ? '\u25BE' : '\u25B8'}</span><span className="sidebar-group-name">{group}</span>
                </button>
              )}
            {open && views.map((v) => {
              const badge = badges[v.key] && badges[v.key].text ? badges[v.key] : null;
              const hover = (badges[v.key] && badges[v.key].hover) || SIDEBAR_HOVERS[v.key] || null;
              return (
                <button
                  key={v.key}
                  className={`sidebar-button${currentView === v.key ? ' active' : ''}`}
                  onClick={() => onSelect(v.key)}
                  title={folded ? (hover ? `${v.label}: ${hover}` : v.label) : (hover || undefined)}
                  aria-label={folded ? v.label : undefined}
                >
                  <div>
                    <i className={`sidebar-icon fa-solid fa-${v.icon || 'circle'}${folded && badge ? ` ${badge.tone}` : ''}`} aria-hidden="true" />
                    {!folded && <span className="sidebar-label">{v.label}</span>}
                    {!folded && badge && <span className={`sidebar-badge ${badge.tone}`}> · {badge.text}</span>}
                  </div>
                </button>
              );
            })}
          </div>
        );
      })}
      <SidebarSync rows={sync} folded={folded} />
    </div>
  );
}

// The database connection (see connection-status.js). `onReconnect` runs when the database can be
// reached again after it could not, so every tab reloads.
function useConnectionStatus(onReconnect) {
  const [status, setStatus] = useState({ online: true });
  const reconnectRef = useRef(onReconnect);
  reconnectRef.current = onReconnect;

  useEffect(() => {
    let wasOnline = true;
    const apply = (next) => {
      setStatus(next);
      if (next.online && !wasOnline) reconnectRef.current();
      wasOnline = next.online;
    };
    const stop = window.api.onConnectionStatus(apply);
    window.api.getConnectionStatus().then(apply).catch(() => {});
    return stop;
  }, []);
  return status;
}

function formatClock(ms) {
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// Header dot: green while the database answers, amber with how long it has been while it does not.
function ConnectionDot({ status }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (status.online) return undefined;
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(interval);
  }, [status.online]);

  if (status.online && status.file) {
    return <span className="save-status connection-dot" title="This PC keeps its fleet in the plugin's file (Settings > Database).">Fleet file</span>;
  }
  if (status.online) {
    return <span className="save-status connection-dot" title="The database is answering.">Database</span>;
  }
  // Left out for the first minute.
  const since = status.offlineSince && now - status.offlineSince >= 60000 ? formatAge(now - status.offlineSince).replace(' ago', '') : '';
  return (
    <span className="save-status connection-dot offline" title={status.message || 'The database cannot be reached.'}>
      Database offline{since ? ` · ${since}` : ''}
    </span>
  );
}

// Shown under the header while the database cannot be reached. Every tab keeps what it last loaded.
function ConnectionBanner({ status }) {
  if (status.online) return null;
  const loaded = status.lastOkAt
    ? `Showing what was loaded at ${formatClock(status.lastOkAt)}.`
    : 'Nothing could be loaded yet.';
  const every = Math.round((status.retryEveryMs || 30000) / 1000);
  return (
    <div className="connection-banner" role="status">
      <strong>Offline{status.offlineSince ? ` since ${formatClock(status.offlineSince)}` : ''}.</strong>{' '}
      {status.message} {loaded} Trying again every {every} seconds; everything reloads when the database is back.
    </div>
  );
}

// Shown under the header once the installed app has downloaded a new version (updater.js). "Restart to update"
// first says what happens next, since the installer can take a minute to appear once the app has closed.
const UPDATE_NOTICE_MS = 4000;

function UpdateBanner() {
  const [ready, setReady] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    window.api.getUpdateReady().then((r) => { if (r) setReady(r); });
    return window.api.onUpdateReady(setReady);
  }, []);
  if (!ready) return null;
  if (busy) {
    return (
      <div className="update-banner" role="status">
        Updating to version {ready.version}. The app closes now, then the installer shows its progress. The app
        opens again by itself when it's done, which can take a minute or two.
      </div>
    );
  }
  const restart = () => {
    setBusy(true);
    setTimeout(() => window.api.installUpdate(), UPDATE_NOTICE_MS);
  };
  return (
    <div className="update-banner" role="status">
      Version {ready.version} is ready.{' '}
      <button onClick={restart}>Restart to update</button>
      <button className="update-whats-new" onClick={() => window.api.openReleaseNotes(ready.version)}>What's new</button>
      {' '}It is also installed the next time you close the app.
    </div>
  );
}

// The changelog's versions (shared/changelog.js): each version's date and its notes, bold and code kept, as text.
function ChangelogParts({ parts }) {
  return parts.map((p, i) => (p.bold ? <strong key={i}>{p.text}</strong> : p.code ? <code key={i}>{p.text}</code> : <React.Fragment key={i}>{p.text}</React.Fragment>));
}
function ChangelogVersions({ versions }) {
  return versions.map((v) => {
    const groups = [];
    for (const b of v.blocks) {
      if (b.type === 'li') {
        const last = groups[groups.length - 1];
        if (b.sub && last && last.type === 'ul' && last.items.length) last.items[last.items.length - 1].subs.push(b);
        else if (last && last.type === 'ul') last.items.push({ ...b, subs: [] });
        else groups.push({ type: 'ul', items: [{ ...b, subs: [] }] });
      } else groups.push(b);
    }
    return (
      <div key={v.version} className="changelog-version">
        <h4>Version {v.version}{v.date && /^\d{4}-\d{2}-\d{2}$/.test(v.date) ? <span className="changelog-date"> · {v.date}</span> : null}</h4>
        {groups.map((g, i) => (g.type === 'ul' ? (
          <ul key={i}>
            {g.items.map((item, j) => (
              <li key={j}>
                <ChangelogParts parts={item.parts} />
                {item.subs.length > 0 && <ul>{item.subs.map((sub, k) => <li key={k}><ChangelogParts parts={sub.parts} /></li>)}</ul>}
              </li>
            ))}
          </ul>
        ) : <p key={i}><ChangelogParts parts={g.parts} /></p>))}
      </div>
    );
  });
}

// Shown once after the app has updated (ipc/updates.js): what changed in each version since this PC last ran
// one, until "Got it". A new install shows nothing.
function WhatsNewBox() {
  const [news, setNews] = useState(null);
  useEffect(() => { window.api.getWhatsNew().then((r) => setNews(r && r.versions.length ? r : null)); }, []);
  if (!news) return null;
  const dismiss = () => { window.api.markWhatsNewSeen(); setNews(null); };
  const several = news.versions.length > 1;
  return (
    <div className="update-banner whats-new" role="status">
      <div className="whats-new-head">
        <strong>Updated to version {news.current}.</strong>
        {' '}{several ? `What's new in the ${news.versions.length} versions since you last opened the app:` : "What's new:"}
        <button className="whats-new-done" onClick={dismiss}>Got it</button>
      </div>
      <div className="whats-new-list"><ChangelogVersions versions={news.versions} /></div>
    </div>
  );
}

// "New game data is available" (db/game-data-notice.js): asked when the window opens and every hour (GitHub itself
// at most once a day). Update now runs the same check and update as Settings > Data > Game Data, backing up the old
// game data first; Later hides it on this PC until something newer changes.
const GAME_DATA_NOTICE_EVERY_MS = 60 * 60 * 1000;

function GameDataBanner() {
  const [notice, setNotice] = useState(null);
  const [phase, setPhase] = useState('idle'); // idle | checking | updating | done
  const [message, setMessage] = useState('');
  const load = () => window.api.getGameDataNotice().then((r) => setNotice(r && r.success && r.available ? r : null)).catch(() => {});
  useEffect(() => {
    load();
    const timer = setInterval(load, GAME_DATA_NOTICE_EVERY_MS);
    return () => clearInterval(timer);
  }, []);

  const finish = (text) => { setMessage(text); setPhase('done'); load(); };
  async function update() {
    setPhase('checking');
    const checked = await window.api.checkGameData();
    if (!checked.success) return finish(`The game data couldn't be checked: ${checked.error}`);
    const changed = checked.tables.filter((t) => t.status === 'ok');
    const blocked = checked.tables.filter((t) => t.status === 'blocked');
    if (!changed.length) {
      return finish(blocked.length
        ? `The game data couldn't be downloaded (${blocked[0].reason}). Try again later, or from Settings > Data > Game Data.`
        : 'The game data is already up to date.');
    }
    setPhase('updating');
    const applied = await window.api.applyGameData({ backupFirst: true });
    if (!applied.success) return finish(`The game data couldn't be updated: ${applied.error}`);
    const updated = applied.results.filter((r) => r.status === 'updated');
    const failed = applied.results.filter((r) => r.status === 'failed').concat(blocked);
    finish(`Game data updated (${updated.length} list${updated.length === 1 ? '' : 's'})${failed.length ? `, except ${failed.length} that couldn't be (Settings > Data > Game Data says which)` : ''}.`
      + ' The old game data was backed up first; Settings > Data > Game Data can put it back.');
  }
  const later = () => { window.api.gameDataNoticeLater(notice.newest); setNotice(null); };

  if (phase === 'done') {
    return (
      <div className="update-banner game-data-banner" role="status">
        {message} <button onClick={() => { setPhase('idle'); setMessage(''); }}>Close</button>
      </div>
    );
  }
  if (phase === 'checking' || phase === 'updating') {
    return (
      <div className="update-banner game-data-banner" role="status">
        {phase === 'checking' ? 'Downloading the new game data to see what changed...' : 'Updating the game data...'} This takes a minute or two.
      </div>
    );
  }
  if (!notice) return null;
  return (
    <div className="update-banner game-data-banner" role="status">
      New game data is available (it changed on {new Date(notice.newest).toLocaleDateString()}, usually after a game patch).{' '}
      <button onClick={update}>Update now</button>
      <button onClick={later}>Later</button>
    </div>
  );
}

// Shown under the header when the app could not update the database (db/apply-updates.js), when it has just
// set up a new one, or when a newer copy of the app has already updated it further.
function DatabaseBanner() {
  const [status, setStatus] = useState(null);
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    window.api.getDatabaseStatus().then((s) => { if (s) setStatus(s); });
    return window.api.onDatabaseStatus(setStatus);
  }, []);
  if (!status) return null;
  if (status.move && status.move.error) {
    return (
      <div className="connection-banner move-banner" role="status">
        <strong>The database moved to {status.move.to}, but this PC can't reach it yet.</strong> {status.move.error} What's shown
        here is from before the move. The app tries again every minute.
      </div>
    );
  }
  if (!status.ok) {
    return (
      <div className="connection-banner" role="status">
        <strong>The database could not be updated.</strong> {status.message} Everything that does not need the
        update keeps working; the app tries again in a few minutes.
      </div>
    );
  }
  if (status.gameData === 'filling') {
    return (
      <div className="update-banner" role="status">
        {status.created ? 'A new database was set up. ' : ''}Filling in the game data (item names, worlds, recipes). This takes
        a minute or two; everything appears once it's done.
      </div>
    );
  }
  if (closed) return null;
  if (status.move && status.move.followed) {
    return (
      <div className="update-banner move-banner" role="status">
        The database moved to another PC ({status.move.to}), and this PC switched to it by itself.
        <button onClick={() => setClosed(true)}>Close</button>
      </div>
    );
  }
  if (status.gameData === 'filled' || status.gameData === 'partial' || status.gameData === 'failed') {
    return (
      <div className="update-banner" role="status">
        {status.gameData === 'filled' && 'The game data is filled in.'}
        {status.gameData === 'partial' && 'Most of the game data is filled in, but some of it could not be downloaded. Try again in Settings > Data > Game Data > Update.'}
        {status.gameData === 'failed' && `The game data could not be filled in (${status.gameDataProblem}). Try again in Settings > Data > Game Data > Update.`}
        <button onClick={() => setClosed(true)}>Close</button>
      </div>
    );
  }
  if (status.created) {
    return (
      <div className="update-banner" role="status">
        A new database was set up. Next, fill in the game data: Settings &gt; Data &gt; Game Data &gt; Update.
        <button onClick={() => setClosed(true)}>Close</button>
      </div>
    );
  }
  if (status.newer) {
    return (
      <div className="update-banner" role="status">
        A newer version of the app has already updated this database. Update this copy so everything shows correctly.
        <button onClick={() => setClosed(true)}>Close</button>
      </div>
    );
  }
  return null;
}

// Header note saying how old the newest plugin data is. The plugin only writes while the game is
// running, so this is information, not an error: it turns amber once an account has sent nothing
// for STALE_AFTER_MINUTES, which is when the tables on screen may no longer match the game.
const STALE_AFTER_MINUTES = 30;

// How long ago, as the plugin writes it: "12s ago", "5m ago", "3h ago", then days after 48 hours.
function formatAge(ms) {
  const s = Math.max(0, ms / 1000);
  if (s < 60) return `${Math.floor(s)}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 48 * 3600) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)} days ago`;
}

function PluginDataStatus({ refreshKey }) {
  const [accounts, setAccounts] = useState(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    window.api.getDataFreshness().then((result) => {
      if (result.success) { setAccounts(result.accounts); setFailed(false); } else setFailed(true);
    }).catch(() => setFailed(true));
  }, [refreshKey]);

  // Keeps "5m ago" current between refreshes.
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(interval);
  }, []);

  if (failed) return <span className="save-status plugin-data">Plugin data: could not check</span>;
  if (!accounts) return null;
  const known = accounts.filter((a) => a.newest);
  if (known.length === 0) return <span className="save-status plugin-data">Plugin data: none yet</span>;

  const ageOf = (a) => now - Date.parse(a.newest);
  const label = (a) => a.accountLabel || 'No account label';
  const staleMs = STALE_AFTER_MINUTES * 60000;
  const newest = Math.min(...known.map(ageOf));
  const stale = known.filter((a) => ageOf(a) >= staleMs).sort((a, b) => ageOf(b) - ageOf(a));
  const details = known.map((a) => `${label(a)}: ${formatAge(ageOf(a))} (${a.characters} characters)`).join('\n');
  const title = `Newest data the plugin wrote, per account:\n${details}\n\nThe plugin only writes while the game is running.`;

  return (
    <span className={`save-status plugin-data${stale.length ? ' stale' : ''}`} title={title}>
      Plugin data: {formatAge(newest)}
      {stale.length > 0 && stale.length < known.length && ` · ${label(stale[0])}: ${formatAge(ageOf(stale[0]))}`}
      {stale.length > 1 && stale.length < known.length && ` (+${stale.length - 1} more)`}
    </span>
  );
}

// "Synced by" is usually the same for a whole account: said once, in its band (as the plugin's).
function rosterSyncedBy(rows) {
  const by = [...new Set(rows.map(syncedBy))];
  return by.length === 1 && by[0] !== '—' ? ` · synced by ${by[0]}` : '';
}

function App() {
  const [rows, setRows] = useState(null);
  const rosterLoadedAt = useLoadedAt(rows);
  const [ownerSkips, setOwnerSkips] = useState([]);
  const [error, setError] = useState(null);
  const [groupByAccountEnabled, setGroupByAccountEnabled] = useState(true);
  // false, or which Settings tab to open on (true: the last one used).
  const [showSettings, setShowSettings] = useState(false);
  const [currentView, setCurrentView] = useState('summary');
  // What this PC shows (shared/app-mode.js): 'fleet' (the full app) or 'tools' (the Database Helper). Nothing is
  // drawn until it's known, so a Database Helper PC never starts loading the fleet's tabs.
  const [appMode, setAppMode] = useState(null);
  useEffect(() => {
    const apply = (mode) => {
      setAppMode(mode);
      setCurrentView(mode === 'tools' ? 'helper' : 'summary');
    };
    window.api.getAppMode().then((mode) => apply(typeof mode === 'string' ? mode : 'fleet'));
    return window.api.onAppModeChanged(apply);
  }, []);
  const helperMode = appMode === 'tools';
  // A new look (Settings → General → Look) redraws the page, so charts pick up its colours too.
  const [lookKey, setLookKey] = useState(0);
  useEffect(() => {
    const changed = () => setLookKey((k) => k + 1);
    window.addEventListener('look-changed', changed);
    return () => window.removeEventListener('look-changed', changed);
  }, []);
  // The setup screen opens by itself the first time, while no connection is saved, until it has been finished
  // or skipped once on this PC (a PC that only plays never saves a connection here).
  const [showSetup, setShowSetup] = useState(false);
  useEffect(() => {
    let seen = false;
    try { seen = localStorage.getItem('setupSeen') === '1'; } catch { /* not remembered */ }
    if (seen) return;
    // (Nor when this PC keeps its fleet in the plugin's file: there is nothing to set up.)
    window.api.getFleetLocation().then((where) => {
      if (where && where.success && where.location === 'file') return;
      return window.api.getPostgresConfig().then((c) => { if (!c || !c.host) setShowSetup(true); });
    }).catch(() => {});
  }, []);
  const [trendsPreset, setTrendsPreset] = useState(null);
  // "Open in Voyage Planner" on the Subs and Route Optimization pages: the sub to load, then the Voyage Planner page.
  const [plannerSub, setPlannerSub] = useState(null);
  const openInPlanner = (cid, subName) => { setPlannerSub({ cid, subName, at: Date.now() }); setCurrentView('planner'); };
  // From the Build Finder: a build and route (not one of your subs).
  const openBuildInPlanner = (build) => { setPlannerSub({ build, at: Date.now() }); setCurrentView('planner'); };
  // Sub Calculator → Compare: its builds (up to 3) and route, kept while you move between pages, so Add to compare on
  // the Build Finder and Voyage Planner lands there. addToCompare: { rank, parts, route, label, who, world, fcId }; the route is
  // taken only when Compare has none yet.
  const [compareState, setCompareState] = useState({ builds: [], route: [], mapId: null });
  const compareKeys = compareState.builds.map((b) => `${b.rank}|${b.parts.join(',')}`);
  const addToCompare = ({ route, ...build }) => setCompareState((c) => {
    if (c.builds.length >= 3 || c.builds.some((b) => `${b.rank}|${b.parts.join(',')}` === `${build.rank}|${build.parts.join(',')}`)) return c;
    return { ...c, builds: [...c.builds, build], route: c.route.length || !route || !route.length ? c.route : route.slice(0, 5) };
  });
  const compareLink = { keys: compareKeys, count: compareState.builds.length, add: addToCompare, open: () => setCurrentView('compare') };
  const [trendDetail, setTrendDetail] = useState(null);

  // Chart icons and cards elsewhere ask for a detail panel or the Trends page by event.
  useEffect(() => {
    const openDetail = (e) => setTrendDetail(e.detail);
    const openTrends = (e) => { setTrendsPreset({ ...e.detail, at: Date.now() }); setTrendDetail(null); setCurrentView('trends'); };
    window.addEventListener('open-trend-detail', openDetail);
    window.addEventListener('open-trends', openTrends);
    return () => {
      window.removeEventListener('open-trend-detail', openDetail);
      window.removeEventListener('open-trends', openTrends);
    };
  }, []);
  const [refreshKey, setRefreshKey] = useState(0);
  // Refreshing on fixed times, as the plugin's: subs and what needs attention every 30 seconds; characters, Free
  // Companies, retainers, PCs and inventory every minute; the rest every 5 minutes. Each page watches its own key
  // (the Refresh button's refreshKey plus its tier's tick); while Settings is open, it waits.
  const [ticks, setTicks] = useState({ fast: 0, lists: 0, rest: 0 });
  useEffect(() => {
    if (showSettings) return undefined;
    const bump = (tier) => setTicks((t) => ({ ...t, [tier]: t[tier] + 1 }));
    const ids = [setInterval(() => bump('fast'), 30 * 1000), setInterval(() => bump('lists'), 60 * 1000), setInterval(() => bump('rest'), 5 * 60 * 1000)];
    return () => ids.forEach(clearInterval);
  }, [showSettings]);
  const keyFor = (tier) => `${refreshKey}.${ticks[tier]}`;
  const tierOf = (view) => (view === 'subs' ? 'fast' : ['retainers', 'fcDirectory', 'pcs', 'inventory', 'roster'].includes(view) ? 'lists' : 'rest');
  const TIER_SECONDS = { fast: 30, lists: 60, rest: 300 };
  const pageKey = keyFor(tierOf(currentView));

  // What the player runs (play-style.js): { uses: { subs, retainers }, hidden: [view keys] }.
  const [playStyle, setPlayStyle] = useState({ style: 'both', uses: { subs: true, retainers: true }, hidden: [] });
  useEffect(() => {
    window.api.getPlayStyle().then((r) => { if (r && r.uses) setPlayStyle(r); }).catch(() => {});
  }, [refreshKey]);
  // The views left out: everything but the database tools in the Database Helper; otherwise the Helper's own home
  // page and what the player doesn't run.
  const hiddenViews = React.useMemo(() => (helperMode
    ? VIEWS.filter((v) => !v.helper).map((v) => v.key)
    : [...playStyle.hidden, ...VIEWS.filter((v) => v.helperOnly).map((v) => v.key)]), [helperMode, playStyle]);
  const sidebarBadges = useSidebarBadges({ refreshKey: keyFor('fast'), uses: playStyle.uses, off: !appMode || helperMode });
  // Re-checked every 30 seconds with the subs (as the plugin's line, which follows each sync).
  const thisPcSync = useThisPcSync({ refreshKey: keyFor('fast'), off: !appMode || helperMode });
  // A tab left out (after the choice changed) goes back to the first page.
  useEffect(() => {
    if (appMode && hiddenViews.includes(currentView)) setCurrentView(helperMode ? 'helper' : 'summary');
  }, [appMode, helperMode, hiddenViews, currentView]);
  // Roster columns for what the player does not run start hidden (they can still be added in Columns).
  const rosterDefs = React.useMemo(() => ROSTER_COLUMN_DEFS.map((d) => (
    (!playStyle.uses.subs && ROSTER_SUB_COLUMNS.includes(d.key)) || (!playStyle.uses.retainers && ROSTER_RETAINER_COLUMNS.includes(d.key))
      ? { ...d, default: false } : d
  )), [playStyle.uses.subs, playStyle.uses.retainers]);
  const rosterSort = useColumnSort();
  const rosterCols = useTableColumns({
    tableKey: 'roster',
    ownDefs: rosterDefs,
    subject: 'character',
    excludeExtras: ROSTER_DUPLICATE_EXTRAS,
    rows,
    idOf: (r) => r.cid,
    refreshKey
  });
  // The Filter box, as the plugin's: character, world, account and Free Company.
  const [rosterFilter, setRosterFilter] = usePageFilter('roster');
  const rosterRows = rosterCols.rows && rosterCols.rows.filter((r) => matchesFilter(rosterFilter, r.name, r.world, r.account_label, r.fc_name));

  // Only the newest roster load counts, and none that started before a drag's save finished (it would put the old
  // order back until the next refresh).
  const rosterLoad = useRef(0);
  const orderSaves = useRef({ started: 0, running: 0 });
  const fetchRoster = React.useCallback(async () => {
    const call = ++rosterLoad.current;
    const savesAtStart = orderSaves.current.started;
    const result = await window.api.getRoster();
    if (call !== rosterLoad.current || savesAtStart !== orderSaves.current.started || orderSaves.current.running > 0) return;
    if (result.success) {
      setRows(sortRows(result.rows));
      setOwnerSkips(result.ownerSkips || []);
      setError(null);
    } else {
      setError(result.error);
    }
  }, []);

  useEffect(() => {
    if (appMode === 'fleet') fetchRoster();
  }, [fetchRoster, refreshKey, ticks.lists, appMode]);

  useEffect(() => window.api.onOpenSettings(() => setShowSettings(true)), []);

  const connection = useConnectionStatus(() => setRefreshKey((k) => k + 1));

  // Removes a character (see RemoveCharacterCell) and reloads every view.
  async function handleRemoveCharacter(row) {
    const result = await runEdit(`removing ${row.name}`, () => window.api.removeCharacter(String(row.cid)));
    if (result.success) setRefreshKey((k) => k + 1);
    return result.success;
  }

  // Called after any drag-reorder, in either mode. Takes the new CID order
  // for whichever list was just reordered, merges it back into the full
  // row set (other rows keep their existing relative order), reassigns
  // sort_index sequentially across the WHOLE roster so the saved order is
  // consistent regardless of which sub-list was dragged, then persists it.
  async function handleReorder(newOrderCidsForThisList) {
    if (!rows) return;

    const reorderedSet = new Set(newOrderCidsForThisList);
    const untouched = rows.filter((r) => !reorderedSet.has(r.cid));
    const reordered = newOrderCidsForThisList.map((cid) =>
      rows.find((r) => r.cid === cid)
    );

    // Rebuild the full list: any untouched rows keep their position,
    // reordered rows are spliced back in at the same relative location
    // they occupied before, now in their new order.
    let reorderedIndex = 0;
    const merged = rows.map((r) =>
      reorderedSet.has(r.cid) ? reordered[reorderedIndex++] : r
    );

    setRows(merged);

    const fullOrderCids = merged.map((r) => r.cid);
    orderSaves.current.started++;
    orderSaves.current.running++;
    try {
      await runEdit('the Character Roster order', () => window.api.updateSortOrder(fullOrderCids));
    } finally {
      orderSaves.current.running--;
    }
    fetchRoster(); // what is saved now, and anything a load dropped meanwhile
  }

  const activeView = VIEWS.find((v) => v.key === currentView);
  const activeViewLabel = activeView ? activeView.title || activeView.label : '';

  if (!appMode) return <div className="app-shell"><div className="main-pane"><div className="status">Loading...</div></div></div>;

  return (
    <div className="app-shell">
      <SidebarNav currentView={currentView} onSelect={setCurrentView} hidden={hiddenViews} badges={sidebarBadges} sync={thisPcSync} />

      <RefreshEveryContext.Provider value={TIER_SECONDS[tierOf(currentView)]}>
      <div className="main-pane" key={lookKey}>
        <div className="header-row">
          <div>
            <h1>{activeViewLabel}</h1>
            {currentView === 'roster' && (
              <div className="subtitle">
                Each character's latest data from the plugin. Drag rows to reorder.
              </div>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <ConnectionDot status={connection} />
            <PluginDataStatus refreshKey={keyFor('fast')} />
            <button
              onClick={() => setRefreshKey((k) => k + 1)}
              title="Reload what is on screen from the database. The plugin sends new data on its own schedule."
            >
              Refresh
            </button>
            <button className="gear-button" onClick={() => setShowSettings(true)} title="Settings" aria-label="Settings">
              ⚙
            </button>
          </div>
        </div>

        <ConnectionBanner status={connection} />
        <UpdateBanner />
        <WhatsNewBox />
        <GameDataBanner />
        <DatabaseBanner />

        {showSettings && (
          <SettingsModal
            initialTab={typeof showSettings === 'string' ? showSettings : null}
            appMode={appMode}
            // Settings can change what the views show (thresholds, the house warning): reload them.
            onClose={() => { setShowSettings(false); setRefreshKey((k) => k + 1); }}
          />
        )}

        {showSetup && (
          <SetupWizard
            firstRun
            // Skipped: straight to the connection details. Finished: reload everything.
            onClose={(changed) => {
              try { localStorage.setItem('setupSeen', '1'); } catch { /* not remembered */ }
              setShowSetup(false);
              if (changed) setRefreshKey((k) => k + 1); else setShowSettings('database');
            }}
          />
        )}

        {trendDetail && (
          <TrendDetailPanel kind={trendDetail.kind} id={trendDetail.id} name={trendDetail.name} refreshKey={refreshKey} onClose={() => setTrendDetail(null)} />
        )}

        {currentView === 'roster' && (
          <div>
            {!error && rows !== null && (
              <div className="controls">
                <label>
                  <input
                    type="checkbox"
                    checked={groupByAccountEnabled}
                    onChange={(e) => setGroupByAccountEnabled(e.target.checked)}
                  />
                  {' '}Group by account
                </label>
                {rosterSort.sortColumn && (
                  <button
                    style={{ marginLeft: '16px' }}
                    title={RESET_SORT_HOVER}
                    onClick={() => rosterSort.resetSort(setGroupByAccountEnabled)}
                  >
                    Reset Sorting
                  </button>
                )}
                <span style={{ marginLeft: '16px' }}><ColumnPicker cols={rosterCols} /></span>
                <FilterBox page="roster" value={rosterFilter} onChange={setRosterFilter} />
              </div>
            )}
            <UpdatedLine at={rosterLoadedAt} />
            <EditLine />

            {!error && rows !== null && (
              <TrendCard title="Gil, whole fleet" metricKey="gil" collapsible storageKey="trendCard:rosterGil" refreshKey={refreshKey} />
            )}

            {error && <div className="error">Failed to load: {error}</div>}

            {!error && rows === null && (
              <div className="status">Loading...</div>
            )}

            {!error && rows !== null && rows.length === 0 && (
              <div className="status">No rows found.</div>
            )}
            {!error && rows !== null && rows.length > 0 && rosterRows && rosterRows.length === 0 && (
              <div className="status">Nothing matches.</div>
            )}

            {!error && rows !== null && <NoLabelNote characters={rows.filter((r) => !r.account_label).length} />}
            {!error && rows !== null && <NotSyncedAnywhereNote characters={ownerSkips} />}

            {!error && rows !== null && rows.length > 0 && groupByAccountEnabled &&
              groupByAccount(rosterRows).map((group) => (
                <div key={group.label} className="account-group">
                  <h2>{group.label} <span className="count">· {group.rows.length} character{group.rows.length === 1 ? '' : 's'}{rosterSyncedBy(group.rows)}</span></h2>
                  <RosterTable
                    rows={group.rows}
                    onReorder={handleReorder}
                    onRemove={handleRemoveCharacter}
                    cols={rosterCols}
                    dragOff={!!rosterFilter.trim()}
                    sortColumn={rosterSort.sortColumn}
                    sortDirection={rosterSort.sortDirection}
                    onSortClick={(col) => rosterSort.handleSortClick(col, groupByAccountEnabled, setGroupByAccountEnabled)}
                  />
                </div>
              ))}

            {!error && rows !== null && rows.length > 0 && !groupByAccountEnabled && (
              <RosterTable
                rows={applyColumnSort(rosterRows, rosterSort.sortColumn, rosterSort.sortDirection, rosterCols.accessors)}
                onReorder={handleReorder}
                onRemove={handleRemoveCharacter}
                cols={rosterCols}
                dragOff={!!rosterFilter.trim()}
                sortColumn={rosterSort.sortColumn}
                sortDirection={rosterSort.sortDirection}
                onSortClick={(col) => rosterSort.handleSortClick(col, groupByAccountEnabled, setGroupByAccountEnabled)}
              />
            )}
          </div>
        )}

        {currentView === 'subs' && <SubmarinesView refreshKey={pageKey} onOpenPlanner={openInPlanner} />}

        {currentView === 'parts' && <PartsView refreshKey={pageKey} />}

        {currentView === 'salvage' && <SalvageView refreshKey={pageKey} />}
        {currentView === 'routeFinder' && <RouteFinderView refreshKey={pageKey} onOpenPlanner={openBuildInPlanner} />}
        {currentView === 'buildFinder' && <BuildFinderView refreshKey={pageKey} onOpenPlanner={openBuildInPlanner} compare={compareLink} />}
        {currentView === 'planner' && <PlannerView refreshKey={pageKey} openSub={plannerSub} onOpenSubUsed={() => setPlannerSub(null)} compare={compareLink} />}
        {currentView === 'levelling' && <LevellingView refreshKey={pageKey} onOpenPlanner={openBuildInPlanner} />}
        {currentView === 'compare' && <CompareView refreshKey={pageKey} state={compareState} setState={setCompareState} onOpenPlanner={openBuildInPlanner} />}

        {currentView === 'routeOpt' && <RouteOptimizationView refreshKey={pageKey} onOpenPlanner={openInPlanner} />}

        {currentView === 'summary' && <SummaryView uses={playStyle.uses} onNavigate={setCurrentView} onOpenTrend={(metric) => { setTrendsPreset({ metric, at: Date.now() }); setCurrentView('trends'); }} refreshKey={pageKey} fastKey={keyFor('fast')} onOpenSettings={() => setShowSettings('general')} />}

        {currentView === 'inventory' && <InventoryView refreshKey={pageKey} />}

        {currentView === 'retainers' && <RetainersView refreshKey={pageKey} />}

        {currentView === 'fcDirectory' && <FCDirectoryView refreshKey={pageKey} />}

        {currentView === 'trends' && <TrendsView refreshKey={pageKey} preset={trendsPreset} onPresetUsed={() => setTrendsPreset(null)} />}

        {currentView === 'supplies' && <SuppliesView refreshKey={pageKey} />}

        {currentView === 'income' && <IncomeView refreshKey={pageKey} uses={playStyle.uses} />}

        {currentView === 'market' && <MarketView refreshKey={pageKey} uses={playStyle.uses} />}

        {currentView === 'pcs' && <PcsView refreshKey={pageKey} />}

        {currentView === 'helper' && <HelperView refreshKey={pageKey} onOpenSettings={(tab) => setShowSettings(tab)} onNavigate={setCurrentView} />}

        {/* A page key that isn't in VIEWS (an old saved one) shows a pointer rather than a blank page. */}
        {!activeView && <div className="status">Choose a page on the left.</div>}
      </div>
      </RefreshEveryContext.Provider>
      <TableExportMenu />
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
