# Finanzas

App móvil para registrar ingresos, gastos, ahorro e inversión en tu propia hoja de Google, con exportación a Excel.

## Probarla en tu PC

```
node dev/servidor.mjs
```

Abre http://localhost:5173. Sin conectar nada, los movimientos se guardan en el navegador. Para probar la conexión con una hoja simulada, usa en Ajustes la URL `http://localhost:5173/api` y la clave `prueba`. Esa hoja se borra al cerrar el servidor.

## Instalarla

### 1. Crear la hoja y la API

Usa un Gmail personal: las cuentas de universidad o empresa suelen bloquear el acceso externo.

1. Crea una hoja vacía en https://sheets.new y llámala, por ejemplo, "Finanzas".
2. Ve a **Extensiones → Apps Script**, borra lo que haya y pega todo `apps-script/Code.gs`. Con **+ → Secuencia de comandos** crea otro archivo llamado `Correos`, pega `apps-script/Correos.gs` y guarda.
3. Elige la función **configurar** y pulsa **Ejecutar**. Google pedirá permiso y avisará de que la app no está verificada: es tu propio script. Entra en **Configuración avanzada** y continúa.
4. Copia la clave que aparece en el **registro de ejecución**. No la compartas.
5. Pulsa **Implementar → Nueva implementación**, elige el tipo **Aplicación web** y configura:
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier usuario** (no "Cualquier usuario con cuenta de Google")
6. Copia la URL, que termina en `/exec`.

Con ese acceso cualquiera puede llamar a la URL, pero sin la clave no puede leer ni escribir nada.

### 2. Publicar la app

1. Crea un repositorio **público** en GitHub y sube este proyecto. No contiene tu clave ni tus datos.
2. En **Settings → Pages**, elige **Deploy from a branch**, rama `main`, carpeta `/docs`.
3. Al cabo de unos minutos estará en `https://TU_USUARIO.github.io/TU_REPOSITORIO/`.

### 3. Instalarla en Android

1. Abre esa dirección en Chrome.
2. En **Ajustes**, pega la URL de Apps Script y la clave, y pulsa **Guardar y conectar**.
3. En el menú ⋮, elige **Añadir a pantalla de inicio** o **Instalar aplicación**.

## Registrar las compras con tarjeta automáticamente

Apps Script lee los avisos de compra que llegan al Gmail **de la cuenta dueña de la hoja**.

### Si el banco te escribe a otro Gmail

En ese otro Gmail, desde una computadora:

1. Ve a **Configuración → Ver todos los ajustes → Reenvío y correo POP/IMAP → Agregar una dirección de reenvío**. Escribe la cuenta dueña de la hoja y confírmala con el código que le llegará. Deja marcado **Inhabilitar el reenvío**, para no reenviar todo tu correo.
2. Abre un aviso de compra del banco y elige **⋮ → Filtrar mensajes como este**. En "Contiene las palabras" escribe `"ha realizado una compra por"`.
3. Pulsa **Crear filtro**, marca **Reenviar a** y elige la cuenta de la hoja.

El filtro solo actúa con correos nuevos, así que necesitas una compra posterior para probarlo. No reenvíes uno a mano: aparecerías tú como remitente.

### Activarlo

1. En Apps Script, ejecuta **probarCorreos**. Google pedirá permiso para usar Gmail. En el registro verás fecha, monto, comercio y remitente; no guarda nada.
2. Si los datos y el remitente son correctos, ejecuta **activarCorreos**. Desde entonces se revisa cada 10 minutos.
3. Para detenerlo, ejecuta **desactivarCorreos**.

El permiso que pide Google para Gmail es amplio, pero el código solo busca y lee avisos de compra: no envía, modifica ni borra correos.

### Cómo se comporta

- Si reconoce el comercio, le pone categoría. Si no, aparece en **Resumen → Compras por revisar**; al elegirla, la recordará para ese comercio.
- Si también anotas la compra a mano con la misma fecha, monto y método de pago, se queda solo tu registro.

## Uso diario

- **Sin señal:** el movimiento queda en el celular y se envía al recuperar la conexión con la app abierta, o la próxima vez que la abras.
- **Corregir o borrar:** hazlo en la hoja de Google. La app se actualiza al abrirla. No cambies el orden de las columnas.
- **Excel:** "Descargar Excel" crea una copia del momento. La hoja de Google es la que está siempre al día.
- **Si pierdes el celular:** ejecuta `cambiarClave` en Apps Script.

## Actualizarla

- **La app:** sube `VERSION` en `docs/sw.js` y publica los cambios en GitHub.
- **Apps Script:** pega el código nuevo de `Code.gs` y `Correos.gs` y ve a **Implementar → Gestionar implementaciones → Editar → Nueva versión**. Así la URL no cambia.
