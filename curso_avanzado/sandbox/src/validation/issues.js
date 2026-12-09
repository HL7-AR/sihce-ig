'use strict';

/**
 * Colector de issues de validación.
 *  - error(..., {blocking:true}): rompe el flujo del sandbox (se rechaza siempre, en strict y en lenient).
 *  - error(...): violación del perfil; rechaza en modo strict, se degrada a warning en lenient.
 *  - warning(...) / info(...): buenas prácticas, nunca rechazan.
 */
class Issues {
  constructor(profileName) {
    this.profileName = profileName;
    this.list = [];
  }
  error(expression, diagnostics, opts = {}) {
    this.list.push({ severity: 'error', code: opts.code || 'invariant', expression, diagnostics, blocking: !!opts.blocking });
  }
  warning(expression, diagnostics, opts = {}) {
    this.list.push({ severity: 'warning', code: opts.code || 'business-rule', expression, diagnostics, blocking: false });
  }
  info(expression, diagnostics) {
    this.list.push({ severity: 'information', code: 'informational', expression, diagnostics, blocking: false });
  }
  /** Aplica el modo de validación y devuelve {rejected, issues} listos para OperationOutcome. */
  resolve(mode) {
    const issues = this.list.map((i) => {
      if (i.severity === 'error' && !i.blocking && mode === 'lenient') {
        return { ...i, severity: 'warning', diagnostics: `[lenient] ${i.diagnostics}` };
      }
      return i;
    });
    const rejected = issues.some((i) => i.severity === 'error');
    return { rejected, issues };
  }
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;
const arr = (v) => (Array.isArray(v) ? v : []);

// Formatos primitivos FHIR R4
const RE_DATE = /^([0-9]{4})(-(0[1-9]|1[0-2])(-(0[1-9]|[12][0-9]|3[01]))?)?$/;
const RE_DATETIME = /^([0-9]{4})(-(0[1-9]|1[0-2])(-(0[1-9]|[12][0-9]|3[01])(T([01][0-9]|2[0-3]):[0-5][0-9]:([0-5][0-9]|60)(\.[0-9]+)?(Z|(\+|-)((0[0-9]|1[0-3]):[0-5][0-9]|14:00)))?)?)?$/;
const RE_URI_ABS = /^https?:\/\/[^\s]+$/i;

module.exports = { Issues, isObj, isNonEmptyString, arr, RE_DATE, RE_DATETIME, RE_URI_ABS };
