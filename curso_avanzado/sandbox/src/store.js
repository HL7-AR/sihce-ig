'use strict';

/**
 * Almacén versionado en memoria con persistencia opcional en Firestore (write-through).
 * Cada recurso conserva su historial completo (meta.versionId incremental).
 *
 * Con STORAGE=firestore el estado se carga al iniciar y cada escritura se replica.
 * Pensado para correr con --max-instances=1 en Cloud Run (una sola fuente de verdad en memoria).
 */

const crypto = require('crypto');
const config = require('./config');
const { clone, FhirError } = require('./fhir');

class Store {
  constructor() {
    this.data = new Map(); // type -> Map(id -> versions[])
    this.backend = null;
    this.pending = Promise.resolve();
    this.lastTs = 0;
  }

  /** Timestamps estrictamente crecientes: el MCC ordena versiones de Consent por lastUpdated. */
  _now() {
    const t = Math.max(Date.now(), this.lastTs + 1);
    this.lastTs = t;
    return new Date(t).toISOString();
  }

  async init() {
    if (config.storage !== 'firestore') return;
    let Firestore;
    try {
      ({ Firestore } = require('@google-cloud/firestore'));
    } catch (e) {
      throw new Error('STORAGE=firestore requiere el paquete @google-cloud/firestore');
    }
    const db = new Firestore({ ignoreUndefinedProperties: true, ...(config.firestoreDatabase ? { databaseId: config.firestoreDatabase } : {}) });
    this.backend = db.collection(config.firestoreCollection);
    const snap = await this.backend.get();
    let n = 0;
    snap.forEach((doc) => {
      const { type, id, versions } = doc.data();
      this._map(type).set(id, JSON.parse(versions));
      n += 1;
    });
    console.log(JSON.stringify({ msg: 'firestore: estado cargado', resources: n }));
  }

  _map(type) {
    if (!this.data.has(type)) this.data.set(type, new Map());
    return this.data.get(type);
  }

  _persist(type, id) {
    if (!this.backend) return;
    const key = `${type}__${id}`.replace(/\//g, '~');
    const versions = this._map(type).get(id);
    const op = versions
      ? this.backend.doc(key).set({ type, id, versions: JSON.stringify(versions) })
      : this.backend.doc(key).delete();
    this.pending = this.pending
      .then(() => op)
      .catch((err) => console.error(JSON.stringify({ msg: 'firestore: error de escritura', key, error: String(err) })));
  }

  count() {
    let n = 0;
    for (const m of this.data.values()) n += m.size;
    return n;
  }

  _checkCapacity() {
    if (this.count() >= config.maxResources) {
      throw new FhirError(507, 'too-costly', 'El sandbox alcanzó su capacidad máxima de recursos. Avisá al docente para que lo reinicie.');
    }
  }

  newId() {
    return crypto.randomUUID();
  }

  create(type, resource, id) {
    this._checkCapacity();
    const m = this._map(type);
    const rid = id || resource.id || this.newId();
    if (m.has(rid)) throw new FhirError(409, 'duplicate', `${type}/${rid} ya existe`);
    const r = clone(resource);
    r.id = rid;
    r.meta = { ...(r.meta || {}), versionId: '1', lastUpdated: this._now() };
    m.set(rid, [r]);
    this._persist(type, rid);
    return clone(r);
  }

  update(type, id, resource) {
    const m = this._map(type);
    const versions = m.get(id);
    if (!versions) throw new FhirError(404, 'not-found', `${type}/${id} no existe`);
    const prev = versions[versions.length - 1];
    const r = clone(resource);
    r.id = id;
    r.meta = {
      ...(r.meta || {}),
      versionId: String(parseInt(prev.meta.versionId, 10) + 1),
      lastUpdated: this._now(),
    };
    versions.push(r);
    this._persist(type, id);
    return clone(r);
  }

  has(type, id) {
    return this._map(type).has(id);
  }

  get(type, id) {
    const versions = this._map(type).get(id);
    return versions ? clone(versions[versions.length - 1]) : null;
  }

  getVersion(type, id, vid) {
    const versions = this._map(type).get(id);
    if (!versions) return null;
    const v = versions.find((r) => r.meta.versionId === String(vid));
    return v ? clone(v) : null;
  }

  history(type, id) {
    const versions = this._map(type).get(id);
    return versions ? clone(versions) : null;
  }

  /** Recursos vigentes (última versión). No clona: usar solo para lectura/filtrado. */
  all(type) {
    return Array.from(this._map(type).values(), (v) => v[v.length - 1]);
  }

  async reset() {
    const keys = [];
    for (const [type, m] of this.data) for (const id of m.keys()) keys.push([type, id]);
    this.data.clear();
    for (const [type, id] of keys) this._persist(type, id);
    await this.pending;
  }

  async flush() {
    await this.pending;
  }
}

module.exports = new Store();
