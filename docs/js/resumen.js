import { TIPOS } from './config.js';
import { aCentavos, ajustarAncho, dinero, diaEnTexto, mesEnTexto } from './formato.js';

const $ = (id) => document.getElementById(id);
const PLURAL = { Gasto: 'Gastos', Ahorro: 'Ahorro', 'Inversión': 'Inversión' };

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

/** La tela del mes: cada franja ocupa la altura que le corresponde del ingreso. */
function pintarTela(movimientos, mes) {
  const { totales, disponible } = totalesDelMes(movimientos, mes);
  $('mes-nombre').textContent = mesEnTexto(mes);

  const salidas = Object.keys(PLURAL).filter((t) => totales[t] > 0);
  $('ingresos').textContent = totales.Ingreso || salidas.length ? `Ingresos ${dinero(totales.Ingreso)}` : '';
  if (!totales.Ingreso && !salidas.length) {
    $('tela').replaceChildren(crear('li', 'Este mes aún no tiene movimientos.', 'vacia'));
    return;
  }

  const queda = crear('li', undefined, disponible < 0 ? 'queda negativo' : 'queda');
  queda.dataset.tipo = 'Ingreso';
  queda.style.setProperty('--parte', Math.max(disponible, 0));
  const cifra = crear('strong', dinero(disponible));
  queda.append(crear('span', disponible < 0 ? 'Salió más de lo que entró' : 'Disponible'), cifra);

  const franjas = salidas.map((tipo) => {
    const li = crear('li');
    li.dataset.tipo = tipo;
    li.style.setProperty('--parte', totales[tipo]);
    const nombre = crear('span', PLURAL[tipo]);
    if (totales.Ingreso) {
      const parte = (totales[tipo] / totales.Ingreso) * 100;
      nombre.append(crear('small', parte < 1 ? 'menos del 1%' : `${Math.round(parte)}%`));
    }
    li.append(nombre, crear('strong', dinero(totales[tipo])));
    return li;
  });
  $('tela').replaceChildren(queda, ...franjas);
  ajustarAncho(cifra);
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
  pintarTela(movimientos, mes);
  pintarPorRevisar(movimientos, alElegir);
  pintarUltimos(movimientos);
}
