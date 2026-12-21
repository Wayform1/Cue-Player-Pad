'use strict';

// Prueba del servicio de actualizaciones automáticas sin abrir Electron.
// Uso: node tools/test-updater.js

const assert = require('node:assert');
const { EventEmitter } = require('node:events');
const { UpdaterService, RELEASES_URL } = require('../updater');

class FakeAutoUpdater extends EventEmitter {
  constructor() {
    super();
    this.autoDownload = false;
    this.autoInstallOnAppQuit = false;
    this.allowPrerelease = true;
    this.logger = null;
    this.checkCalls = 0;
    this.installCalls = [];
    this.checkImpl = null;
  }

  async checkForUpdates() {
    this.checkCalls += 1;
    this.emit('checking-for-update');
    if (this.checkImpl) return this.checkImpl();
    return null;
  }

  quitAndInstall(...args) {
    this.installCalls.push(args);
  }
}

const silentLogger = { info() {}, warn() {}, error() {}, debug() {} };
const fakeApp = (overrides = {}) => ({
  isPackaged: true,
  getVersion: () => '2.5.0',
  ...overrides,
});
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function testDisabledModes() {
  const dev = new UpdaterService({
    app: fakeApp({ isPackaged: false }),
    autoUpdater: new FakeAutoUpdater(),
    logger: silentLogger,
  });
  assert.strictEqual(dev.getState().enabled, false);
  assert.strictEqual(dev.getState().reason, 'dev');
  assert.strictEqual(dev.getState().status, 'disabled');
  dev.start();
  assert.strictEqual(dev.quitAndInstall().ok, false);

  const portable = new UpdaterService({
    app: fakeApp(),
    autoUpdater: new FakeAutoUpdater(),
    logger: silentLogger,
    env: { PORTABLE_EXECUTABLE_DIR: 'X:\\' },
  });
  assert.strictEqual(portable.getState().reason, 'portable');
  assert.strictEqual(portable.getState().enabled, false);

  const linuxSinAppImage = new UpdaterService({
    app: fakeApp(),
    autoUpdater: new FakeAutoUpdater(),
    logger: silentLogger,
    platform: 'linux',
    env: {},
  });
  assert.strictEqual(linuxSinAppImage.getState().reason, 'unsupported');

  const linuxAppImage = new UpdaterService({
    app: fakeApp(),
    autoUpdater: new FakeAutoUpdater(),
    logger: silentLogger,
    platform: 'linux',
    env: { APPIMAGE: '/home/usuario/CUE-Player-Pad.AppImage' },
  });
  assert.strictEqual(linuxAppImage.getState().enabled, true);
  assert.strictEqual(linuxAppImage.getState().status, 'idle');
  console.log('  modos desactivados (desarrollo, portable, Linux sin AppImage): OK');
}

async function testUpdateFlow() {
  const fake = new FakeAutoUpdater();
  const states = [];
  const service = new UpdaterService({
    app: fakeApp(),
    autoUpdater: fake,
    onState: (state) => states.push(state),
    logger: silentLogger,
  });

  assert.strictEqual(fake.autoDownload, true);
  assert.strictEqual(fake.autoInstallOnAppQuit, true);
  assert.strictEqual(fake.allowPrerelease, false);
  assert.strictEqual(service.getState().currentVersion, '2.5.0');
  assert.strictEqual(service.getState().releasesUrl, RELEASES_URL);

  let resolveCheck;
  fake.checkImpl = () => new Promise((resolve) => { resolveCheck = resolve; });
  const pending = service.checkForUpdates();
  assert.strictEqual(service.getState().status, 'checking');

  fake.emit('update-available', {
    version: '2.6.0',
    releaseName: 'CUE PLAYER PAD 2.6.0',
    releaseNotes: '<p>Novedades de la <b>versión 2.6.0</b>:</p><ul><li>Control remoto</li><li>Correcciones &amp; mejoras</li></ul>',
  });
  assert.strictEqual(service.getState().status, 'available');
  assert.strictEqual(service.getState().availableVersion, '2.6.0');
  assert.strictEqual(
    service.getState().releaseNotes,
    'Novedades de la versión 2.6.0:\n• Control remoto\n• Correcciones & mejoras',
  );

  fake.emit('download-progress', {
    percent: 42.6,
    transferred: 45 * 1024 * 1024,
    total: 110 * 1024 * 1024,
    bytesPerSecond: 5 * 1024 * 1024,
  });
  assert.strictEqual(service.getState().status, 'downloading');
  assert.strictEqual(service.getState().progress.percent, 43);

  fake.emit('update-downloaded', { version: '2.6.0', releaseNotes: 'Listo' });
  assert.strictEqual(service.getState().status, 'downloaded');
  assert.strictEqual(service.getState().progress.percent, 100);
  assert.strictEqual(service.getState().availableVersion, '2.6.0');

  resolveCheck(null);
  await pending;

  // Ya descargada: ni otra comprobación ni un error posterior la borran.
  const checksBefore = fake.checkCalls;
  await service.checkForUpdates();
  assert.strictEqual(fake.checkCalls, checksBefore);
  fake.emit('error', new Error('red caída'));
  assert.strictEqual(service.getState().status, 'downloaded');

  const result = service.quitAndInstall();
  assert.deepStrictEqual(result, { ok: true });
  assert.deepStrictEqual(fake.installCalls, [[true, true]]);
  assert.ok(states.length >= 4, 'debe notificar los cambios de estado');
  service.stop();
  console.log('  flujo disponible → descargando → descargada → instalar: OK');
}

async function testNotAvailableAndErrors() {
  const fake = new FakeAutoUpdater();
  const service = new UpdaterService({
    app: fakeApp(),
    autoUpdater: fake,
    logger: silentLogger,
  });

  fake.checkImpl = async () => {
    fake.emit('update-not-available', { version: '2.5.0' });
  };
  await service.checkForUpdates();
  assert.strictEqual(service.getState().status, 'not-available');
  assert.ok(service.getState().lastCheckedAt);
  assert.strictEqual(service.quitAndInstall().ok, false);

  fake.checkImpl = async () => {
    throw new Error('sin conexión');
  };
  await service.checkForUpdates();
  assert.strictEqual(service.getState().status, 'error');
  assert.match(service.getState().error, /sin conexión/);

  // Error durante la descarga
  await (async () => {
    fake.checkImpl = () => {
      fake.emit('update-available', { version: '2.6.0' });
      fake.emit('download-progress', { percent: 10, transferred: 1, total: 10 });
      fake.emit('error', new Error('descarga interrumpida'));
    };
    await service.checkForUpdates();
    assert.strictEqual(service.getState().status, 'error');
    assert.match(service.getState().error, /descarga interrumpida/);
  })();

  // Reintento correcto tras el error
  fake.checkImpl = async () => {
    fake.emit('update-not-available', { version: '2.5.0' });
  };
  await service.checkForUpdates();
  assert.strictEqual(service.getState().status, 'not-available');
  assert.strictEqual(service.getState().error, null);
  service.stop();
  console.log('  sin actualización, errores y reintento: OK');
}

async function testStartSchedule() {
  const fake = new FakeAutoUpdater();
  const service = new UpdaterService({
    app: fakeApp(),
    autoUpdater: fake,
    logger: silentLogger,
    initialDelayMs: 10,
    checkIntervalMs: 60000,
  });
  service.start();
  assert.strictEqual(service.started, true);
  await wait(40);
  assert.ok(fake.checkCalls >= 1, 'la comprobación inicial debe ejecutarse');
  service.stop();
  assert.strictEqual(service.started, false);

  const calls = fake.checkCalls;
  await wait(30);
  assert.strictEqual(fake.checkCalls, calls, 'stop debe cancelar los temporizadores');

  fake.emit('update-available', { version: '9.9.9' });
  assert.notStrictEqual(service.getState().availableVersion, '9.9.9', 'stop debe quitar los listeners');
  console.log('  comprobación programada al arrancar y parada limpia: OK');
}

async function main() {
  testDisabledModes();
  await testUpdateFlow();
  await testNotAvailableAndErrors();
  await testStartSchedule();
  console.log('Actualizaciones automáticas: todas las pruebas OK');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
