// Ejecuta el Code.gs real sobre una hoja en memoria. Solo para desarrollo:
// imita la parte de Apps Script que usa el proyecto, no el servicio completo.
import { readFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import vm from 'node:vm';

const RUTA = new URL('../apps-script/Code.gs', import.meta.url);

class Hoja {
  filas = [];
  max = 1000;
  getLastRow() { return this.filas.length; }
  getMaxRows() { return this.max; }
  insertRowsAfter(_, n) { this.max += n; }
  setFrozenRows() {}
  getRange(f, c, nf, nc) {
    const hoja = this;
    return {
      getValues: () => Array.from({ length: nf }, (_, i) =>
        Array.from({ length: nc }, (_, j) => hoja.filas[f - 1 + i]?.[c - 1 + j] ?? '')),
      setValues(valores) {
        if (f - 1 + nf > hoja.max) throw new Error('El rango está fuera de la hoja');
        if (valores.length !== nf || valores.some((v) => v.length !== nc)) throw new Error('Tamaño de rango incorrecto');
        valores.forEach((v, i) => { hoja.filas[f - 1 + i] = [...v]; });
        return this;
      },
      setNumberFormats() { return this; },
      setFontWeight() { return this; },
    };
  }
}

export function crearSimulador(clave = 'prueba') {
  const hojas = {};
  const propiedades = { CLAVE: clave };
  const libro = {
    getId: () => 'libro-local',
    getSpreadsheetTimeZone: () => 'America/El_Salvador',
    getSheetByName: (n) => hojas[n] ?? null,
    insertSheet: (n) => (hojas[n] = new Hoja()),
  };
  const contexto = vm.createContext({
    console,
    Logger: { log() {} },
    SpreadsheetApp: { getActiveSpreadsheet: () => libro, openById: () => libro, flush() {} },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => propiedades[k] ?? null,
        setProperty: (k, v) => { propiedades[k] = v; },
      }),
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      getUuid: randomUUID,
      computeDigest: (a, t) => [...new Int8Array(createHash(a).update(t).digest())],
      // El Salvador es UTC-6 todo el año.
      parseDate: (t) => new Date(`${t}T00:00:00-06:00`),
      formatDate: (d) => new Date(d.getTime() - 6 * 3600e3).toISOString().slice(0, 10),
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (texto) => ({ texto, setMimeType() { return this; } }),
    },
  });
  vm.runInContext(readFileSync(RUTA, 'utf8'), contexto);
  contexto.configurar();
  return {
    hojas,
    propiedades,
    contexto,
    publicar: (cuerpo) => contexto.doPost({ postData: { contents: cuerpo } }).texto,
  };
}
