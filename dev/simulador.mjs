// Ejecuta el Code.gs real sobre una hoja en memoria. Solo para desarrollo:
// imita la parte de Apps Script que usa el proyecto, no el servicio completo.
import { readFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import vm from 'node:vm';

const RUTAS = ['Code.gs', 'Correos.gs'].map((n) => new URL(`../apps-script/${n}`, import.meta.url));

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
        valores.forEach((v, i) => {
          const fila = (hoja.filas[f - 1 + i] ??= []);
          v.forEach((celda, j) => { fila[c - 1 + j] = celda; });
        });
        return this;
      },
      setNumberFormats() { return this; },
      setFontWeight() { return this; },
    };
  }
}

/** Correo como el del banco, con fecha de hace `minutos`. */
export function correoCompra({ monto, comercio, minutos = 5, tarjeta = 'débito', de = 'Avisos <avisos@banco.test>' }) {
  const cuando = new Date(Date.now() - minutos * 60e3);
  const [a, m, d, h, mi, s] = new Date(cuando - 6 * 3600e3).toISOString().match(/\d+/g);
  return {
    getDate: () => cuando,
    getFrom: () => de,
    getBody: () => '',
    getPlainBody: () => `Estimado(a):\n\nPor este medio desea informarle que su tarjeta de ${tarjeta} *0000* ha realizado\nuna compra por USD ${monto} en ${comercio}.\n\nFecha/Hora: ${d}/${m}/${a} ${h}:${mi}:${s}\n\nEn caso de no haber realizado esta transacción`,
  };
}

export function crearSimulador(clave = 'prueba', correos = []) {
  const hojas = {};
  const activadores = [];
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
    GmailApp: { search: () => correos.map((c) => ({ getMessages: () => [c] })) },
    ScriptApp: {
      getProjectTriggers: () => [...activadores],
      deleteTrigger: (t) => activadores.splice(activadores.indexOf(t), 1),
      newTrigger: (f) => ({ timeBased: () => ({ everyMinutes: () => ({ create: () => activadores.push({ getHandlerFunction: () => f }) }) }) }),
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      getUuid: randomUUID,
      computeDigest: (a, t) => [...new Int8Array(createHash(a).update(t).digest())],
      // El Salvador es UTC-6 todo el año.
      parseDate: (t) => new Date(`${t}T00:00:00-06:00`),
      formatDate(d, _, formato) {
        const dia = new Date(d.getTime() - 6 * 3600e3).toISOString().slice(0, 10);
        return formato === 'yyyyMMdd' ? dia.replaceAll('-', '') : dia;
      },
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (texto) => ({ texto, setMimeType() { return this; } }),
    },
  });
  for (const ruta of RUTAS) vm.runInContext(readFileSync(ruta, 'utf8'), contexto);
  contexto.configurar();
  return {
    hojas,
    correos,
    activadores,
    propiedades,
    contexto,
    publicar: (cuerpo) => contexto.doPost({ postData: { contents: cuerpo } }).texto,
  };
}
