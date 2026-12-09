'use strict';

/**
 * Contexto del solicitante. En producción lo aporta el Canal X-BA (certificados, subsistema
 * X-Road) y el JWT del dominio. En el sandbox NO hay autorización: el contexto se declara con
 * headers o con un JWT cuyo payload se lee SIN verificar firma.
 *
 *  X-Road-Client: DEV/GOB/12345/Cons-ALUMNO07           -> subsistema consumidor (auditoría)
 *  X-SIHCE-Organization: {uri-dominio}/Organization|{id} -> hospital solicitante (MCC etapas 2-3)
 *  Authorization: Bearer <jwt>  con claims organization_domain + organization_identifier
 */

const config = require('./config');
const { FhirError, parseToken } = require('./fhir');

function decodeJwtPayload(authHeader) {
  const m = /^Bearer\s+([A-Za-z0-9\-_]+)\.([A-Za-z0-9\-_]+)\.?([A-Za-z0-9\-_]*)$/.exec(authHeader || '');
  if (!m) return null;
  try {
    return JSON.parse(Buffer.from(m[2], 'base64url').toString('utf8'));
  } catch (e) {
    return null;
  }
}

function requesterContext(req) {
  const xroadClient = req.get('X-Road-Client') || null;
  const claims = decodeJwtPayload(req.get('Authorization'));
  let organization = null;
  let source = null;

  const hdr = req.get('X-SIHCE-Organization');
  if (hdr) {
    const t = parseToken(hdr);
    if (t && t.system && t.value) {
      organization = { system: t.system, value: t.value };
      source = 'header X-SIHCE-Organization';
    }
  }
  if (!organization && claims && claims.organization_identifier) {
    const dom = String(claims.organization_domain || '').replace(/\/+$/, '');
    organization = {
      system: dom ? `${dom}/Organization` : undefined,
      value: String(claims.organization_identifier),
    };
    source = 'JWT (claims organization_domain + organization_identifier, sin verificar)';
  }

  return {
    xroadClient,
    organization,
    organizationSource: source,
    purpose: (claims && claims.intent_reason) || req.get('X-SIHCE-Purpose') || null,
    claims,
    ip: req.get('X-Real-Ip') || req.ip,
  };
}

/** Middleware: adjunta req.ctx. */
function contextMiddleware(req, res, next) {
  req.ctx = requesterContext(req);
  return next();
}

/** Middleware de la API SIHCE: si está configurado, simula el 401 del Canal X-BA. */
function requireXBA(req, res, next) {
  if (config.requireXRoadClient && !req.ctx.xroadClient) {
    return next(new FhirError(401, 'login', 'Dominio no autenticado: falta el header X-Road-Client (simulación del Canal X-BA)'));
  }
  return next();
}

module.exports = { contextMiddleware, requireXBA, requesterContext, decodeJwtPayload };
