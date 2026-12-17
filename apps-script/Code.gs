/**
 * API de AppFinanzas. Se pega en la hoja de Google: Extensiones → Apps Script.
 * 1) Ejecuta `configurar` una vez: crea la hoja y muestra tu clave en el registro.
 * 2) Publica como aplicación web. Los pasos completos están en README.md.
 */

const NOMBRE_HOJA = 'Movimientos';
const COLUMNAS = ['id', 'fecha', 'tipo', 'categoria', 'monto', 'metodo_pago', 'nota', 'origen', 'estado'];
const FORMATOS = ['@', 'yyyy-mm-dd', '@', '@', '0.00', '@', '@', '@', '@'];

// Deben coincidir con docs/js/config.js
const TIPOS = ['Ingreso', 'Gasto', 'Ahorro', 'Inversión'];
const CATEGORIAS = ['Alimentación', 'Transporte', 'Universidad', 'Gimnasio', 'Suscripciones', 'Ocio', 'Salario', 'Otros'];
const METODOS = ['Efectivo', 'Tarjeta Débito', 'Tarjeta Crédito', 'Transferencia'];
const ORIGENES = ['Manual', 'Automático'];
const ESTADOS = ['Confirmado', 'Por revisar'];

const MAX_POR_PETICION = 500;

/* ---------- Se ejecutan a mano desde el editor ---------- */

function configurar() {
  const libro = SpreadsheetApp.getActiveSpreadsheet();
  const propiedades = PropertiesService.getScriptProperties();
  propiedades.setProperty('LIBRO_ID', libro.getId());
  prepararHoja_(libro);
  if (!propiedades.getProperty('CLAVE')) propiedades.setProperty('CLAVE', generarClave_());
  Logger.log('Tu clave es: ' + propiedades.getProperty('CLAVE'));
}

/** Úsala si pierdes el celular: la clave anterior deja de funcionar. */
function cambiarClave() {
  const clave = generarClave_();
  PropertiesService.getScriptProperties().setProperty('CLAVE', clave);
  Logger.log('Tu nueva clave es: ' + clave);
}

/* ---------- API web ---------- */

function doGet() {
  return responder_({ ok: true, mensaje: 'API de AppFinanzas activa' });
}

function doPost(e) {
  try {
    const propiedades = PropertiesService.getScriptProperties();
    const clave = propiedades.getProperty('CLAVE');
    if (!clave) return error_('SIN_CONFIGURAR', 'Falta ejecutar la función configurar en Apps Script.');

    let peticion;
    try {
      peticion = JSON.parse(e.postData.contents);
    } catch (_) {
      return error_('PETICION_INVALIDA', 'La petición no es JSON válido.');
    }
    if (!peticion || peticion.clave !== clave) return error_('CLAVE_INVALIDA', 'La clave no es correcta.');

    const libro = SpreadsheetApp.openById(propiedades.getProperty('LIBRO_ID'));
    if (peticion.accion === 'crear') return responder_(crear_(libro, peticion.movimientos));
    if (peticion.accion === 'listar') return responder_(listar_(libro));
    return error_('PETICION_INVALIDA', 'Acción desconocida.');
  } catch (err) {
    console.error(err);
    return error_('ERROR_INTERNO', 'Error en Apps Script: ' + err.message);
  }
}

/** Devuelve los id guardados (incluidos los que ya existían) y los rechazados con su motivo. */
function crear_(libro, movimientos) {
  if (!Array.isArray(movimientos) || movimientos.length > MAX_POR_PETICION) {
    return { ok: false, codigo: 'PETICION_INVALIDA', error: 'Lista de movimientos no válida.' };
  }

  const bloqueo = LockService.getScriptLock();
  bloqueo.waitLock(20000);
  try {
    const hoja = prepararHoja_(libro);
    const ultima = hoja.getLastRow();
    const existentes = new Set(
      ultima > 1 ? hoja.getRange(2, 1, ultima - 1, 1).getValues().map((fila) => String(fila[0])) : []
    );
    const zona = libro.getSpreadsheetTimeZone();
    const guardados = [];
    const rechazados = [];
    const filas = [];

    movimientos.forEach((m) => {
      const problema = validar_(m);
      if (problema) {
        rechazados.push({ id: m && m.id, error: problema });
        return;
      }
      guardados.push(m.id);
      if (existentes.has(m.id)) return;
      existentes.add(m.id);
      filas.push([
        m.id,
        Utilities.parseDate(m.fecha, zona, 'yyyy-MM-dd'),
        m.tipo,
        m.categoria,
        Math.round(m.monto * 100) / 100,
        m.metodo_pago,
        textoSeguro_(m.nota || ''),
        m.origen,
        m.estado,
      ]);
    });

    if (filas.length) {
      const faltan = ultima + filas.length - hoja.getMaxRows();
      if (faltan > 0) hoja.insertRowsAfter(hoja.getMaxRows(), faltan);
      const rango = hoja.getRange(ultima + 1, 1, filas.length, COLUMNAS.length);
      rango.setNumberFormats(filas.map(() => FORMATOS));
      rango.setValues(filas);
      SpreadsheetApp.flush();
    }
    return { ok: true, guardados: guardados, rechazados: rechazados };
  } finally {
    bloqueo.releaseLock();
  }
}

/** Lee toda la hoja. Las filas editadas a mano que no se entienden se cuentan en `omitidos`. */
function listar_(libro) {
  const hoja = prepararHoja_(libro);
  const ultima = hoja.getLastRow();
  if (ultima < 2) return { ok: true, movimientos: [], omitidos: 0 };

  const zona = libro.getSpreadsheetTimeZone();
  const movimientos = [];
  let omitidos = 0;

  hoja.getRange(2, 1, ultima - 1, COLUMNAS.length).getValues().forEach((fila, i) => {
    if (fila.every((celda) => celda === '')) return;
    const m = {
      id: String(fila[0]) || 'fila-' + (i + 2),
      fecha: esFecha_(fila[1]) ? Utilities.formatDate(fila[1], zona, 'yyyy-MM-dd') : String(fila[1]).trim(),
      tipo: String(fila[2]).trim(),
      categoria: String(fila[3]).trim() || 'Otros',
      monto: fila[4],
      metodo_pago: String(fila[5]).trim(),
      nota: String(fila[6]).replace(/^'(?=[=+\-@'])/, ''),
      origen: String(fila[7]) || 'Manual',
      estado: String(fila[8]) || 'Confirmado',
    };
    const legible = /^\d{4}-\d{2}-\d{2}$/.test(m.fecha) && TIPOS.includes(m.tipo)
      && typeof m.monto === 'number' && m.monto > 0;
    if (legible) movimientos.push(m);
    else omitidos++;
  });
  return { ok: true, movimientos: movimientos, omitidos: omitidos };
}

/* ---------- Auxiliares ---------- */

function validar_(m) {
  if (!m || typeof m !== 'object') return 'Movimiento vacío';
  if (typeof m.id !== 'string' || !/^[\w-]{5,60}$/.test(m.id)) return 'Id no válido';
  if (!fechaValida_(m.fecha)) return 'Fecha no válida';
  if (!TIPOS.includes(m.tipo)) return 'Tipo no válido';
  if (!CATEGORIAS.includes(m.categoria)) return 'Categoría no válida';
  if (typeof m.monto !== 'number' || !(m.monto >= 0.01 && m.monto < 10000000)) return 'Monto no válido';
  if (!METODOS.includes(m.metodo_pago)) return 'Método de pago no válido';
  if (m.nota && (typeof m.nota !== 'string' || m.nota.length > 140)) return 'Nota demasiado larga';
  if (!ORIGENES.includes(m.origen)) return 'Origen no válido';
  if (!ESTADOS.includes(m.estado)) return 'Estado no válido';
  return null;
}

function fechaValida_(texto) {
  if (typeof texto !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const [a, m, d] = texto.split('-').map(Number);
  const fecha = new Date(Date.UTC(a, m - 1, d));
  return fecha.getUTCMonth() === m - 1 && fecha.getUTCDate() === d;
}

function esFecha_(valor) {
  return Object.prototype.toString.call(valor) === '[object Date]' && !isNaN(valor);
}

/** Evita que una nota que empieza por =, +, - o @ se ejecute como fórmula. */
function textoSeguro_(texto) {
  return /^[=+\-@']/.test(texto) ? "'" + texto : texto;
}

function prepararHoja_(libro) {
  const existente = libro.getSheetByName(NOMBRE_HOJA);
  if (existente && existente.getLastRow() > 0) return existente;
  const hoja = existente || libro.insertSheet(NOMBRE_HOJA);
  hoja.getRange(1, 1, 1, COLUMNAS.length).setValues([COLUMNAS]).setFontWeight('bold');
  hoja.setFrozenRows(1);
  return hoja;
}

/** 16 caracteres sin letras ambiguas, fácil de escribir en el celular. */
function generarClave_() {
  const letras = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    Utilities.getUuid() + Utilities.getUuid()
  );
  const texto = bytes.slice(0, 16).map((b) => letras[(b + 256) % letras.length]).join('');
  return texto.match(/.{4}/g).join('-');
}

function error_(codigo, mensaje) {
  return responder_({ ok: false, codigo: codigo, error: mensaje });
}

function responder_(datos) {
  return ContentService.createTextOutput(JSON.stringify(datos)).setMimeType(ContentService.MimeType.JSON);
}
