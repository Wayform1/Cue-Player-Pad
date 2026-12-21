'use strict';

// Prueba del descubrimiento UDP entre dos instancias simuladas.
// Uso: node tools/test-discovery.js

const assert = require('node:assert');
const { DiscoveryService } = require('../discovery');

const TEST_PORT = 18790;

async function main() {
  const infoA = { enabled: true, port: 8787, httpsAvailable: true, securePort: 8788 };
  const infoB = { enabled: true, port: 9787, httpsAvailable: false, securePort: null };

  const a = new DiscoveryService({
    getInfo: () => infoA,
    appVersion: '2.4.0',
    port: TEST_PORT,
  });
  const b = new DiscoveryService({
    getInfo: () => infoB,
    appVersion: '2.4.0-test',
    port: TEST_PORT,
  });

  await a.start();
  await b.start();
  assert.strictEqual(a.error, null, `A no pudo escuchar: ${a.error}`);
  assert.strictEqual(b.error, null, `B no pudo escuchar: ${b.error}`);

  try {
    const foundByA = await a.discover({ timeoutMs: 1800 });
    assert.strictEqual(foundByA.length, 1, `A debía encontrar 1 equipo y encontró ${foundByA.length}`);
    const host = foundByA[0];
    assert.strictEqual(host.id, b.instanceId);
    assert.strictEqual(host.port, 9787);
    assert.strictEqual(host.securePort, null);
    assert.strictEqual(host.version, '2.4.0-test');
    assert.match(host.httpUrl, /^http:\/\/[\d.]+:9787\/$/);
    assert.strictEqual(host.httpsUrl, null);

    const foundByB = await b.discover({ timeoutMs: 1800 });
    assert.strictEqual(foundByB.length, 1, `B debía encontrar 1 equipo y encontró ${foundByB.length}`);
    assert.strictEqual(foundByB[0].id, a.instanceId);
    assert.strictEqual(foundByB[0].port, 8787);
    assert.strictEqual(foundByB[0].securePort, 8788);
    assert.match(foundByB[0].httpsUrl, /^https:\/\/[\d.]+:8788\/$/);

    console.log('Descubrimiento OK:', foundByA[0], foundByB[0]);
  } finally {
    a.stop();
    b.stop();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
