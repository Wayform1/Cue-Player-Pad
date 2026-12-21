'use strict';

const { app, BrowserWindow, dialog, ipcMain, Menu, protocol, shell } = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { RemoteServer } = require('./remote-server');
const { DiscoveryService } = require('./discovery');
const { UpdaterService, RELEASES_URL } = require('./updater');
const { readProjectFile, writeProjectFile } = require('./project-format');

const APP_SCHEME = 'apcsampler';
const RENDERER_DIR = path.join(__dirname, 'renderer');
const MAX_AUDIO_BYTES = 512 * 1024 * 1024;
const REMOTE_PROJECT_TIMEOUT_MS = 10 * 60 * 1000;
const DEFAULT_CONFIG = { version: 3, master: 1, master_cc: 56, controls: {}, pads: {} };

const LEGACY_APP_NAME = 'APC mini Sampler';

app.setName('CUE PLAYER PAD');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

let mainWindow = null;
let configPath = null;
let remoteServer = null;
let discovery = null;
let updater = null;
const pendingRemoteProjects = new Map();

function getConfigPath() {
  return path.join(app.getPath('userData'), 'pads.json');
}

function clampNumber(value, fallback, min, max) {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

// Abre un proyecto enviado desde el navegador en la ventana residente y espera
// a que el renderer termine de cargar las pistas. El archivo nunca se abre en
// el navegador: solo se envía la configuración ya validada y extraída.
// Si la ventana desaparece o el renderer se cae, no dejamos una carga remota
// esperando hasta el tiempo máximo: se responde al navegador de inmediato.
function rejectPendingRemoteProjects(message) {
  const pending = [...pendingRemoteProjects.values()];
  pendingRemoteProjects.clear();
  for (const item of pending) item.reject(new Error(message));
}

function openProjectInWindow(project) {
  return new Promise((resolve, reject) => {
    const window = mainWindow;
    if (!window || window.isDestroyed()) {
      reject(new Error('La ventana de CUE PLAYER PAD no está disponible'));
      return;
    }

    const token = crypto.randomUUID();
    let timer = null;

    const pending = {
      resolve: (result) => {
        clearTimeout(timer);
        pendingRemoteProjects.delete(token);
        resolve(result);
      },
      reject: (error) => {
        clearTimeout(timer);
        pendingRemoteProjects.delete(token);
        reject(error);
      },
    };

    timer = setTimeout(() => {
      pendingRemoteProjects.delete(token);
      reject(new Error('La ventana tardó demasiado en cargar el proyecto'));
    }, REMOTE_PROJECT_TIMEOUT_MS);

    pendingRemoteProjects.set(token, pending);

    try {
      window.webContents.send('remote:project-open', { token, project });
    } catch (error) {
      pending.reject(new Error(`No se pudo enviar el proyecto a la ventana (${errorMessage(error)})`));
    }
  });
}

function sanitizeConfig(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('La configuración no es un objeto válido');
  }

  // Formatos antiguos: el JSON era directamente { "0": {path: ...}, ... }
  const wrapped = input.pads && typeof input.pads === 'object' && !Array.isArray(input.pads);
  const rawPads = wrapped ? input.pads : input;

  const result = {
    version: 3,
    master: wrapped ? clampNumber(input.master, 1, 0, 1) : 1,
    master_cc: 56,
    controls: {},
    pads: {},
  };

  if (wrapped && Object.prototype.hasOwnProperty.call(input, 'master_cc')) {
    result.master_cc = input.master_cc === null
      ? null
      : Math.round(clampNumber(input.master_cc, 56, 0, 127));
  }

  if (wrapped && input.controls && typeof input.controls === 'object' && !Array.isArray(input.controls)) {
    for (const [key, value] of Object.entries(input.controls)) {
      const note = Number(key);
      const isControl = (note >= 64 && note <= 71) || (note >= 82 && note <= 89) || note === 98;
      if (!isControl) continue;
      if (typeof value !== 'string' || !/^[a-z][a-z0-9_]{0,40}$/.test(value)) continue;
      result.controls[note] = value;
    }
  }

  for (const [key, rawEntry] of Object.entries(rawPads)) {
    const note = Number(key);
    if (!Number.isInteger(note) || note < 0 || note > 63) continue;

    let entry = rawEntry;
    if (typeof entry === 'string') entry = { path: entry };
    if (!entry || typeof entry !== 'object' || typeof entry.path !== 'string' || !entry.path) {
      continue;
    }

    let fader = null;
    if (Object.prototype.hasOwnProperty.call(entry, 'fader') && entry.fader !== null) {
      const value = typeof entry.fader === 'number' ? entry.fader : Number(entry.fader);
      if (Number.isFinite(value)) {
        fader = Math.min(127, Math.max(0, Math.round(value)));
      }
    }

    result.pads[note] = {
      path: entry.path.slice(0, 4096),
      name: typeof entry.name === 'string' && entry.name.trim()
        ? entry.name.slice(0, 200)
        : null,
      volume: clampNumber(entry.volume, 1, 0, 1),
      fader,
    };
  }

  return result;
}

async function writeConfig(data) {
  const safe = sanitizeConfig(data);
  await fsp.mkdir(path.dirname(configPath), { recursive: true });
  const tmp = `${configPath}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(safe, null, 2), 'utf8');
  await fsp.rename(tmp, configPath);
}

function writeConfigSync(data) {
  const safe = sanitizeConfig(data);
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  const tmp = `${configPath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(safe, null, 2), 'utf8');
  fs.renameSync(tmp, configPath);
}

async function ensureConfig() {
  await fsp.mkdir(path.dirname(configPath), { recursive: true });
  try {
    await fsp.access(configPath);
    return;
  } catch {
    // Aún no existe: se intenta migrar desde versiones anteriores.
  }

  const legacyPaths = [
    path.join(app.getPath('appData'), LEGACY_APP_NAME, 'pads.json'),
    path.join(__dirname, 'pads.json'),
  ];

  for (const legacy of legacyPaths) {
    if (path.resolve(legacy) === path.resolve(configPath)) continue;
    try {
      await fsp.access(legacy);
      await fsp.copyFile(legacy, configPath);
      console.info(`Configuración migrada desde ${legacy}`);
      return;
    } catch {
      // Siguiente candidato.
    }
  }

  await writeConfig(DEFAULT_CONFIG);
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function registerAppProtocol() {
  protocol.handle(APP_SCHEME, async (request) => {
    try {
      const url = new URL(request.url);
      let relative = decodeURIComponent(url.pathname);
      if (!relative || relative === '/') relative = '/index.html';

      const filePath = path.normalize(path.join(RENDERER_DIR, relative));
      const insideRenderer = path.relative(RENDERER_DIR, filePath);
      if (insideRenderer.startsWith('..') || path.isAbsolute(insideRenderer)) {
        return new Response('Forbidden', { status: 403 });
      }

      const data = await fsp.readFile(filePath);
      const type = MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
      return new Response(data, {
        headers: {
          'content-type': type,
          'cache-control': 'no-store',
        },
      });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}

function registerIpc() {
  ipcMain.handle('dialog:pick-audio', async (event, title) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
    const result = await dialog.showOpenDialog(owner, {
      title: typeof title === 'string' && title ? title.slice(0, 120) : 'Cargar pista',
      properties: ['openFile'],
      filters: [
        {
          name: 'Audio',
          extensions: ['wav', 'mp3', 'ogg', 'oga', 'flac', 'm4a', 'aac', 'opus', 'webm'],
        },
        { name: 'Todos los archivos', extensions: ['*'] },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('fs:read-audio', async (_event, filePath) => {
    if (typeof filePath !== 'string' || !filePath) {
      throw new Error('Ruta de archivo no válida');
    }
    const stat = await fsp.stat(filePath);
    if (!stat.isFile()) throw new Error('La ruta no es un archivo');
    if (stat.size > MAX_AUDIO_BYTES) {
      throw new Error('El archivo supera el límite de 512 MB');
    }
    return await fsp.readFile(filePath);
  });

  ipcMain.handle('config:load', async () => {
    await ensureConfig();

    // La aplicación arranca siempre sin proyecto: los pads, el master y las
    // asignaciones vuelven a su estado inicial. El show se abre desde un
    // archivo .cuepad guardado. pads.json queda como copia de recuperación de
    // la última sesión y se conserva en pads.recuperacion.json sin restaurarse.
    // Solo se reemplaza esa copia si la sesión anterior tenía contenido real.
    let recoveryPath = null;
    try {
      const raw = (await fsp.readFile(configPath, 'utf8')).replace(/^\uFEFF/, '');
      let hasContent = true;
      try {
        const parsed = JSON.parse(raw);
        const padCount = Object.keys(parsed?.pads || {}).length;
        const assignedControls = Object.values(parsed?.controls || {})
          .filter((value) => typeof value === 'string' && value !== 'none').length;
        hasContent = padCount > 0 || assignedControls > 0;
      } catch {
        // Archivo dañado: se conserva tal cual para poder revisarlo.
        hasContent = true;
      }

      if (hasContent) {
        recoveryPath = path.join(path.dirname(configPath), 'pads.recuperacion.json');
        await fsp.copyFile(configPath, recoveryPath);
      }
    } catch {
      // No hay sesión anterior que conservar.
    }

    return {
      config: sanitizeConfig(DEFAULT_CONFIG),
      path: configPath,
      recoveryPath,
      startedEmpty: true,
    };
  });

  ipcMain.handle('config:save', async (_event, data) => {
    await writeConfig(data);
    return true;
  });

  ipcMain.on('config:save-sync', (event, data) => {
    try {
      writeConfigSync(data);
      event.returnValue = true;
    } catch (error) {
      console.error('No se pudo guardar pads.json:', error);
      event.returnValue = false;
    }
  });

  ipcMain.handle('config:path', () => configPath);

  ipcMain.handle('project:save', async (event, data) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
    const stamp = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const suggested = `CUE PLAYER PAD ${stamp.getFullYear()}-${pad(stamp.getMonth() + 1)}-${pad(stamp.getDate())}.cuepad`;

    const result = await dialog.showSaveDialog(owner, {
      title: 'Guardar proyecto',
      defaultPath: path.join(app.getPath('documents'), suggested),
      filters: [{ name: 'Proyecto CUE PLAYER PAD', extensions: ['cuepad'] }],
    });

    if (result.canceled || !result.filePath) return { canceled: true };

    const filePath = path.extname(result.filePath).toLowerCase() === '.cuepad'
      ? result.filePath
      : `${result.filePath}.cuepad`;

    try {
      const project = await writeProjectFile({
        filePath,
        config: sanitizeConfig(data),
        appVersion: app.getVersion(),
      });

      return {
        canceled: false,
        path: filePath,
        embedded: project.embedded,
        missing: project.missing,
        missingPads: project.missingPads,
        bytes: project.bytes,
      };
    } catch (error) {
      throw new Error(`No se pudo guardar el proyecto: ${errorMessage(error)}`);
    }
  });

  ipcMain.handle('project:open', async (event, options = {}) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;

    if (options && options.hasContent) {
      const choice = await dialog.showMessageBox(owner, {
        type: 'question',
        buttons: ['Cancelar', 'Abrir proyecto'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
        title: 'Abrir proyecto',
        message: '¿Abrir un proyecto .cuepad?',
        detail: 'La sesión actual se reemplazará por el contenido del proyecto.',
      });
      if (choice.response !== 1) return { canceled: true };
    }

    const result = await dialog.showOpenDialog(owner, {
      title: 'Abrir proyecto',
      properties: ['openFile'],
      filters: [{ name: 'Proyecto CUE PLAYER PAD', extensions: ['cuepad'] }],
    });

    if (result.canceled || result.filePaths.length === 0) return { canceled: true };

    const filePath = result.filePaths[0];

    try {
      const project = await readProjectFile({
        filePath,
        extractRoot: path.join(app.getPath('userData'), 'proyectos'),
        sanitizeConfig,
      });

      return {
        canceled: false,
        path: filePath,
        config: project.config,
        audioCount: project.audioCount,
        missingPads: project.missingPads,
        savedAt: project.header?.saved_at || null,
        appVersion: project.header?.app_version || null,
      };
    } catch (error) {
      throw new Error(`No se pudo abrir el proyecto: ${errorMessage(error)}`);
    }
  });

  ipcMain.on('remote:publish', (_event, state) => {
    remoteServer?.broadcast(state);
  });

  ipcMain.on('remote:project-applied', (_event, payload) => {
    const token = typeof payload?.token === 'string' ? payload.token : null;
    const pending = token ? pendingRemoteProjects.get(token) : null;
    if (!pending) return;

    if (payload.ok) pending.resolve(payload.result || {});
    else pending.reject(new Error(payload.error || 'No se pudo abrir el proyecto'));
  });

  ipcMain.handle('remote:info', () => (
    remoteServer?.info() ?? { enabled: false, error: 'Servidor no iniciado' }
  ));

  ipcMain.handle('remote:discover', async () => {
    if (!remoteServer || !discovery) {
      return { ok: false, error: 'El control remoto no está activo' };
    }
    try {
      const hosts = await discovery.discover();
      return { ok: true, hosts };
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  });

  ipcMain.handle('updater:state', () => updater?.getState() ?? {
    enabled: false,
    reason: 'dev',
    status: 'disabled',
    currentVersion: app.getVersion(),
    releasesUrl: RELEASES_URL,
    progress: null,
    error: null,
  });

  ipcMain.handle('updater:check', async () => {
    if (!updater) {
      return {
        enabled: false,
        reason: 'dev',
        status: 'disabled',
        currentVersion: app.getVersion(),
        releasesUrl: RELEASES_URL,
        progress: null,
        error: null,
      };
    }
    return updater.checkForUpdates();
  });

  ipcMain.handle('updater:install', () => (
    updater?.quitAndInstall() ?? { ok: false, error: 'El actualizador no está iniciado' }
  ));

  ipcMain.handle('updater:open-releases', async () => {
    await shell.openExternal(RELEASES_URL);
    return true;
  });
}

function configurePermissions(ses) {
  const isMidi = (permission) => permission === 'midi' || permission === 'midiSysex';

  ses.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(isMidi(permission));
  });

  ses.setPermissionCheckHandler((_webContents, permission) => isMidi(permission));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 820,
    minWidth: 980,
    minHeight: 660,
    backgroundColor: '#0c1016',
    show: false,
    autoHideMenuBar: true,
    title: 'CUE PLAYER PAD',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  configurePermissions(mainWindow.webContents.session);

  mainWindow.loadURL(`${APP_SCHEME}://renderer/index.html`);
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('closed', () => {
    mainWindow = null;
    rejectPendingRemoteProjects('La ventana se cerró durante la carga del proyecto');
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    rejectPendingRemoteProjects(
      `La ventana dejó de responder durante la carga (${details?.reason || 'proceso terminado'})`,
    );
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`${APP_SCHEME}://renderer/`)) event.preventDefault();
  });

  if (!app.isPackaged) {
    mainWindow.webContents.on('before-input-event', (event, input) => {
      const key = String(input.key || '').toLowerCase();
      if (
        input.type === 'keyDown'
        && (key === 'f12' || (input.control && input.shift && key === 'i'))
      ) {
        mainWindow.webContents.toggleDevTools();
        event.preventDefault();
      }
    });
  }
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(async () => {
    configPath = getConfigPath();
    try {
      await ensureConfig();
    } catch (error) {
      console.error('No se pudo preparar pads.json:', error);
    }
    registerAppProtocol();
    registerIpc();

    if (process.platform !== 'darwin') Menu.setApplicationMenu(null);

    createWindow();

    remoteServer = new RemoteServer({
      dataDir: app.getPath('userData'),
      onCommand: (command) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('remote:command', command);
        }
      },
      onStatus: (info) => {
        const lan = info.urls?.find((item) => item.label !== 'Este equipo');
        const secureLan = info.secureUrls?.find((item) => item.label !== 'Este equipo');
        console.info(`Control remoto activo en el puerto ${info.port}${lan ? ` · ${lan.url}` : ''}`);
        if (secureLan) {
          console.info(`Control remoto con APC en el navegador: ${secureLan.url}`);
        } else if (info.secureError) {
          console.warn(`Control remoto HTTPS no disponible: ${info.secureError}`);
        }
      },
      onProjectUpload: async ({ filePath, fileName, size }) => {
        let project;
        try {
          project = await readProjectFile({
            filePath,
            extractRoot: path.join(app.getPath('userData'), 'proyectos'),
            sanitizeConfig,
          });
        } catch (error) {
          const failure = new Error(
            `No se pudo abrir el proyecto: ${errorMessage(error)}`,
          );
          failure.statusCode = 400;
          throw failure;
        }

        const applied = await openProjectInWindow({
          config: project.config,
          name: fileName,
          audioCount: project.audioCount,
          missingPads: project.missingPads,
          savedAt: project.header?.saved_at || null,
          appVersion: project.header?.app_version || null,
        });

        return {
          project: fileName,
          bytes: size,
          audioCount: project.audioCount,
          missingPads: project.missingPads,
          loaded: Number(applied?.loaded) || 0,
          savedAt: project.header?.saved_at || null,
          appVersion: project.header?.app_version || null,
        };
      },
    });

    try {
      await remoteServer.start();
    } catch (error) {
      console.error('No se pudo iniciar el control remoto:', error);
    }

    discovery = new DiscoveryService({
      getInfo: () => (remoteServer ? remoteServer.info() : null),
      appVersion: app.getVersion(),
    });
    await discovery.start();
    if (discovery.error) {
      console.warn(`Descubrimiento en la red no disponible: ${discovery.error}`);
    }

    updater = new UpdaterService({
      app,
      onState: (state) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('updater:state', state);
        }
      },
    });
    if (updater.getState().error) {
      console.warn(`Actualizaciones automáticas no disponibles: ${updater.getState().error}`);
    }
    updater.start();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('before-quit', () => {
    updater?.stop();
    updater = null;
    discovery?.stop();
    discovery = null;
    remoteServer?.stop();
    remoteServer = null;
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
