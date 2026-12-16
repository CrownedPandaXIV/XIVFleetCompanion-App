const { app, BrowserWindow, Menu, screen, shell } = require('electron');
const path = require('path');
const { chooseUserDataFolder } = require('./user-data-folder');

// Settings, the saved connection and the alert state live in %APPDATA%\XIV Fleet Companion, whether the app
// runs from the installer or from source; older versions' %APPDATA%\fleet-tier3 is moved there (see
// user-data-folder.js). Set before anything below reads the folder, and only when nothing has chosen another
// (the UI tests do).
const defaultUserData = path.join(app.getPath('appData'), app.getName());
if (app.getPath('userData') === defaultUserData) {
  app.setPath('userData', chooseUserDataFolder(app.getPath('appData'), path.join(app.getPath('appData'), 'XIV Fleet Companion')));
}
// PostgreSQL's backup tools, when Settings → Backups → Get the backup tools downloaded them (backups/get-tools.js).
require('./backups/tools').useAppTools(path.join(app.getPath('userData'), 'postgres-tools'));

// One window at a time: opening the app again (the desktop icon, the Start menu) brings the open one to the front
// instead of starting a second copy, which would check for updates and keep the database up to date alongside it.
// The runs without a window above (the daily backup, a permission prompt's run) aren't held back by it.
const FIRST_COPY = ['--fleet-alerts', '--fleet-backup', '--fleet-setup'].some((a) => process.argv.includes(a))
  || app.requestSingleInstanceLock();
let mainWindow;
if (!FIRST_COPY) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });
}

// What the app prints also goes to logs\app.log in that folder (app-log.js). Not for Windows' permission-prompt
// runs (--fleet-setup), which run as the administrator and report back to the app that started them.
if (FIRST_COPY && !process.argv.includes('--fleet-setup')) {
  const { createLog, captureConsole } = require('./app-log');
  const log = captureConsole(createLog(path.join(app.getPath('userData'), 'logs')), console);
  const mode = process.argv.includes('--fleet-backup') ? 'daily backup'
    : process.argv.includes('--fleet-alerts') ? 'old Discord alerts task, to remove it' : 'window';
  log.write('info', [`XIV Fleet Companion ${app.getVersion()} started (${mode}) on ${process.platform} ${require('os').release()}`]);
  app.on('render-process-gone', (event, contents, details) => {
    if (details.reason !== 'clean-exit') console.error('The window stopped:', details.reason, `(exit code ${details.exitCode})`);
  });
  app.on('child-process-gone', (event, details) => {
    if (details.reason !== 'clean-exit') console.error(`A ${details.type} process stopped:`, details.reason, `(exit code ${details.exitCode})`);
  });
}

const gameData = require('./db/game-data');
const { leaveRemovedOutOfTrends } = require('./db/trends-cleanup');
const { removeFalseFcPointZeros } = require('./db/fc-points-cleanup');
const { withClient } = require('./db');
const { startUpdates } = require('./updater');
const { readWindowState, writeWindowState, windowOptions, MIN: WINDOW_MIN } = require('./window-state');

// Each ipc/ file registers the calls the window can make for one area of the app.
require('./ipc/trends');
require('./ipc/game-data');
require('./ipc/settings');
require('./ipc/subs');
require('./ipc/calculator');
require('./ipc/roster');
require('./ipc/fight-club');
require('./ipc/parts');
require('./ipc/shopping');
require('./ipc/column-choices');
require('./ipc/supplies');
require('./ipc/income');
require('./ipc/details');
require('./ipc/play-style');
require('./ipc/app-mode');
require('./ipc/universalis');
require('./ipc/csv');
require('./ipc/retainers');
require('./ipc/inventory');
require('./ipc/updates');
require('./ipc/database');
require('./ipc/backups');
require('./ipc/setup-help');
require('./ipc/setup-wizard');
require('./ipc/remove-everything');
require('./ipc/move-database');
require('./ipc/leftovers');
require('./ipc/fleet-file');

// Started with --fleet-alerts by the scheduled task of the Discord alerts (removed in 1.7.0) on a PC that
// had them set up: remove that task and the alerts' files (setup/old-discord-alerts.js), then quit.
const ALERTS_ONLY = process.argv.includes('--fleet-alerts');
// Started with --fleet-backup (by the daily backup task, see backups/schedule.js): make one backup and
// quit, with no window.
const BACKUP_ONLY = process.argv.includes('--fleet-backup');
// Started with --fleet-setup through Windows' permission prompt (see setup/elevated.js): install PostgreSQL
// or Tailscale, or let other PCs connect to PostgreSQL on this PC, then quit, with no window.
const SETUP_ONLY = process.argv.includes('--fleet-setup');
if (ALERTS_ONLY || BACKUP_ONLY || SETUP_ONLY) app.disableHardwareAcceleration();

function createWindow() {
  // Opens where it was left, at the size it was (window-state.js).
  const stateFile = path.join(app.getPath('userData'), 'window.json');
  const { bounds, maximized } = windowOptions(readWindowState(stateFile), screen.getAllDisplays().map((d) => d.workArea));
  mainWindow = new BrowserWindow({
    title: `XIV Fleet Companion v${app.getVersion()}`,
    ...bounds,
    minWidth: WINDOW_MIN.width,
    minHeight: WINDOW_MIN.height,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  if (maximized) mainWindow.maximize();
  mainWindow.on('close', () => {
    writeWindowState(stateFile, { ...mainWindow.getNormalBounds(), maximized: mainWindow.isMaximized() });
  });

  // The window only ever shows the app's own page, which has the full window.api: a file dropped on it or a link must
  // not replace it. Web links open in the browser; anything else is refused.
  const home = require('url').pathToFileURL(path.join(__dirname, 'renderer', 'index.html')).href;
  mainWindow.webContents.on('will-navigate', (event, target) => {
    if (String(target).split(/[?#]/)[0] !== home) event.preventDefault(); // its own page reloading is fine
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  // Keep the version in the window title; otherwise the page's own <title> replaces it.
  mainWindow.on('page-title-updated', (event) => event.preventDefault());

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  // Rebuilds the SAME File/Edit/View/Window/Help menu Electron provides
  // by default (Menu.buildFromTemplate with no custom template gives you
  // that exact default) but with one new item added under File. Sending
  // an IPC message to the renderer - rather than trying to open the
  // Settings modal directly from main.js - keeps the "how" of opening
  // Settings in one place (App's own showSettings state), whether it's
  // triggered by the gear icon or this menu item.
  const menu = Menu.buildFromTemplate([
    {
      label: 'File',
      submenu: [
        {
          label: 'Settings',
          accelerator: 'CmdOrCtrl+,',
          click: () => mainWindow.webContents.send('open-settings')
        },
        { type: 'separator' },
        { role: 'quit' }
      ]
    },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
    { role: 'help', submenu: [] }
  ]);
  Menu.setApplicationMenu(menu);
}


app.whenReady().then(() => {
  if (!FIRST_COPY) return;
  const removeOldAlerts = () => require('./setup/old-discord-alerts').removeOldDiscordAlerts(app.getPath('userData'))
    .then((r) => {
      if (r && (r.task || r.files.length)) console.log(`Discord alerts (removed in 1.7.0) cleaned up: ${r.task ? 'scheduled task removed; ' : ''}files removed: ${r.files.join(', ') || 'none'}.`);
      if (r && r.error) console.error(r.error);
    })
    .catch((err) => console.error('Could not clean up the old Discord alerts:', err.message));
  if (ALERTS_ONLY) {
    removeOldAlerts().finally(() => app.quit());
    return;
  }
  if (BACKUP_ONLY) {
    require('./backups/app').runFromCommandLine();
    return;
  }
  if (SETUP_ONLY) {
    require('./setup/elevated').runFromCommandLine();
    return;
  }
  // Before the window, so its first page already has the newer Sub Calculator data when one was downloaded.
  require('./sub-data-update').startSubDataUpdates(app.getPath('userData'));
  createWindow();
  startUpdates();
  removeOldAlerts();
  // Indexes and planner statistics for the game tables (see game-data.js). Quick when they are
  // already in place; skipped quietly when no connection is set up yet.
  withClient(
    async (client) => {
      // (The fleet file is the plugin's to keep: nothing to prepare there. Opening it starts the game data download
      // when there is none yet.)
      // FC points recorded as 0 by mistake (plugin before 2.7.5), on the database and the fleet file alike.
      const zeros = await removeFalseFcPointZeros(client).catch((err) => { console.error('Could not remove the false FC points zeros:', err.message); return null; });
      if (zeros) console.log(`FC points recorded as 0 by mistake taken out of Trends: ${zeros.removed} rows.`);
      if (client.dialect === 'sqlite') return;
      const done = await gameData.prepareTables(client);
      if (done.indexesMade.length || done.analyzed.length) {
        console.log(`Game tables prepared: indexes made ${done.indexesMade.join(', ') || 'none'}; statistics refreshed for ${done.analyzed.join(', ') || 'none'}.`);
      }
      const cleaned = await leaveRemovedOutOfTrends(client);
      if (cleaned) console.log(`Characters removed earlier left out of Trends: ${cleaned.characterRows} character and ${cleaned.fcRows} Free Company rows.`);
    },
    (err) => console.error('Could not prepare the game tables:', err.message)
  ).catch(() => {});
});
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
