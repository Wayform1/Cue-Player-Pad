'use strict';

// Pruebas de acciones configurables, LEDs, búsqueda, faders y offsets de AudioEngine.
// Uso: node tools/test-controls.js

const assert = require('node:assert/strict');

async function main() {
  const actions = await import('../renderer/actions.js');
  const utils = await import('../renderer/utils.js');
  const seek = await import('../renderer/seek.js');
  const { AudioEngine } = await import('../renderer/audio-engine.js');

  // Acciones y grupos
  const ids = actions.ACTIONS.map((action) => action.id);
  assert.equal(new Set(ids).size, ids.length, 'ids de acción únicos');
  const groups = new Set(actions.ACTION_GROUPS.map(([id]) => id));
  for (const action of actions.ACTIONS) {
    assert.ok(groups.has(action.group), `grupo válido para ${action.id}`);
  }

  for (const id of [
    'preselect_prev', 'preselect_next', 'preselect_pick', 'preselect_launch', 'preselect_clear',
  ]) {
    const info = actions.actionInfo(id);
    assert.equal(info.id, id);
    assert.equal(info.group, 'preselection');
    assert.ok(actions.isKnownAction(id));
  }
  for (const id of ['seek_backward_5', 'seek_forward_5']) {
    const info = actions.actionInfo(id);
    assert.equal(info.id, id);
    assert.equal(info.group, 'transport');
    assert.ok(actions.isKnownAction(id));
  }

  // Botones por defecto y normalización
  const defaults = actions.defaultControls();
  assert.equal(Object.keys(defaults).length, 17);
  assert.ok(Object.values(defaults).every((value) => value === 'none'));
  const normalized = actions.normalizeControls({
    64: 'preselect_pick',
    65: 'preselect_launch',
    82: 'preselect_prev',
    89: 'preselect_clear',
    98: 'seek_forward_5',
    70: 'accion_inventada',
  });
  assert.equal(normalized[64], 'preselect_pick');
  assert.equal(normalized[65], 'preselect_launch');
  assert.equal(normalized[82], 'preselect_prev');
  assert.equal(normalized[89], 'preselect_clear');
  assert.equal(normalized[98], 'seek_forward_5');
  assert.equal(normalized[70], 'none');

  // LEDs: la preselección usa el amarillo parpadeante (6) y no el fijo (5).
  assert.equal(utils.LED.loaded, 5);
  assert.equal(utils.LED.preselected, 6);
  assert.equal(utils.LED.playing, 2);
  assert.equal(utils.LED.stopped, 3);
  assert.equal(utils.LED.empty, 0);
  assert.notEqual(utils.LED.preselected, utils.LED.loaded);
  assert.notEqual(utils.LED.preselected, utils.LED.playing);
  assert.deepEqual(utils.CONTROL_LED, { off: 0, assigned: 1 });

  // LED del pad: sonando (verde parpadeante) manda sobre la preselección, igual
  // que al pulsar el pad directamente. La preselección (amarillo parpadeante)
  // se ve mientras el pad no suena y vuelve al detenerse.
  assert.equal(utils.padLedFor('playing', { loaded: true, preselected: false }), utils.LED.playing);
  assert.equal(utils.padLedFor('playing', { loaded: true, preselected: true }), utils.LED.playing);
  assert.equal(utils.padLedFor('stopped', { loaded: true, preselected: true }), utils.LED.preselected);
  assert.equal(utils.padLedFor('loaded', { loaded: true, preselected: true }), utils.LED.preselected);
  assert.equal(utils.padLedFor('stopped', { loaded: true, preselected: true }), utils.LED.preselected);
  assert.equal(utils.padLedFor('loaded', { loaded: true, preselected: false }), utils.LED.loaded);
  assert.equal(utils.padLedFor('stopped', { loaded: true, preselected: false }), utils.LED.stopped);
  assert.equal(utils.padLedFor('empty', { loaded: false, preselected: false }), utils.LED.empty);
  assert.equal(utils.padLedFor('loaded', { loaded: false, preselected: true }), utils.LED.loaded);

  // Recorrido de preselección: parte de la preseleccionada; si no hay, de la
  // pista activa (la que suena); si tampoco, del extremo de la lista.
  const loadedPads = [0, 2, 5, 7];
  assert.equal(utils.nextPreselectNote([], 1), null);
  assert.equal(utils.nextPreselectNote(loadedPads, 1), 0);
  assert.equal(utils.nextPreselectNote(loadedPads, -1), 7);
  assert.equal(utils.nextPreselectNote(loadedPads, 1, { preselected: 5 }), 7);
  assert.equal(utils.nextPreselectNote(loadedPads, 1, { preselected: 7 }), 0);
  assert.equal(utils.nextPreselectNote(loadedPads, -1, { preselected: 0 }), 7);
  assert.equal(utils.nextPreselectNote(loadedPads, 1, { active: 2 }), 5);
  assert.equal(utils.nextPreselectNote(loadedPads, -1, { active: 2 }), 0);
  assert.equal(utils.nextPreselectNote(loadedPads, 1, { preselected: 2, active: 5 }), 5);
  assert.equal(utils.nextPreselectNote(loadedPads, 1, { active: -1 }), 0);
  assert.equal(utils.nextPreselectNote([4], 1, { active: 4 }), 4);

  // Un fader desactivado no responde al teclado ni a la rueda; al activarlo, sí.
  const { MasterFader } = await import('../renderer/master-fader.js');
  const previousResizeObserver = global.ResizeObserver;
  global.ResizeObserver = class { observe() {} disconnect() {} };
  try {
    const listeners = {};
    const attrs = {};
    const el = {
      clientHeight: 140,
      tabIndex: 0,
      querySelector(selector) {
        return selector === '.fader-thumb' ? { style: {} } : { style: {} };
      },
      setAttribute(name, value) { attrs[name] = String(value); },
      getAttribute(name) { return attrs[name]; },
      addEventListener(type, fn) { listeners[type] = fn; },
      focus() {},
      setPointerCapture() {},
      releasePointerCapture() {},
      getBoundingClientRect() { return { top: 0, height: 140 }; },
    };
    let changes = 0;
    const fader = new MasterFader(el, { onChange: () => { changes += 1; } });
    fader.setValue(0.5);
    fader.setDisabled(true);
    assert.equal(el.tabIndex, -1);
    assert.equal(el.getAttribute('aria-disabled'), 'true');
    const disabledValue = fader.value;
    const blockEvent = { shiftKey: false, preventDefault() {} };
    listeners.keydown({ ...blockEvent, key: 'ArrowUp' });
    listeners.wheel({ ...blockEvent, deltaY: -100 });
    assert.equal(fader.value, disabledValue);
    assert.equal(changes, 0);

    fader.setDisabled(false);
    assert.equal(el.tabIndex, 0);
    assert.equal(el.getAttribute('aria-disabled'), 'false');
    listeners.keydown({ ...blockEvent, key: 'ArrowUp' });
    assert.equal(changes, 1);
    assert.ok(fader.value > disabledValue);
  } finally {
    if (previousResizeObserver === undefined) delete global.ResizeObserver;
    else global.ResizeObserver = previousResizeObserver;
  }

  // Búsqueda dentro de la pista
  assert.equal(seek.clampSeekPosition(-5, 120), 0);
  assert.equal(seek.clampSeekPosition(30, 120), 30);
  assert.equal(seek.clampSeekPosition(200, 120), 120);
  assert.equal(seek.clampSeekPosition(Number.NaN, 120), 0);
  assert.equal(seek.clampSeekPosition(30, -1), 0);
  assert.equal(seek.clampSeekPosition(30, null), 0);
  assert.equal(seek.clampSeekStart(120, 120), 119.999);
  assert.equal(seek.clampSeekStart(42.5, 120), 42.5);
  assert.equal(seek.clampSeekStart(5, 0), 0);
  assert.equal(seek.seekBy(60, -15, 120), 45);
  assert.equal(seek.seekBy(118, 5, 120), 120);
  assert.equal(seek.seekBy(5, -10, 120), 0);
  assert.equal(seek.seekBy(60, Number.NaN, 120), 60);
  assert.equal(seek.seekFraction(0.5, 200), 100);
  assert.equal(seek.seekFraction(2, 200), 200);
  assert.equal(seek.seekFraction(-1, 200), 0);
  assert.equal(seek.seekFraction(0.25, 0), 0);

  // AudioEngine.play con offset real y clamped
  const createdSources = [];
  const fakeGain = () => ({
    gain: {
      value: 1,
      cancelScheduledValues() {},
      setValueAtTime() {},
      linearRampToValueAtTime() {},
    },
    connect() {},
  });
  class FakeAudioContext {
    constructor() {
      this.currentTime = 0;
      this.sampleRate = 48000;
      this.state = 'running';
      this.destination = {};
    }
    createGain() { return fakeGain(); }
    createAnalyser() {
      return {
        fftSize: 0,
        smoothingTimeConstant: 0,
        frequencyBinCount: 32,
        connect() {},
        getFloatFrequencyData() {},
      };
    }
    createBufferSource() {
      const source = {
        buffer: null,
        startArgs: null,
        stopped: false,
        connect() {},
        disconnect() {},
        start(...args) { this.startArgs = args; },
        stop() { this.stopped = true; },
      };
      createdSources.push(source);
      return source;
    }
    close() {}
    resume() {}
  }

  const previousWindow = global.window;
  global.window = { AudioContext: FakeAudioContext };
  try {
    const engine = new AudioEngine();
    const buffer = { duration: 100 };
    const first = engine.play(3, buffer, 42.5);
    assert.deepEqual(first.startArgs, [0, 42.5]);
    const second = engine.play(4, buffer, 500);
    assert.deepEqual(second.startArgs, [0, 99.999]);
    const third = engine.play(5, { duration: 0 }, 10);
    assert.deepEqual(third.startArgs, [0, 0]);
    engine.stop(first);
    assert.equal(first.stopped, true);
    engine.close();
  } finally {
    if (previousWindow === undefined) delete global.window;
    else global.window = previousWindow;
  }

  console.log('Pruebas de controles y búsqueda: OK');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
