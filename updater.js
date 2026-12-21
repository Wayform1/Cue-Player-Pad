'use strict';

// Actualizaciones automáticas con electron-updater y GitHub Releases.
// Comprueba al arrancar y cada pocas horas, descarga en segundo plano y avisa
// a la interfaz cuando la nueva versión está lista para instalar al reiniciar.

const RELEASES_URL = 'https://github.com/Wayform1/Cue-Player-Pad/releases/latest';
const DEFAULT_INITIAL_DELAY_MS = 8000;
const DEFAULT_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;

function cleanText(value, maxLength) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim()
    .slice(0, maxLength);
}

function releaseNotesText(notes) {
  let text = '';
  if (typeof notes === 'string') {
    text = notes;
  } else if (Array.isArray(notes)) {
    text = notes.map((entry) => {
      if (typeof entry === 'string') return entry;
      if (entry && typeof entry === 'object' && typeof entry.note === 'string') return entry.note;
      return '';
    }).filter(Boolean).join('\n');
  }
  text = text
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\s*li[^>]*>/gi, '\n• ')
    .replace(/<\s*\/\s*(?:p|div|h[1-6]|tr|ul|ol)\s*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ([.,:;!?])/g, '$1')
    .replace(/\n{2,}/g, '\n')
    .trim();
  return cleanText(text, 1500);
}

function errorText(error) {
  if (error instanceof Error) return cleanText(error.message || error.name || 'Error', 300);
  return cleanText(String(error ?? 'Error'), 300);
}

function byteCount(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return 0;
  return Math.round(Math.min(Number.MAX_SAFE_INTEGER, number));
}

class UpdaterService {
  constructor({
    app,
    autoUpdater = null,
    onState = null,
    logger = console,
    platform = process.platform,
    env = process.env,
    checkIntervalMs = DEFAULT_CHECK_INTERVAL_MS,
    initialDelayMs = DEFAULT_INITIAL_DELAY_MS,
  } = {}) {
    this.app = app;
    this.autoUpdater = autoUpdater;
    this.onState = typeof onState === 'function' ? onState : null;
    this.logger = logger || {};
    this.platform = platform;
    this.env = env;
    this.checkIntervalMs = Math.max(1000, Number(checkIntervalMs) || DEFAULT_CHECK_INTERVAL_MS);
    this.initialDelayMs = Math.max(0, Number(initialDelayMs) || 0);
    this.started = false;
    this.initialTimer = null;
    this.intervalTimer = null;
    this.checking = false;
    this.listeners = [];

    this.state = this.initialState();
    if (this.state.enabled) this.configure();
  }

  log(level, ...args) {
    const fn = this.logger[level];
    if (typeof fn === 'function') fn.call(this.logger, '[actualizaciones]', ...args);
  }

  getVersion() {
    try {
      return cleanText(String(this.app?.getVersion?.() || ''), 40);
    } catch {
      return '';
    }
  }

  initialState() {
    const base = {
      currentVersion: this.getVersion(),
      releasesUrl: RELEASES_URL,
      availableVersion: null,
      releaseName: null,
      releaseDate: null,
      releaseNotes: '',
      progress: null,
      error: null,
      lastCheckedAt: null,
    };

    if (!this.app?.isPackaged) {
      return { ...base, enabled: false, reason: 'dev', status: 'disabled' };
    }
    if (this.env?.PORTABLE_EXECUTABLE_DIR || this.env?.PORTABLE_EXECUTABLE_FILE) {
      return { ...base, enabled: false, reason: 'portable', status: 'disabled' };
    }
    if (this.platform !== 'win32' && this.platform !== 'linux') {
      return { ...base, enabled: false, reason: 'unsupported', status: 'disabled' };
    }
    if (this.platform === 'linux' && !this.env?.APPIMAGE) {
      return { ...base, enabled: false, reason: 'unsupported', status: 'disabled' };
    }
    return { ...base, enabled: true, reason: null, status: 'idle' };
  }

  configure() {
    if (!this.autoUpdater) {
      try {
        ({ autoUpdater: this.autoUpdater } = require('electron-updater'));
      } catch (error) {
        this.state = {
          ...this.state,
          enabled: false,
          reason: 'unavailable',
          status: 'disabled',
          error: errorText(error),
        };
        return;
      }
    }

    const au = this.autoUpdater;
    au.autoDownload = true;
    au.autoInstallOnAppQuit = true;
    au.allowPrerelease = false;
    au.logger = {
      info: (...args) => this.log('info', ...args),
      warn: (...args) => this.log('warn', ...args),
      error: (...args) => this.log('error', ...args),
      debug: (...args) => this.log('debug', ...args),
    };

    const on = (event, handler) => {
      const listener = (...args) => handler(...args);
      au.on(event, listener);
      this.listeners.push([event, listener]);
    };

    on('checking-for-update', () => {
      this.setState({ status: 'checking', error: null });
    });

    on('update-available', (info) => {
      this.setState({
        status: 'available',
        availableVersion: cleanText(String(info?.version || ''), 40) || null,
        releaseName: cleanText(String(info?.releaseName || ''), 120),
        releaseDate: cleanText(String(info?.releaseDate || ''), 40),
        releaseNotes: releaseNotesText(info?.releaseNotes),
        progress: null,
        error: null,
      });
    });

    on('update-not-available', () => {
      this.setState({
        status: 'not-available',
        availableVersion: null,
        releaseName: null,
        releaseDate: null,
        releaseNotes: '',
        progress: null,
        error: null,
        lastCheckedAt: new Date().toISOString(),
      });
    });

    on('download-progress', (progress) => {
      const percent = Number(progress?.percent);
      this.setState({
        status: 'downloading',
        error: null,
        progress: {
          percent: Number.isFinite(percent) ? Math.min(100, Math.max(0, Math.round(percent))) : 0,
          transferred: byteCount(progress?.transferred),
          total: byteCount(progress?.total),
          bytesPerSecond: byteCount(progress?.bytesPerSecond),
        },
      });
    });

    on('update-downloaded', (info) => {
      this.setState({
        status: 'downloaded',
        availableVersion: cleanText(String(info?.version || ''), 40) || this.state.availableVersion,
        releaseName: cleanText(String(info?.releaseName || ''), 120) || this.state.releaseName,
        releaseNotes: releaseNotesText(info?.releaseNotes) || this.state.releaseNotes,
        progress: {
          percent: 100,
          transferred: this.state.progress?.transferred || 0,
          total: this.state.progress?.total || 0,
          bytesPerSecond: 0,
        },
        error: null,
        lastCheckedAt: new Date().toISOString(),
      });
    });

    on('error', (error) => {
      this.checking = false;
      this.log('error', error);
      // Un fallo de red en una comprobación posterior no debe borrar una
      // actualización que ya está descargada y lista para instalar.
      if (this.state.status === 'downloaded') return;
      this.setState({
        status: 'error',
        error: errorText(error),
        progress: null,
        lastCheckedAt: new Date().toISOString(),
      });
    });
  }

  setState(patch) {
    this.state = { ...this.state, ...patch };
    if (this.state.progress) this.state.progress = { ...this.state.progress };
    try {
      this.onState?.(this.getState());
    } catch (error) {
      this.log('warn', 'No se pudo notificar el estado de actualización:', error);
    }
  }

  getState() {
    return {
      ...this.state,
      progress: this.state.progress ? { ...this.state.progress } : null,
    };
  }

  async checkForUpdates() {
    if (!this.state.enabled || !this.autoUpdater) return this.getState();
    if (this.checking) return this.getState();
    if (['checking', 'available', 'downloading', 'downloaded'].includes(this.state.status)) {
      return this.getState();
    }

    this.checking = true;
    this.setState({ status: 'checking', error: null, progress: null });
    try {
      await this.autoUpdater.checkForUpdates();
    } catch (error) {
      if (this.state.status !== 'downloaded') {
        this.setState({
          status: 'error',
          error: errorText(error),
          progress: null,
          lastCheckedAt: new Date().toISOString(),
        });
      }
    } finally {
      this.checking = false;
    }
    return this.getState();
  }

  quitAndInstall() {
    if (!this.state.enabled || !this.autoUpdater) {
      return { ok: false, error: 'Las actualizaciones automáticas no están disponibles' };
    }
    if (this.state.status !== 'downloaded') {
      return { ok: false, error: 'No hay ninguna actualización descargada' };
    }
    try {
      this.autoUpdater.quitAndInstall(true, true);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: errorText(error) };
    }
  }

  start() {
    if (!this.state.enabled || !this.autoUpdater || this.started) return;
    this.started = true;

    this.initialTimer = setTimeout(() => {
      this.initialTimer = null;
      void this.checkForUpdates();
    }, this.initialDelayMs);
    this.initialTimer.unref?.();

    this.intervalTimer = setInterval(() => {
      void this.checkForUpdates();
    }, this.checkIntervalMs);
    this.intervalTimer.unref?.();
  }

  stop() {
    this.started = false;
    clearTimeout(this.initialTimer);
    clearInterval(this.intervalTimer);
    this.initialTimer = null;
    this.intervalTimer = null;

    if (this.autoUpdater) {
      for (const [event, listener] of this.listeners) {
        try {
          this.autoUpdater.removeListener?.(event, listener);
        } catch {
          // El actualizador ya estaba cerrado.
        }
      }
    }
    this.listeners = [];
  }
}

module.exports = {
  UpdaterService,
  RELEASES_URL,
  DEFAULT_INITIAL_DELAY_MS,
  DEFAULT_CHECK_INTERVAL_MS,
  releaseNotesText,
};
