'use strict';

function bool(v, def) {
  if (v === undefined || v === '') return def;
  return ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase());
}
function int(v, def) {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : def;
}

module.exports = {
  port: int(process.env.PORT, 8080),
  // URL pública (p. ej. https://sihce-sandbox-xxxx.a.run.app). Si falta, se deriva de cada request.
  publicBaseUrl: (process.env.PUBLIC_BASE_URL || '').replace(/\/+$/, ''),
  // Hosts adicionales que se consideran "el propio sandbox" para resolver /dominio/... sin salir a la red
  // (Cloud Run expone dos URLs: https://SERVICIO-HASH.a.run.app y https://SERVICIO-NUM.REGION.run.app).
  sandboxHosts: (process.env.SANDBOX_HOSTS || '').split(',').map((h) => h.trim()).filter(Boolean),
  // strict: cualquier violación del perfil -> 422. lenient: solo las que rompen el flujo -> 422; el resto, warnings.
  validationMode: process.env.VALIDATION_MODE === 'lenient' ? 'lenient' : 'strict',
  // Simula el Canal X-BA: si es true, exige el header X-Road-Client (401 si falta).
  requireXRoadClient: bool(process.env.REQUIRE_XROAD_CLIENT, false),
  // memory | firestore
  storage: process.env.STORAGE === 'firestore' ? 'firestore' : 'memory',
  firestoreCollection: process.env.FIRESTORE_COLLECTION || 'sihce-sandbox',
  // Base Firestore con nombre (vacío = '(default)')
  firestoreDatabase: process.env.FIRESTORE_DATABASE || undefined,
  // Token para /admin/* (reset, seed). Sin token, /admin queda deshabilitado.
  adminToken: process.env.ADMIN_TOKEN || '',
  seed: bool(process.env.SEED, false),
  // Proxy ITI-68: permitir que SIHCE haga proxy pass a URLs externas (con protección SSRF).
  allowExternalFetch: bool(process.env.ALLOW_EXTERNAL_FETCH, true),
  externalFetchTimeoutMs: int(process.env.EXTERNAL_FETCH_TIMEOUT_MS, 8000),
  // Límites del sandbox (servicio abierto).
  maxJsonBytes: process.env.MAX_JSON_BYTES || '1mb',
  maxBinaryBytes: int(process.env.MAX_BINARY_BYTES, 512 * 1024),
  maxResources: int(process.env.MAX_RESOURCES, 50000),
  rateLimitPerMinute: int(process.env.RATE_LIMIT_PER_MINUTE, 300),
};
