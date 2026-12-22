# PERITAR para Windows

La app web metida dentro de un programa de Windows (Electron). Cada `.exe` lleva dentro la versión de la app con la que se construyó, así que funciona sin internet, y **se actualiza solo** cuando se publica la web.

## Construir los .exe

Desde la raíz del proyecto (con `npm ci` ya hecho):

```bash
npm run escritorio:exe
```

Salen en `escritorio/dist/`:

- `PERITAR-Setup-X.Y.Z.exe`: instalador (acceso directo en el escritorio y en el menú Inicio).
- `PERITAR-X.Y.Z-portable.exe`: un solo archivo, sin instalar.

También los construye GitHub: pestaña **Actions → Programa de Windows → Run workflow**.

Para probar sin construir: `npm run web:exportar && node escritorio/copiar-web.mjs && npm --prefix escritorio ci && npm --prefix escritorio start`.

## Actualización

- Al abrir, y cada 3 horas, mira `https://sanctus03.github.io/PERITACIONES/version-web.json` (lo genera `web-app/preparar-web-app.mjs` al publicar).
- Si hay una versión distinta, la descarga, comprueba cada archivo y pregunta «¿Reiniciar ahora?». Con «Más tarde» se aplica al volver a abrirlo.
- Sin internet, o si algo falla, sigue con la versión que tenía.
- Se guarda en `%APPDATA%\PERITAR\web-actualizada`. Si se instala un `.exe` con otra versión dentro, manda la del `.exe`. Nunca baja a un número de versión anterior al del `.exe`.
- Solo se actualiza la app. Los cambios del propio programa (`escritorio/*.js` o Electron) necesitan un `.exe` nuevo.

Solo para pruebas: `PERITAR_URL_ACTUALIZACION` cambia la dirección de la que se actualiza y, sin construir el `.exe`, `PERITAR_PRUEBA_ACEPTAR=1` contesta solo «Reiniciar ahora».

## Datos

Se guardan en `%APPDATA%\PERITAR` (también con el portable) y **son distintos de los del navegador** (salvo que entres con la misma cuenta en **Datos → Internet**). Ni las actualizaciones ni instalar un `.exe` nuevo (ni desinstalar) los borran. Para pasarlos: en la web, **Datos → Guardar copia de seguridad**; en el programa, **Datos → Recuperar copia**.

Los `.exe` no están firmados: Windows puede avisar la primera vez («Más información → Ejecutar de todas formas»).
