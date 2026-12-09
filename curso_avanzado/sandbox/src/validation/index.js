'use strict';

const config = require('../config');
const { FhirError } = require('../fhir');

/** Modo efectivo: header X-Sandbox-Validation-Mode (strict|lenient) o el default del servidor. */
function modeFor(req) {
  const h = String(req.get('X-Sandbox-Validation-Mode') || '').toLowerCase();
  return h === 'lenient' || h === 'strict' ? h : config.validationMode;
}

function strip(issues) {
  return issues.map(({ blocking, ...rest }) => rest);
}

/**
 * Aplica el modo de validación. Si hay errores lanza 422 con el OperationOutcome completo.
 * Devuelve los issues no bloqueantes (warnings/info) para informarlos en headers.
 */
function enforce(req, issues) {
  const { rejected, issues: resolved } = issues.resolve(modeFor(req));
  if (rejected) {
    const err = new FhirError(422, 'processing', `El recurso no conforma ${issues.profileName}`);
    err.issues = strip(resolved);
    throw err;
  }
  return strip(resolved);
}

/** Headers informativos con el resumen de la validación (no estándar, propios del sandbox). */
function validationHeaders(req, issues) {
  const w = issues.filter((i) => i.severity === 'warning').length;
  const inf = issues.filter((i) => i.severity === 'information').length;
  return {
    'X-Sandbox-Validation': `mode=${modeFor(req)}; warnings=${w}; information=${inf}`,
  };
}

module.exports = { enforce, modeFor, strip, validationHeaders };
