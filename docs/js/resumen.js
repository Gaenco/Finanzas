import { TIPOS } from './config.js';
import { aCentavos, ajustarTamano, dinero, diaEnTexto, mesEnTexto } from './formato.js';

const $ = (id) => document.getElementById(id);
const PARTES = [['Gasto', 'Gastos'], ['Ahorro', 'Ahorro'], ['Inversión', 'Inversión'], ['Ingreso', 'Disponible']];

/** Totales en centavos de un mes AAAA-MM, más lo disponible. */
export function totalesDelMes(movimientos, mes) {
  const totales = Object.fromEntries(TIPOS.map((t) => [t, 0]));
  for (const m of movimientos) {
    if (m.fecha.startsWith(mes)) totales[m.tipo] += aCentavos(m.monto);
  }
  const disponible = totales.Ingreso - totales.Gasto - totales.Ahorro - totales['Inversión'];
  return { totales, disponible };
}

function crear(etiqueta, texto, clase) {
  const el = document.createElement(etiqueta);
  if (texto !== undefined) el.textContent = texto;
  if (clase) el.className = clase;
  return el;
}

/** Balance del mes: una barra repartida entre salidas y lo que queda, y su desglose. */
function pintarBalance(movimientos, mes) {
  const { totales, disponible } = totalesDelMes(movimientos, mes);
  $('mes-nombre').textContent = mesEnTexto(mes);

  const salidas = totales.Gasto + totales.Ahorro + totales['Inversión'];
  const partes = { ...totales, Ingreso: Math.max(disponible, 0) };
  const base = Math.max(totales.Ingreso, salidas);

  const cifra = $('disponible');
  cifra.textContent = dinero(disponible);
  cifra.toggleAttribute('data-negativo', disponible < 0);
  ajustarTamano(cifra);
  $('balance-etiqueta').textContent = disponible < 0 ? 'Gastaste más de lo que entró' : 'Disponible';
  $('ingresos').textContent = base ? `de ${dinero(totales.Ingreso)} de ingresos este mes` : 'Este mes aún no tiene movimientos.';

  // Los segmentos ya existen en la página: al cambiar su ancho, la transición CSS anima el cambio.
  for (const segmento of $('barra').children) {
    segmento.style.width = base ? `${(partes[segmento.dataset.tipo] / base) * 100}%` : '0%';
  }

  $('reparto').replaceChildren(...PARTES.filter(([tipo]) => partes[tipo] > 0).map(([tipo, nombre]) => {
    const li = crear('li');
    li.dataset.tipo = tipo;
    const etiqueta = crear('span', nombre);
    if (totales.Ingreso) {
      const parte = (partes[tipo] / totales.Ingreso) * 100;
      etiqueta.append(crear('small', parte < 1 ? 'menos del 1%' : `${Math.round(parte)}%`));
    }
    li.append(etiqueta, crear('strong', dinero(partes[tipo])));
    return li;
  }));
}

function pintarPorRevisar(movimientos, alElegir) {
  const lista = movimientos.filter((m) => m.estado === 'Por revisar');
  $('bloque-revisar').hidden = lista.length === 0;
  $('cuenta-revisar').hidden = lista.length === 0;
  $('cuenta-revisar').textContent = lista.length;
  $('cuenta-revisar').setAttribute('aria-label', `${lista.length} por revisar`);
  $('por-revisar').replaceChildren(...lista.map((m) => {
    const li = crear('li');
    const boton = crear('button');
    boton.type = 'button';
    boton.append(
      crear('span', m.nota || m.categoria),
      crear('strong', dinero(aCentavos(m.monto))),
      crear('em', 'Elegir categoría'),
      crear('small', diaEnTexto(m.fecha)),
    );
    boton.addEventListener('click', () => alElegir(m));
    li.append(boton);
    return li;
  }));
}

function filaMovimiento(m) {
  const li = crear('li');
  li.dataset.tipo = m.tipo;
  const signo = m.tipo === 'Ingreso' ? '+' : '−';
  const categoria = m.tipo === 'Ingreso' || m.tipo === 'Gasto' ? m.categoria : m.tipo;
  const detalle = [m.nota, m.metodo_pago, m.pendiente && 'sin enviar', m.estado === 'Por revisar' && 'por revisar'];
  li.append(
    crear('span', categoria),
    crear('strong', signo + dinero(aCentavos(m.monto))),
    crear('small', detalle.filter(Boolean).join(', ')),
  );
  return li;
}

function pintarUltimos(movimientos) {
  const ultimos = movimientos.slice(0, 10);
  $('sin-movimientos').hidden = ultimos.length > 0;
  const dias = [...new Set(ultimos.map((m) => m.fecha))];
  $('movimientos').replaceChildren(...dias.flatMap((fecha) => {
    const lista = crear('ul', undefined, 'movimientos');
    lista.append(...ultimos.filter((m) => m.fecha === fecha).map(filaMovimiento));
    return [crear('h3', diaEnTexto(fecha), 'dia'), lista];
  }));
}

export function pintarResumen(movimientos, mes, alElegir) {
  pintarBalance(movimientos, mes);
  pintarPorRevisar(movimientos, alElegir);
  pintarUltimos(movimientos);
}
