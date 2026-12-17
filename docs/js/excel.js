import { COLUMNAS, TIPOS } from './config.js';
import { totalesDelMes } from './resumen.js';

const ANCHOS = [22, 12, 11, 15, 11, 16, 36, 12, 13];

// La librería pesa 280 KB: se carga solo al exportar.
function cargarLibreria() {
  if (window.XLSX) return Promise.resolve();
  return new Promise((listo, fallo) => {
    const script = document.createElement('script');
    script.src = 'vendor/xlsx.mini.min.js';
    script.onload = listo;
    script.onerror = () => {
      script.remove();
      fallo(new Error('No se pudo cargar la librería de Excel.'));
    };
    document.head.append(script);
  });
}

/** Número de serie de Excel, para que la celda sea una fecha de verdad. */
function celdaFecha(fecha) {
  const [a, m, d] = fecha.split('-').map(Number);
  return { t: 'n', v: Date.UTC(a, m - 1, d) / 86400000 + 25569, z: 'yyyy-mm-dd' };
}
const celdaMonto = (v) => ({ t: 'n', v, z: '0.00' });

export async function exportarExcel(movimientos) {
  await cargarLibreria();
  const { utils, writeFile } = window.XLSX;
  const ordenados = [...movimientos].reverse();

  const filas = ordenados.map((m) => COLUMNAS.map((c) => {
    if (c === 'fecha') return celdaFecha(m.fecha);
    if (c === 'monto') return celdaMonto(m.monto);
    return { t: 's', v: String(m[c] ?? '') };
  }));
  const hoja = utils.aoa_to_sheet([COLUMNAS, ...filas]);
  hoja['!cols'] = ANCHOS.map((wch) => ({ wch }));
  hoja['!autofilter'] = { ref: hoja['!ref'] };

  const meses = [...new Set(ordenados.map((m) => m.fecha.slice(0, 7)))];
  const porMes = meses.map((mes) => {
    const { totales, disponible } = totalesDelMes(ordenados, mes);
    return [mes, ...TIPOS.map((t) => celdaMonto(totales[t] / 100)), celdaMonto(disponible / 100)];
  });
  const resumen = utils.aoa_to_sheet([['mes', 'ingresos', 'gastos', 'ahorro', 'inversion', 'disponible'], ...porMes]);
  resumen['!cols'] = Array(6).fill({ wch: 12 });

  const libro = utils.book_new();
  utils.book_append_sheet(libro, hoja, 'Movimientos');
  utils.book_append_sheet(libro, resumen, 'Resumen');
  writeFile(libro, 'finanzas.xlsx');
}
