import * as api from './api.js';
import * as store from './store.js';

const LOTE = 200;
let enCurso = null;

export const configurado = () => {
  const { url, clave } = store.ajustes();
  return Boolean(url && clave);
};

/** Envía la cola y descarga la hoja. Si ya hay una en curso, espera y vuelve a intentarlo. */
export async function sincronizar() {
  while (enCurso) await enCurso.catch(() => {});
  enCurso = ejecutar();
  try {
    return await enCurso;
  } finally {
    enCurso = null;
  }
}

async function ejecutar() {
  const ajustes = store.ajustes();
  const cola = store.pendientes();
  const rechazados = [];

  for (let i = 0; i < cola.length; i += LOTE) {
    const resultado = await api.crear(ajustes, cola.slice(i, i + LOTE));
    store.confirmar(resultado.guardados);
    rechazados.push(...resultado.rechazados);
  }

  const { movimientos, omitidos } = await api.listar(ajustes);
  store.reemplazar(movimientos);
  return { rechazados, omitidos };
}
