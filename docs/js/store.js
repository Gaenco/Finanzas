// Estado local: copia de la hoja, cola de envío y ajustes. Se lee siempre de
// localStorage para que dos pestañas abiertas no se pisen.
const CLAVES = { movimientos: 'fin.movimientos', pendientes: 'fin.pendientes', ajustes: 'fin.ajustes' };

function leer(clave, porDefecto) {
  try {
    return JSON.parse(localStorage.getItem(clave)) ?? porDefecto;
  } catch {
    return porDefecto;
  }
}
const escribir = (clave, valor) => localStorage.setItem(clave, JSON.stringify(valor));

export const ajustes = () => leer(CLAVES.ajustes, { url: '', clave: '' });
export const guardarAjustes = (valor) => escribir(CLAVES.ajustes, valor);

export const pendientes = () => leer(CLAVES.pendientes, []);
const confirmados = () => leer(CLAVES.movimientos, []);

/** Encola un movimiento. Con un id que ya existe, lo corrige (así se confirman los automáticos). */
export const agregar = (movimiento) =>
  escribir(CLAVES.pendientes, [...pendientes().filter((m) => m.id !== movimiento.id), movimiento]);

/** Pasa a la copia local los que el servidor confirmó. */
export function confirmar(ids) {
  const listos = new Set(ids);
  const cola = pendientes();
  escribir(CLAVES.movimientos, [...confirmados().filter((m) => !listos.has(m.id)), ...cola.filter((m) => listos.has(m.id))]);
  escribir(CLAVES.pendientes, cola.filter((m) => !listos.has(m.id)));
}

export const reemplazar = (movimientos) => escribir(CLAVES.movimientos, movimientos);

/** Todos los movimientos sin repetir, del más reciente al más antiguo. */
export function todos() {
  const porId = new Map(confirmados().map((m) => [m.id, m]));
  for (const m of pendientes()) porId.set(m.id, { ...m, pendiente: true });
  return [...porId.values()].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id));
}
