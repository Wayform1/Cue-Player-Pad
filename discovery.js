'use strict';

// Descubrimiento de otras instancias de CUE PLAYER PAD en la red local.
// Cada instancia escucha sondas UDP en DISCOVERY_PORT y responde con sus
// puertos HTTP/HTTPS. Quien busca abre un socket efímero, lanza la sonda en
// difusión y reúne las respuestas durante un tiempo limitado.

const crypto = require('node:crypto');
const dgram = require('node:dgram');
const net = require('node:net');
const os = require('node:os');

const APP_ID = 'CUE PLAYER PAD';
const PROTOCOL = 'cue-player-pad-discovery';
const PROTOCOL_VERSION = 1;
const DEFAULT_PORT = 8790;
const DEFAULT_TIMEOUT_MS = 2600;
const MIN_TIMEOUT_MS = 500;
const MAX_TIMEOUT_MS = 10000;
const PROBE_INTERVAL_MS = 650;
const MAX_PACKET_BYTES = 2048;
const REPLY_LIMIT = 15;
const REPLY_WINDOW_MS = 1000;

function broadcastTargets() {
  const targets = new Set(['255.255.255.255']);

  for (const entries of Object.values(os.networkInterfaces())) {
    for (const entry of entries || []) {
      if (entry.family !== 'IPv4' || entry.internal) continue;
      const address = String(entry.address || '').split('.').map(Number);
      const mask = String(entry.netmask || '').split('.').map(Number);
      if (address.length !== 4 || mask.length !== 4) continue;
      if (!address.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)) continue;
      if (!mask.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)) continue;
      const directed = address.map((part, index) => ((part & mask[index]) | (~mask[index] & 255)));
      targets.add(directed.join('.'));
    }
  }

  return [...targets];
}

function cleanText(value, maxLength) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maxLength);
}

function validPort(value) {
  return Number.isInteger(value) && value >= 1 && value <= 65535;
}

function parsePacket(message) {
  if (!message || message.length === 0 || message.length > MAX_PACKET_BYTES) return null;
  let payload;
  try {
    payload = JSON.parse(message.toString('utf8'));
  } catch {
    return null;
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  if (payload.app !== APP_ID || payload.protocol !== PROTOCOL) return null;
  if (payload.v !== PROTOCOL_VERSION) return null;
  return payload;
}

function hostForUrl(address) {
  return net.isIPv6(address) ? `[${address}]` : address;
}

class DiscoveryService {
  constructor({
    getInfo,
    appVersion = '',
    instanceId = crypto.randomUUID(),
    port = DEFAULT_PORT,
  } = {}) {
    this.getInfo = typeof getInfo === 'function' ? getInfo : () => null;
    this.appVersion = cleanText(String(appVersion || ''), 40);
    this.instanceId = instanceId;
    this.port = port;
    this.socket = null;
    this.error = null;
    this.replyBuckets = new Map();
  }

  get listening() {
    return Boolean(this.socket);
  }

  start() {
    if (this.socket) return Promise.resolve();
    this.error = null;

    return new Promise((resolve) => {
      const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      let settled = false;
      const settle = () => {
        if (settled) return;
        settled = true;
        resolve();
      };

      socket.on('error', (error) => {
        this.error = error instanceof Error ? error.message : String(error);
        if (this.socket === socket) this.socket = null;
        try {
          socket.close();
        } catch {
          // El socket ya estaba cerrado.
        }
        settle();
      });

      socket.on('message', (message, rinfo) => this.handleProbe(socket, message, rinfo));

      socket.bind(this.port, '0.0.0.0', () => {
        try {
          socket.setBroadcast(true);
        } catch {
          // Algunos sistemas no permiten difusión en este socket.
        }
        this.socket = socket;
        settle();
      });
    });
  }

  stop() {
    const socket = this.socket;
    this.socket = null;
    if (!socket) return;
    try {
      socket.close();
    } catch {
      // El socket ya estaba cerrado.
    }
  }

  allowedReply(address) {
    const now = Date.now();
    const bucket = this.replyBuckets.get(address);
    if (!bucket || now >= bucket.resetAt) {
      this.replyBuckets.set(address, { count: 1, resetAt: now + REPLY_WINDOW_MS });
      return true;
    }
    if (bucket.count >= REPLY_LIMIT) return false;
    bucket.count += 1;
    return true;
  }

  handleProbe(socket, message, rinfo) {
    if (!this.socket || socket !== this.socket) return;
    if (!rinfo || !rinfo.address || !validPort(rinfo.port)) return;

    const payload = parsePacket(message);
    if (!payload || payload.type !== 'discover') return;
    if (payload.id === this.instanceId) return;
    if (!this.allowedReply(rinfo.address)) return;

    const info = this.getInfo();
    if (!info || !info.enabled || !validPort(info.port)) return;

    const nonce = cleanText(payload.nonce, 64);
    if (!nonce) return;

    const reply = Buffer.from(JSON.stringify({
      app: APP_ID,
      protocol: PROTOCOL,
      v: PROTOCOL_VERSION,
      type: 'announce',
      id: this.instanceId,
      nonce,
      host: cleanText(os.hostname(), 80),
      version: this.appVersion,
      platform: process.platform,
      port: info.port,
      securePort: info.httpsAvailable && validPort(info.securePort) ? info.securePort : null,
    }));

    socket.send(reply, 0, reply.length, rinfo.port, rinfo.address, () => {
      // Si el solicitante desapareció, la sonda se ignora sin más.
    });
  }

  discover({ timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
    if (!this.socket) {
      return Promise.reject(new Error(this.error || 'El descubrimiento no está iniciado'));
    }

    const wait = Number.isFinite(Number(timeoutMs))
      ? Math.min(MAX_TIMEOUT_MS, Math.max(MIN_TIMEOUT_MS, Math.round(Number(timeoutMs))))
      : DEFAULT_TIMEOUT_MS;

    return new Promise((resolve, reject) => {
      const probe = dgram.createSocket({ type: 'udp4' });
      const nonce = crypto.randomBytes(12).toString('hex');
      const results = new Map();
      let finished = false;
      let interval = null;
      let timer = null;
      let bound = false;

      const cleanup = () => {
        clearInterval(interval);
        clearTimeout(timer);
        interval = null;
        timer = null;
        try {
          probe.close();
        } catch {
          // El socket ya estaba cerrado.
        }
      };

      const finish = (error = null) => {
        if (finished) return;
        finished = true;
        cleanup();
        if (error) {
          reject(error);
          return;
        }
        const hosts = [...results.values()].sort((a, b) => (
          (a.host || a.address).localeCompare(b.host || b.address, 'es')
          || a.address.localeCompare(b.address)
        ));
        resolve(hosts);
      };

      probe.on('error', (error) => {
        if (!bound) {
          finish(new Error(`No se pudo abrir el socket de descubrimiento: ${error.message}`));
          return;
        }
        finish();
      });

      probe.on('message', (message, rinfo) => {
        if (finished || !rinfo || !rinfo.address) return;
        const payload = parsePacket(message);
        if (!payload || payload.type !== 'announce') return;
        if (payload.nonce !== nonce) return;
        if (typeof payload.id !== 'string' || !payload.id || payload.id === this.instanceId) return;
        if (!validPort(payload.port)) return;

        const address = rinfo.address;
        const securePort = validPort(payload.securePort) ? payload.securePort : null;
        const entry = {
          id: payload.id,
          host: cleanText(payload.host, 80),
          address,
          port: payload.port,
          securePort,
          version: cleanText(payload.version, 40),
          platform: cleanText(payload.platform, 20),
          httpUrl: `http://${hostForUrl(address)}:${payload.port}/`,
          httpsUrl: securePort ? `https://${hostForUrl(address)}:${securePort}/` : null,
        };
        results.set(entry.id, entry);
      });

      probe.bind(0, '0.0.0.0', () => {
        bound = true;
        try {
          probe.setBroadcast(true);
        } catch {
          // La sonda puntual a cada dirección aún puede funcionar.
        }

        const packet = Buffer.from(JSON.stringify({
          app: APP_ID,
          protocol: PROTOCOL,
          v: PROTOCOL_VERSION,
          type: 'discover',
          id: this.instanceId,
          nonce,
        }));

        const sendProbe = () => {
          if (finished) return;
          for (const target of broadcastTargets()) {
            try {
              probe.send(packet, 0, packet.length, this.port, target, () => {
                // Algunas interfaces no permiten difusión; se prueban las demás.
              });
            } catch {
              // Se continúa con el resto de destinos.
            }
          }
        };

        sendProbe();
        interval = setInterval(sendProbe, PROBE_INTERVAL_MS);
        timer = setTimeout(() => finish(), wait);
      });
    });
  }
}

module.exports = {
  DiscoveryService,
  DEFAULT_PORT,
  DEFAULT_TIMEOUT_MS,
};
