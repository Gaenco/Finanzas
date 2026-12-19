const dolares = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const nombreMes = new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric' });
const diaCorto = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' });

const dos = (n) => String(n).padStart(2, '0');

export const aCentavos = (monto) => Math.round(monto * 100);
export const dinero = (centavos) => dolares.format(centavos / 100);

/** Fecha local AAAA-MM-DD (toISOString daría el día en UTC). */
export function fechaLocal(d = new Date()) {
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

export function nuevoId(d = new Date()) {
  const azar = [...crypto.getRandomValues(new Uint8Array(3))].map((b) => (b % 36).toString(36)).join('');
  const hora = `${dos(d.getHours())}${dos(d.getMinutes())}${dos(d.getSeconds())}`;
  return `${fechaLocal(d).replaceAll('-', '')}-${hora}-${azar}`;
}

/** Acepta "12", "12.5" o "12,50". Devuelve null si no es un monto válido. */
export function leerMonto(texto) {
  const limpio = texto.trim().replace(',', '.');
  if (!/^(\d{1,7}(\.\d{0,2})?|\.\d{1,2})$/.test(limpio)) return null;
  const monto = Number(limpio);
  return monto > 0 ? monto : null;
}

export function mesEnTexto(mes) {
  const [a, m] = mes.split('-').map(Number);
  return nombreMes.format(new Date(a, m - 1, 1));
}

export function moverMes(mes, pasos) {
  const [a, m] = mes.split('-').map(Number);
  return fechaLocal(new Date(a, m - 1 + pasos, 1)).slice(0, 7);
}

export function diaEnTexto(fecha) {
  const hoy = new Date();
  if (fecha === fechaLocal(hoy)) return 'Hoy';
  if (fecha === fechaLocal(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 1))) return 'Ayer';
  const [a, m, d] = fecha.split('-').map(Number);
  return diaCorto.format(new Date(a, m - 1, d));
}

/** Reduce la letra desde su tamaño en CSS lo justo para que el texto quepa en su caja. */
export function ajustarTamano(el, minimo = 22) {
  if (!el.clientWidth) return; // vista oculta: se ajusta al mostrarla
  el.style.fontSize = '';
  let tamano = parseFloat(getComputedStyle(el).fontSize);
  while (el.scrollWidth > el.clientWidth && tamano > minimo) {
    tamano -= 2;
    el.style.fontSize = `${tamano}px`;
  }
}
