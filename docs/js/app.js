import { TIPOS, CATEGORIAS, METODOS, CATEGORIA_POR_TIPO } from './config.js';
import { ajustarTamano, diaEnTexto, fechaLocal, leerMonto, moverMes, nuevoId, dinero, aCentavos } from './formato.js';
import * as store from './store.js';
import { urlValida } from './api.js';
import { configurado, sincronizar } from './sync.js';
import { pintarResumen } from './resumen.js';
import { exportarExcel } from './excel.js';

const $ = (id) => document.getElementById(id);
const VISTAS = { registrar: 'Registrar', resumen: 'Resumen', ajustes: 'Ajustes' };

let mesVisible = fechaLocal().slice(0, 7);
let sincronizando = false;
let ultimoError = null;
let omitidosAvisados = 0;

/* ---------- Navegación ---------- */

function mostrarVista() {
  const hash = location.hash.slice(1);
  const activa = hash in VISTAS ? hash : 'registrar';
  for (const nombre of Object.keys(VISTAS)) {
    $(`vista-${nombre}`).hidden = nombre !== activa;
    const enlace = document.querySelector(`.pestanas a[href="#${nombre}"]`);
    if (nombre === activa) enlace.setAttribute('aria-current', 'page');
    else enlace.removeAttribute('aria-current');
  }
  $('titulo').textContent = VISTAS[activa];
  document.body.dataset.vista = activa;
  if (activa === 'resumen') pintar(); // el ancho de la cifra se mide con la vista visible
  if (activa === 'ajustes') cargarAjustes();
  window.scrollTo(0, 0);
}

let temporizadorAviso;
function avisar(texto) {
  $('aviso').textContent = texto;
  $('aviso').hidden = false;
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => { $('aviso').hidden = true; }, 3500);
}

/* ---------- Sincronización ---------- */

function pintar() {
  pintarResumen(store.todos(), mesVisible, abrirRevision);

  const n = store.pendientes().length;
  const cola = n === 1 ? '1 sin enviar' : `${n} sin enviar`;
  const boton = $('estado-sync');
  let texto = 'Sincronizado';
  if (!configurado()) texto = 'Conectar con Google';
  else if (sincronizando) texto = 'Sincronizando…';
  else if (ultimoError) {
    const motivo = ultimoError.codigo === 'SIN_CONEXION' ? 'Sin conexión' : 'Error al sincronizar';
    texto = `${n ? cola : motivo}, reintentar`;
  }
  else if (n) texto = cola;
  boton.textContent = texto;
  boton.toggleAttribute('data-atencion', !sincronizando && (!configurado() || Boolean(ultimoError) || n > 0));
}

/** Nunca lanza: devuelve true si la hoja quedó al día. */
async function sincronizarYPintar() {
  if (!configurado()) return false;
  sincronizando = true;
  pintar();
  try {
    const { rechazados, omitidos } = await sincronizar();
    ultimoError = null;
    if (rechazados.length) avisar(`La hoja rechazó ${rechazados.length}: ${rechazados[0].error}`);
    else if (omitidos > omitidosAvisados) avisar(`Filas de la hoja con datos que no se entienden: ${omitidos}`);
    omitidosAvisados = omitidos;
    return true;
  } catch (error) {
    ultimoError = error;
    return false;
  } finally {
    sincronizando = false;
    pintar();
  }
}

/* ---------- Formulario ---------- */

function crearOpciones(contenedor, nombre, valores) {
  $(contenedor).replaceChildren(...valores.map((valor) => {
    const etiqueta = document.createElement('label');
    etiqueta.className = 'opcion';
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = nombre;
    radio.value = valor;
    const texto = document.createElement('span');
    texto.textContent = valor;
    etiqueta.append(radio, texto);
    return etiqueta;
  }));
}

const formulario = $('formulario');
const campos = formulario.elements;

function aplicarTipo() {
  const tipo = campos.tipo.value;
  document.body.dataset.tipo = tipo;
  // El indicador deslizante se coloca sobre el tipo elegido.
  $('opciones-tipo').style.setProperty('--elegido', TIPOS.indexOf(tipo));
  if (!$('guardar').classList.contains('hecho')) $('guardar').textContent = `Guardar ${tipo.toLowerCase()}`;
}

function elegirCategoriaPorDefecto() {
  // Asignar value = '' a un grupo de radios no desmarca nada: se recorre uno a uno.
  const porDefecto = CATEGORIA_POR_TIPO[campos.tipo.value];
  for (const radio of campos.categoria) radio.checked = radio.value === porDefecto;
  $('error-categoria').textContent = '';
}

function prepararFormulario() {
  crearOpciones('opciones-tipo', 'tipo', TIPOS);
  crearOpciones('opciones-categoria', 'categoria', CATEGORIAS);
  crearOpciones('opciones-metodo', 'metodo', METODOS);
  campos.tipo.value = 'Gasto';
  const ultimoMetodo = localStorage.getItem('fin.metodo');
  campos.metodo.value = METODOS.includes(ultimoMetodo) ? ultimoMetodo : 'Efectivo';
  campos.fecha.value = fechaLocal();
  aplicarTipo();

  formulario.addEventListener('change', (e) => {
    if (e.target.name === 'tipo') {
      aplicarTipo();
      elegirCategoriaPorDefecto();
    }
    if (e.target.name === 'categoria') $('error-categoria').textContent = '';
    if (e.target.name === 'fecha') $('error-fecha').textContent = '';
  });
  campos.monto.addEventListener('input', () => {
    $('error-monto').textContent = '';
    ajustarTamano(campos.monto);
  });
  document.fonts?.ready.then(() => { ajustarTamano(campos.monto); pintar(); });
  formulario.addEventListener('submit', guardar);
}

function guardar(e) {
  e.preventDefault();
  const monto = leerMonto(campos.monto.value);
  const categoria = campos.categoria.value;
  const fecha = campos.fecha.value;

  $('error-monto').textContent = monto ? '' : 'Escribe un monto mayor que 0, por ejemplo 12.50';
  $('error-categoria').textContent = categoria ? '' : 'Elige una categoría';
  $('error-fecha').textContent = fecha ? '' : 'Elige una fecha';
  if (!monto) return campos.monto.focus();
  if (!categoria) return campos.categoria[0].focus();
  if (!fecha) return campos.fecha.focus();

  const movimiento = {
    id: nuevoId(),
    fecha,
    tipo: campos.tipo.value,
    categoria,
    monto,
    metodo_pago: campos.metodo.value,
    nota: campos.nota.value.trim(),
    origen: 'Manual',
    estado: 'Confirmado',
  };
  try {
    store.agregar(movimiento);
    localStorage.setItem('fin.metodo', movimiento.metodo_pago);
  } catch {
    return avisar('No se guardó: el celular no tiene espacio para la app');
  }

  document.activeElement?.blur();
  campos.monto.value = '';
  ajustarTamano(campos.monto);
  campos.nota.value = '';
  campos.fecha.value = fechaLocal();
  campos.tipo.value = 'Gasto'; // lo más frecuente; evita repetir un tipo sin querer
  aplicarTipo();
  elegirCategoriaPorDefecto();
  window.scrollTo(0, 0);
  avisar(`Guardado: ${movimiento.tipo}, ${dinero(aCentavos(monto))} en ${categoria}`);
  confirmarGuardado();
  pintar();
  sincronizarYPintar();
}

let temporizadorGuardado;
/** El botón confirma con una marca durante un momento y vuelve a su texto. */
function confirmarGuardado() {
  const boton = $('guardar');
  clearTimeout(temporizadorGuardado);
  boton.classList.remove('hecho');
  void boton.offsetWidth; // reinicia la animación si se guarda dos veces seguidas
  boton.classList.add('hecho');
  boton.textContent = 'Guardado';
  navigator.vibrate?.(12);
  temporizadorGuardado = setTimeout(() => {
    boton.classList.remove('hecho');
    aplicarTipo();
  }, 1200);
}

/* ---------- Compras automáticas por revisar ---------- */

let enRevision = null;

function abrirRevision(movimiento) {
  enRevision = movimiento;
  $('revisar-comercio').textContent = movimiento.nota || 'Compra';
  $('revisar-detalle').textContent =
    `${dinero(aCentavos(movimiento.monto))}, ${diaEnTexto(movimiento.fecha).toLowerCase()}, ${movimiento.metodo_pago.toLowerCase()}`;
  $('dialogo-revisar').showModal();
}

function prepararRevision() {
  $('revisar-categorias').replaceChildren(...CATEGORIAS.map((categoria) => {
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.textContent = categoria;
    boton.addEventListener('click', () => confirmarRevision(categoria));
    return boton;
  }));
  $('revisar-cerrar').addEventListener('click', () => $('dialogo-revisar').close());
}

function confirmarRevision(categoria) {
  const { pendiente, ...movimiento } = enRevision;
  $('dialogo-revisar').close();
  try {
    store.agregar({ ...movimiento, categoria, estado: 'Confirmado' });
  } catch {
    return avisar('No se guardó: el celular no tiene espacio para la app');
  }
  avisar(`Guardado: ${movimiento.nota || 'compra'} en ${categoria}`);
  pintar();
  sincronizarYPintar();
}

/* ---------- Excel ---------- */

async function exportar() {
  const boton = $('exportar');
  boton.disabled = true;
  try {
    const alDia = await sincronizarYPintar();
    const movimientos = store.todos();
    if (!movimientos.length) return avisar('Aún no hay movimientos para exportar');
    await exportarExcel(movimientos);
    avisar(alDia || !configurado() ? 'finanzas.xlsx descargado' : 'Descargado con los datos de este celular, sin conexión a la hoja');
  } catch (error) {
    avisar(error.message);
  } finally {
    boton.disabled = false;
  }
}

/* ---------- Ajustes ---------- */

function cargarAjustes() {
  const { url, clave } = store.ajustes();
  $('api-url').value = url;
  $('api-clave').value = clave;
  $('ayuda-ajustes').textContent = configurado()
    ? 'Tus movimientos se guardan en tu hoja de Google.'
    : 'Mientras no conectes tu hoja de Google, los movimientos se guardan solo en este celular. Al conectarla se enviarán todos.';
}

async function conectar(e) {
  e.preventDefault();
  const url = $('api-url').value.trim();
  const clave = $('api-clave').value.trim();
  const resultado = $('resultado-ajustes');
  const informar = (texto, esError) => {
    resultado.textContent = texto;
    resultado.toggleAttribute('data-error', esError);
  };

  if (!urlValida(url)) return informar('La URL debe empezar por https://script.google.com/macros/ y terminar en /exec', true);
  if (!clave) return informar('Escribe la clave que te mostró Apps Script', true);

  store.guardarAjustes({ url, clave });
  $('conectar').disabled = true;
  informar('Conectando…', false);
  const bien = await sincronizarYPintar();
  $('conectar').disabled = false;
  cargarAjustes();
  if (bien) informar('Conectado. Tus movimientos ya están en la hoja.', false);
  else informar(ultimoError.message, true);
}

/* ---------- Arranque ---------- */

prepararFormulario();
prepararRevision();
$('exportar').addEventListener('click', exportar);
$('form-ajustes').addEventListener('submit', conectar);
$('ver-clave').addEventListener('change', (e) => { $('api-clave').type = e.target.checked ? 'text' : 'password'; });
$('mes-anterior').addEventListener('click', () => { mesVisible = moverMes(mesVisible, -1); pintar(); });
$('mes-siguiente').addEventListener('click', () => { mesVisible = moverMes(mesVisible, 1); pintar(); });
$('estado-sync').addEventListener('click', async () => {
  if (!configurado()) location.hash = 'ajustes';
  else if (!(await sincronizarYPintar())) avisar(ultimoError.message);
});

// Si la app queda abierta de un día para otro, la fecha por defecto debe avanzar.
let hoy = fechaLocal();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const ahora = fechaLocal();
  if (ahora !== hoy) {
    if (campos.fecha.value === hoy) campos.fecha.value = ahora;
    if (mesVisible === hoy.slice(0, 7)) mesVisible = ahora.slice(0, 7);
    hoy = ahora;
  }
  sincronizarYPintar();
});
window.addEventListener('online', sincronizarYPintar);
window.addEventListener('hashchange', mostrarVista);

mostrarVista();
pintar();
sincronizarYPintar();

navigator.storage?.persist?.();
// En localhost serviría archivos viejos al desarrollar. Para probarlo: ?sw
if (location.hostname !== 'localhost' || location.search === '?sw') navigator.serviceWorker?.register('sw.js');
