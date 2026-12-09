'use strict';

/**
 * GET saliente con protección SSRF para el proxy pass ITI-68.
 * El sandbox es público y sin autorización: un alumno podría registrar una URL interna
 * (metadata server de GCP, localhost, red privada). Se valida CADA dirección resuelta en el
 * momento de conectar (lookup propio), lo que también cubre DNS rebinding. No sigue redirects.
 */

const http = require('http');
const https = require('https');
const dns = require('dns');
const net = require('net');
const { Transform } = require('stream');

const MAX_BYTES = 10 * 1024 * 1024;

function isBlockedIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224 || (a === 192 && b === 0)
      || (a === 198 && (b === 18 || b === 19));
  }
  const v = ip.toLowerCase();
  if (v.startsWith('::ffff:')) return isBlockedIp(v.slice(7));
  return v === '::' || v === '::1' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe8')
    || v.startsWith('fe9') || v.startsWith('fea') || v.startsWith('feb') || v.startsWith('ff');
}

function guardedLookup(hostname, options, cb) {
  dns.lookup(hostname, { ...options, all: true }, (err, addrs) => {
    if (err) return cb(err);
    const list = Array.isArray(addrs) ? addrs : [{ address: addrs, family: options.family }];
    const bad = list.find((a) => isBlockedIp(a.address));
    if (bad) return cb(Object.assign(new Error(`Destino bloqueado (${bad.address}): red privada o reservada`), { code: 'SSRF_BLOCKED' }));
    if (options.all) return cb(null, list);
    return cb(null, list[0].address, list[0].family);
  });
}

/**
 * @returns {Promise<{status:number, headers:object, stream:import('stream').Readable}>}
 */
function safeGet(urlString, { accept, timeoutMs }) {
  return new Promise((resolve, reject) => {
    let url;
    try {
      url = new URL(urlString);
    } catch (e) {
      return reject(Object.assign(new Error('URL inválida'), { code: 'BAD_URL' }));
    }
    if (!['http:', 'https:'].includes(url.protocol)) return reject(Object.assign(new Error('Solo http/https'), { code: 'BAD_URL' }));
    if (/^(metadata|metadata\.google\.internal)$/i.test(url.hostname)) return reject(Object.assign(new Error('Destino bloqueado'), { code: 'SSRF_BLOCKED' }));
    if (net.isIP(url.hostname.replace(/^\[|\]$/g, '')) && isBlockedIp(url.hostname.replace(/^\[|\]$/g, ''))) {
      return reject(Object.assign(new Error('Destino bloqueado: IP privada o reservada'), { code: 'SSRF_BLOCKED' }));
    }
    const lib = url.protocol === 'https:' ? https : http;
    const req = lib.get(url, {
      lookup: guardedLookup,
      headers: { Accept: accept || '*/*', 'User-Agent': 'sihce-sandbox-proxy/1.0' },
      timeout: timeoutMs,
    }, (res) => {
      let bytes = 0;
      const limiter = new Transform({
        transform(chunk, enc, cb) {
          bytes += chunk.length;
          if (bytes > MAX_BYTES) {
            res.destroy();
            return cb(Object.assign(new Error('Documento demasiado grande'), { code: 'TOO_LARGE' }));
          }
          return cb(null, chunk);
        },
      });
      res.on('error', (e) => limiter.destroy(e));
      resolve({ status: res.statusCode, headers: res.headers, stream: res.pipe(limiter) });
    });
    req.on('timeout', () => req.destroy(Object.assign(new Error('Timeout del custodio'), { code: 'TIMEOUT' })));
    req.on('error', reject);
    return undefined;
  });
}

module.exports = { safeGet, isBlockedIp };
