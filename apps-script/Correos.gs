/**
 * Registro automático de compras a partir de los correos del banco.
 * 1) Ejecuta `probarCorreos`: muestra lo que encuentra, sin guardar nada.
 * 2) Ejecuta `activarCorreos` una vez: revisará el correo cada 10 minutos.
 * Para detenerlo, ejecuta `desactivarCorreos`.
 */

const BUSQUEDA = '"ha realizado una compra por" newer_than:4d';
const DIAS_VENTANA = 4;
const DIAS_MEMORIA = 10;

// Ejemplo: "tarjeta de débito 0000 ha realizado una compra por USD 42.00 en COMERCIO. Fecha/Hora: 14/12/2026 11:50:49"
const PATRON_COMPRA = new RegExp(
  'tarjeta de (d[eé]bito|cr[eé]dito).{0,80}?ha realizado una compra por (?:USD|US\\$|\\$) ?([\\d,]+\\.\\d{2}) en (.+?)\\.? ?'
  + 'Fecha/Hora: ?(\\d{2})/(\\d{2})/(\\d{4}) (\\d{2}):(\\d{2}):(\\d{2})', 'i');

// Primera regla que coincide. Las categorías que elijas en la app tienen prioridad sobre estas.
const REGLAS = [
  [/UBER ?\*? ?EATS|PEDIDOS ?YA|HUGO|SUPER ?SELECTOS|WALMART|DESPENSA|PRICESMART|RESTAURANT|PIZZA|BURGER|MCDONALD|POLLO|STARBUCKS|CAFE/i, 'Alimentación'],
  [/UBER|INDRIVE|GASOLIN|PUMA|TEXACO|PARQUEO/i, 'Transporte'],
  [/NETFLIX|SPOTIFY|YOUTUBE|DISNEY|HBO|ICLOUD|GOOGLE ?\*|OPENAI|CLAUDE/i, 'Suscripciones'],
  [/CINEPOLIS|CINEMARK|STEAM|PLAYSTATION|XBOX|TICKET/i, 'Ocio'],
  [/UNIVERSIDAD/i, 'Universidad'],
  [/\bGYM\b|GIMNASIO|FITNESS/i, 'Gimnasio'],
];

/* ---------- Se ejecutan a mano desde el editor ---------- */

function probarCorreos() {
  const compras = buscarCompras_(null);
  if (!compras.length) {
    Logger.log('No encontré correos de compra de los últimos ' + DIAS_VENTANA + ' días.');
    return;
  }
  compras.forEach((c) => Logger.log(
    [c.fecha, 'USD ' + c.monto.toFixed(2), c.comercio, c.metodo_pago, 'de: ' + c.remitente].join(' | ')));
  Logger.log('Si los datos son correctos, ejecuta activarCorreos.');
}

/** Solo se aceptarán correos del remitente encontrado aquí, para que nadie pueda enviarte compras falsas. */
function activarCorreos() {
  const compras = buscarCompras_(null);
  if (!compras.length) throw new Error('Necesito al menos un correo de compra reciente para saber quién lo envía.');
  const remitentes = [...new Set(compras.map((c) => c.remitente))];
  if (remitentes.length > 1) throw new Error('Hay compras de varios remitentes: ' + remitentes.join(', ') + '. Borra los que no sean del banco.');

  PropertiesService.getScriptProperties().setProperty('REMITENTE', remitentes[0]);
  desactivarCorreos();
  ScriptApp.newTrigger('revisarCorreos').timeBased().everyMinutes(10).create();
  Logger.log('Activado. Remitente aceptado: ' + remitentes[0]);
  revisarCorreos();
}

function desactivarCorreos() {
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === 'revisarCorreos')
    .forEach((t) => ScriptApp.deleteTrigger(t));
}

/* ---------- Se ejecuta sola cada 10 minutos ---------- */

function revisarCorreos() {
  const propiedades = PropertiesService.getScriptProperties();
  const remitente = propiedades.getProperty('REMITENTE');
  if (!remitente) return;
  const compras = buscarCompras_(remitente);
  if (!compras.length) return;

  const bloqueo = LockService.getScriptLock();
  bloqueo.waitLock(20000);
  try {
    const libro = SpreadsheetApp.openById(propiedades.getProperty('LIBRO_ID'));
    const movimientos = listar_(libro).movimientos;
    const existentes = new Set(movimientos.map((m) => m.id));
    const vistos = leerVistos_();
    const usados = new Set(Object.values(vistos));
    const nuevos = [];

    compras.forEach((c) => {
      // `vistos` evita que reaparezca una compra que borraste de la hoja.
      if (c.id in vistos || existentes.has(c.id)) return;
      const manual = movimientos.find((m) => m.origen === 'Manual' && !usados.has(m.id) && mismaCompra_(m, c));
      if (manual) {
        vistos[c.id] = manual.id;
        usados.add(manual.id);
        return;
      }
      vistos[c.id] = '';
      existentes.add(c.id);
      const categoria = deducirCategoria_(c.comercio, movimientos);
      nuevos.push({
        id: c.id,
        fecha: c.fecha,
        tipo: 'Gasto',
        categoria: categoria || 'Otros',
        monto: c.monto,
        metodo_pago: c.metodo_pago,
        nota: c.comercio.slice(0, 140),
        origen: 'Automático',
        estado: categoria ? 'Confirmado' : 'Por revisar',
      });
    });

    if (nuevos.length) agregarFilas_(libro, nuevos);
    guardarVistos_(vistos);
  } finally {
    bloqueo.releaseLock();
  }
}

/* ---------- Auxiliares ---------- */

function buscarCompras_(remitente) {
  const desde = Date.now() - DIAS_VENTANA * 86400000;
  const compras = {};
  GmailApp.search(BUSQUEDA, 0, 100).forEach((hilo) => hilo.getMessages().forEach((mensaje) => {
    if (mensaje.getDate().getTime() < desde) return;
    const de = direccion_(mensaje.getFrom());
    if (remitente && de !== remitente) return;
    const compra = leerCompra_(mensaje.getPlainBody()) || leerCompra_(mensaje.getBody().replace(/<[^>]*>/g, ' '));
    if (compra) compras[compra.id] = Object.assign(compra, { remitente: de });
  }));
  return Object.values(compras).sort((a, b) => a.id.localeCompare(b.id));
}

function leerCompra_(cuerpo) {
  const texto = cuerpo.replace(/&nbsp;/g, ' ').replace(/&eacute;/g, 'é').replace(/&amp;/g, '&').replace(/[\s*]+/g, ' ');
  const p = texto.match(PATRON_COMPRA);
  if (!p) return null;
  const monto = Number(p[2].replace(/,/g, ''));
  const fecha = [p[6], p[5], p[4]].join('-');
  if (!fechaValida_(fecha) || !(monto > 0)) return null;
  return {
    // Sale de los datos de la compra: el mismo aviso recibido dos veces da el mismo id.
    id: 'correo-' + p[6] + p[5] + p[4] + '-' + p[7] + p[8] + p[9] + '-' + Math.round(monto * 100),
    fecha: fecha,
    monto: monto,
    comercio: p[3].trim(),
    metodo_pago: /^d/i.test(p[1]) ? 'Tarjeta Débito' : 'Tarjeta Crédito',
  };
}

function direccion_(de) {
  const entre = de.match(/<([^>]+)>/);
  return (entre ? entre[1] : de).trim().toLowerCase();
}

function mismaCompra_(a, b) {
  return a.tipo !== 'Ingreso' && a.fecha === b.fecha && a.metodo_pago === b.metodo_pago
    && Math.round(a.monto * 100) === Math.round(b.monto * 100);
}

/** Primero lo que ya confirmaste para ese comercio; si no hay, las reglas. */
function deducirCategoria_(comercio, movimientos) {
  const nombre = nombreComercio_(comercio);
  const previos = movimientos.filter((m) => m.origen === 'Automático' && m.estado === 'Confirmado'
    && nombreComercio_(m.nota) === nombre);
  if (previos.length) return previos[previos.length - 1].categoria;
  const regla = REGLAS.find((r) => r[0].test(comercio));
  return regla ? regla[1] : null;
}

/** Sin el número de sucursal o terminal del final. */
function nombreComercio_(texto) {
  return texto.toUpperCase().replace(/[\s#-]*\d+$/, '').trim();
}

/** { idCorreo: idManual }. Vacío si la compra se registró desde el correo. */
function leerVistos_() {
  return JSON.parse(PropertiesService.getScriptProperties().getProperty('VISTOS') || '{}');
}

function guardarVistos_(vistos) {
  const limite = Utilities.formatDate(new Date(Date.now() - DIAS_MEMORIA * 86400000), 'GMT', 'yyyyMMdd');
  const recientes = Object.keys(vistos).filter((id) => id.slice(7, 15) >= limite);
  const datos = {};
  recientes.forEach((id) => { datos[id] = vistos[id]; });
  PropertiesService.getScriptProperties().setProperty('VISTOS', JSON.stringify(datos));
}
