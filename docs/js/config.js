// Deben coincidir con las listas de apps-script/Code.gs
export const TIPOS = ['Ingreso', 'Gasto', 'Ahorro', 'Inversión'];
export const CATEGORIAS = ['Alimentación', 'Transporte', 'Universidad', 'Gimnasio', 'Suscripciones', 'Ocio', 'Salario', 'Otros'];
export const METODOS = ['Efectivo', 'Tarjeta Débito', 'Tarjeta Crédito', 'Transferencia'];

// Categoría que se marca sola al elegir el tipo. En Gasto se elige siempre a mano.
export const CATEGORIA_POR_TIPO = { Ingreso: 'Salario', Ahorro: 'Otros', 'Inversión': 'Otros' };

export const COLUMNAS = ['id', 'fecha', 'tipo', 'categoria', 'monto', 'metodo_pago', 'nota', 'origen', 'estado'];
