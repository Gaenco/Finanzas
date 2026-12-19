# AppFinanzas

PWA móvil para registrar finanzas personales. Los datos viven en una hoja de Google Sheets; la app es un sitio estático.

```
docs/ (GitHub Pages) ──POST + clave──> apps-script/Code.gs ──> hoja "Movimientos"
correos del banco ──cada 10 min──> apps-script/Correos.gs ──────┘
```

## Comandos

- `node dev/servidor.mjs`: sirve `docs/` en http://localhost:5173 y simula la API en `/api`, ejecutando los `.gs` reales sobre una hoja en memoria, con dos correos de compra de ejemplo. La clave de prueba es `prueba`.
- El modo sin conexión está desactivado en localhost; para probarlo, abrir http://localhost:5173/?sw.
- No hay dependencias, `package.json` ni compilación. Mantenerlo así salvo que haya una razón clara.

## Convenciones

- Interfaz, nombres de código y comentarios en español. JavaScript con módulos ES nativos.
- Mobile-first: diseñar a 375 px. Objetivos táctiles de 48 px como mínimo. Solo modo oscuro.
- El texto del usuario se pinta con `textContent`, nunca con `innerHTML`.
- `index.html` tiene una CSP estricta: nada de scripts ni estilos en línea, ni de otros dominios.

## Reglas de datos

- Columnas, en este orden: `id, fecha, tipo, categoria, monto, metodo_pago, nota, origen, estado`. Las nuevas van **al final**.
- Las listas de tipos, categorías y métodos están en `docs/js/config.js` **y** en `apps-script/Code.gs`. Cambiar siempre ambas.
- `monto` es siempre positivo; el tipo define el signo. Sumar en centavos enteros, nunca con decimales.
- `fecha` es texto `AAAA-MM-DD` en hora local. No usar `toISOString()` para obtener "hoy": da el día UTC.
- `id` se genera en el celular. La API ignora los id que ya existen, así que reintentar es seguro.
- Disponible = Ingresos − Gastos − Ahorro − Inversión.

## Compras por correo

- El id sale de los datos de la compra (`correo-AAAAMMDDhhmmss-centavos`), así el mismo aviso nunca entra dos veces.
- Misma compra = misma fecha, monto y método de pago. Si hay registro manual, **manda el manual**, llegue antes o después del correo.
- La propiedad `VISTOS` recuerda los correos procesados: lo que se borra de la hoja no reaparece.
- La categoría sale de lo ya confirmado para ese comercio, luego de `REGLAS`; si no hay, queda "Por revisar".
- Confirmar desde la app es reenviar el movimiento con el mismo id y estado "Confirmado".
- No escribir en el código el nombre ni el remitente del banco: el remitente se guarda en la propiedad `REMITENTE`.

## Diseño

- Fondo negro puro (ahorra batería en OLED) y verde dólar (`--verde`) como color de la app. Cada tipo tiene su color: `--verde` ingreso, `--coral` gasto, `--menta` ahorro, `--oro` inversión. `--acento` toma el del tipo según `data-tipo`; sobre un color, el texto va en `--sobre-color`.
- Tipografía Manrope con cifras tabulares. Montos principales a 40 px; `ajustarTamano()` los reduce para que quepan.
- Esquinas de 14 px (`--radio`). Sin sombras decorativas.
- Animaciones solo como respuesta a una acción: pulsar, elegir, guardar, abrir. Respetan `prefers-reduced-motion`.
- En Resumen la barra se reparte en proporción al dinero: no fijar anchos a mano.

## Sincronización

- Todo registro se guarda primero en `localStorage` (cola `pendientes`) y luego se envía. Nunca quitar algo de la cola sin confirmación del servidor.
- Las peticiones van como texto plano, sin cabeceras propias: Apps Script no responde a la verificación previa de CORS.
- Solo `api.js` conoce el backend. Para cambiarlo, se reemplaza ese archivo.

## Al publicar

- Los archivos se sirven desde la copia del celular: si cambia algo en `docs/`, hay que subir `VERSION` en `docs/sw.js`; si se agrega un archivo, añadirlo a `ARCHIVOS`.
- Si cambia algún `.gs`, hay que publicar una **nueva versión** de la misma implementación para conservar la URL.

## Seguridad

- El repositorio es público: nunca incluir la clave, la URL de Apps Script, datos reales ni archivos `.xlsx`.
- La clave viaja en el cuerpo de la petición, nunca en la URL.
