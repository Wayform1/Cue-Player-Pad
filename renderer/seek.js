// Utilidades puras para moverse dentro de una pista.
// Se usan tanto en el motor de audio como en la interfaz y las pruebas.

const MAX_SEEK_SECONDS = 24 * 60 * 60;

export function safeDuration(duration) {
  const value = Number(duration);
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(value, MAX_SEEK_SECONDS);
}

export function clampSeekPosition(seconds, duration) {
  const length = safeDuration(duration);
  const value = Number(seconds);
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(length, value));
}

// Posición inicial válida para AudioBufferSourceNode.start(): nunca justo en
// el final, porque el búfer necesita al menos una muestra para sonar.
export function clampSeekStart(seconds, duration) {
  const length = safeDuration(duration);
  const position = clampSeekPosition(seconds, duration);
  return length > 0 ? Math.min(position, Math.max(0, length - 0.001)) : 0;
}

export function seekBy(current, delta, duration) {
  const step = Number(delta);
  return clampSeekPosition(Number(current) + (Number.isFinite(step) ? step : 0), duration);
}

export function seekFraction(fraction, duration) {
  const length = safeDuration(duration);
  const value = Number(fraction);
  const ratio = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
  return clampSeekPosition(ratio * length, length);
}
