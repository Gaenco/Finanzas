// Único archivo que conoce el backend (Google Apps Script).
const ESPERA_MS = 30000;
const URL_VALIDA = /^https:\/\/script\.google\.com\/(a\/)?macros\/\S+\/exec$/;

export class ErrorApi extends Error {
  constructor(mensaje, codigo) {
    super(mensaje);
    this.codigo = codigo;
  }
}

export function urlValida(url) {
  if (URL_VALIDA.test(url)) return true;
  return location.hostname === 'localhost' && url === `${location.origin}/api`;
}

async function pedir({ url, clave }, accion, datos = {}) {
  let respuesta;
  try {
    // Cuerpo de texto y sin cabeceras: Apps Script no admite la verificación previa de CORS.
    respuesta = await fetch(url, {
      method: 'POST',
      body: JSON.stringify({ clave, accion, ...datos }),
      signal: AbortSignal.timeout(ESPERA_MS),
    });
  } catch {
    throw new ErrorApi('No se pudo conectar con la hoja.', 'SIN_CONEXION');
  }

  let resultado;
  try {
    resultado = await respuesta.json();
  } catch {
    throw new ErrorApi('Google no devolvió datos. Revisa que la aplicación web permita el acceso a "Cualquier usuario".', 'RESPUESTA_INVALIDA');
  }
  if (!resultado.ok) throw new ErrorApi(resultado.error, resultado.codigo);
  return resultado;
}

export const crear = (ajustes, movimientos) => pedir(ajustes, 'crear', { movimientos });
export const listar = (ajustes) => pedir(ajustes, 'listar');
