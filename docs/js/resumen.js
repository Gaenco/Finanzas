import { TIPOS } from './config.js';
import { aCentavos, dinero, diaEnTexto, mesEnTexto } from './formato.js';

const PLURAL = { Ingreso: 'Ingresos', Gasto: 'Gastos', Ahorro: 'Ahorro', 'Inversión': 'Inversión' };

/** Totales en centavos de un mes AAAA-MM, más lo disponible. */
export function totalesDelMes(movimientos, mes) {
  const totales = Object.fromEntries(TIPOS.map((t) => [t, 0]));
  for (const m of movimientos) {
    if (m.fecha.startsWith(mes)) totales[m.tipo] += aCentavos(m.monto);
  }
  const disponible = totales.Ingreso - totales.Gasto - totales.Ahorro - totales['Inversión'];
  return { totales, disponible };
}

function crear(etiqueta, texto) {
  const el = document.createElement(etiqueta);
  if (texto !== undefined) el.textContent = texto;
  return el;
}

export function pintarResumen(movimientos, mes) {
  const { totales, disponible } = totalesDelMes(movimientos, mes);
  document.getElementById('mes-nombre').textContent = mesEnTexto(mes);

  const cifra = document.getElementById('disponible');
  cifra.textContent = dinero(disponible);
  cifra.toggleAttribute('data-negativo', disponible < 0);

  const mayor = Math.max(...Object.values(totales), 1);
  document.getElementById('totales').replaceChildren(...TIPOS.map((tipo) => {
    const li = crear('li');
    li.dataset.tipo = tipo;
    const barra = crear('div');
    barra.className = 'barra';
    const relleno = crear('i');
    relleno.style.width = `${(totales[tipo] / mayor) * 100}%`;
    barra.append(relleno);
    li.append(crear('span', PLURAL[tipo]), crear('strong', dinero(totales[tipo])), barra);
    return li;
  }));

  const ultimos = movimientos.slice(0, 10);
  document.getElementById('sin-movimientos').hidden = ultimos.length > 0;
  document.getElementById('movimientos').replaceChildren(...ultimos.map((m) => {
    const li = crear('li');
    li.dataset.tipo = m.tipo;
    const signo = m.tipo === 'Ingreso' ? '+' : '−';
    const detalle = [m.nota, m.metodo_pago, m.pendiente && 'Sin enviar', m.estado === 'Por revisar' && 'Por revisar'];
    const categoria = m.tipo === 'Ingreso' || m.tipo === 'Gasto' ? m.categoria : `${m.tipo}: ${m.categoria}`;
    li.append(
      crear('span', categoria),
      crear('strong', signo + dinero(aCentavos(m.monto))),
      crear('small', detalle.filter(Boolean).join(', ')),
      crear('small', diaEnTexto(m.fecha)),
    );
    return li;
  }));
}
