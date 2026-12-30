# Guía interna de PERITAR

Mapa de **cómo está hecha la app**, para no tener que revisarla entera antes de cada cambio. Léela primero y abre solo los archivos de la parte que vas a tocar.

> **Mantenla al día.** Cada PR que cambie el funcionamiento, los datos guardados, un archivo nuevo o una regla actualiza también esta guía (y la línea «Al día con» de abajo). Si al leer el código ves que algo de aquí ya no es cierto, corrígelo en el mismo PR.
>
> Aquí no va **ningún dato real** (coches, matrículas, talleres, teléfonos, siniestros): el repositorio es público.

**Al día con:** versión 2.11.0 · almacén v7 · novedades 2.11.0.

---

## 1. Qué es, en una línea por pieza

| Pieza | Dónde | Qué es |
|---|---|---|
| Web | `src/` (Expo SDK 58 + React Native web, expo-router, TypeScript estricto) | La app. Se publica sola en GitHub Pages al fusionar en `main`. |
| Programa de Windows | `escritorio/` (Electron) | La misma web empaquetada en un `.exe`; se actualiza sola desde Pages. |
| Sincronización | `src/sincro/` + `supabase/esquema.sql` | Copia por internet en Supabase, solo si se entra en una cuenta. |
| Web app | `web-app/` | Convierte la exportación web en PWA (iconos, manifiesto, service worker, CSP, `version-web.json`). |
| Versiones | `CHANGELOG.md`, `app.json`, `package.json`, `.github/` | Cada versión crea etiqueta, Release y `.exe`. |

## 2. Cosas que NO se tocan nunca

Romperlas hace que los datos guardados dejen de abrirse o que el `.exe` pierda los datos.

- Clave del almacén `coches-para-cerrar-datos` (`NOMBRE_ALMACEN`, `src/datos/almacen.ts`).
- Marca de las copias `"app": "coches-para-cerrar"` (`MARCA_COPIA`, `src/datos/copia.ts`).
- Claves de localStorage `peritar-sincro-sesion`, `peritar-sincro-base`, `peritar-sincro-copia-previa` (`src/sincro/ajustes.ts`) y `peritar-novedades-vistas`.
- Base de IndexedDB de los documentos `peritar-documentos`, almacén `archivos` (`src/datos/documentos.ts`).
- En el escritorio: esquema `app`, `ORIGEN = 'app://peritar'` (`escritorio/main.js`), y `name`, `productName` (`PERITAR`) y `appId` (`es.peritar.app`) de `escritorio/package.json`.
- La ruta base `/PERITACIONES` (`app.json` › `experiments`, `app.config.js`): el `.exe` la exige.
- Nunca subir la clave **secreta** de Supabase (la publishable de `ajustes.ts` es pública a propósito; protege la RLS).
- Nunca subir datos reales (las copias `coches-para-cerrar-copia-*.json` están en `.gitignore`).
- Un cambio de datos guardados = subir la versión del almacén y añadir su paso en `migrarAlmacen` (ver §4). Nunca cambiar un campo existente sin migración.

## 3. Archivos de `src/`

**Pantallas** (`src/app/`)
- `_layout.tsx`: raíz; espera a que carguen los datos y arranca la sincronización (`iniciarSincro`).
- `index.tsx`: la única pantalla. Cabecera (logo, título, indicador de sincronización), botones «+ Coche», Novedades, Taller, Datos; fichas de totales que filtran; buscador; selector de vista **Coches / Por taller / Avisos / Cerrados**; «Deshacer» de 8 s; abre todas las ventanas. Preferencias de vista en localStorage `coches-para-cerrar-preferencias`.

**Datos** (`src/datos/`, lógica pura con pruebas)
- `tipos.ts`: modelo de datos (§4).
- `almacen.ts`: estado (zustand + AsyncStorage/localStorage), migraciones, todas las acciones, importar y emparejar.
- `calculos.ts`: fechas, días, avisos, búsqueda, orden, totales, `emparejarTaller`. Los totales siempre se calculan aquí.
- `franquicia.ts`: lectura de franquicia de una carátula y cómo se aplica al coche (§6).
- `peritaje.ts`: piezas dañadas: leerlas de la carátula («Daños declarados»), añadirlas sin repetir, validarlas, horas y resumen.
- `copia.ts`: copia de seguridad JSON y CSV. `recuperar.ts`: meter en Cerrados coches de una copia u hoja antigua.
- `documentos.ts`: archivos adjuntos en IndexedDB.

**Pantallas parciales** (`src/features/`)
- `lista/`: `Vistas.tsx` (tabla Coches ordenable y Por taller), `VistaAvisos.tsx`, `VistaCerrados.tsx`, `FilaCoche.tsx` (fila, columnas, pastilla de aviso, botones de la fila: debajo del siniestro, «Carátula» (abre la más reciente sin entrar en el coche) y el clip de documentos (`BotonesExpediente`, también en Cerrados); a la derecha, en línea, «FQ» y, el último, «Conf. cierre»), `notaEnEdicion.ts` (nota rápida de observaciones; evita que un clic abra la ficha mientras se edita).
- `coches/FormularioCoche.tsx`: alta/edición, compacta (campos cortos de dos en dos; las fechas de entrada y cita en la misma fila; `Campo compacto`); botones Cerrar coche, Devolver, Visita infructuosa.
- `coches/SeccionPeritaje.tsx`: apartado plegable «Peritaje» (piezas con zona, horas y pintura L/M/F); se guarda con el botón Guardar.
- `talleres/FormularioTaller.tsx`: alta/edición/borrado de taller (con excedencia).
- `copia/VentanaDatos.tsx`: ventana Datos con pestañas Talleres, Coches, Copia, Internet. `archivos.ts` / `archivos.web.ts`: elegir y descargar archivos.
- `importar/`: `VentanaImportar.tsx` y los lectores (§5).
- `documentos/`: `SeccionDocumentos.tsx` (en la ficha; al adjuntar un PDF lee su franquicia) y `VentanaDocumentos.tsx` (desde la lista).
- `novedades/`: `notas.ts`, `aviso.ts` y `VentanaNovedades.tsx` (§8).
- `sincro/`: `IndicadorSincro.tsx` (punto de estado en la cabecera) y `PanelInternet.tsx` (pestaña Internet: correo y contraseña).

**Compartido** (`src/compartido/`): `tema.ts` (colores claro/oscuro, `VERDE_FQ`, espacios, `ANCHO_TABLA`: desde 1100 px la lista es tabla; por debajo, fichas), `componentes.tsx` (Boton, Campo, Chip, Ventana), `atajos.ts` (teclas `n`, `t`, `/`).

## 4. Modelo de datos (`src/datos/tipos.ts`)

- **Datos**: `talleres`, `coches` (abiertos) y `cerrados?`. Los cerrados son `Coche` en otra lista, no otro tipo.
- **Taller**: `id`, `nombre` (mayúsculas), `telefono` (varios separados por « / »), `excedencia?` (sus coches no cuentan días ni avisos).
- **Coche**: `id`, `tallerId`, `siniestros[]`, `modelo`, `matricula` (sin espacios ni guiones), `taxiDiaLibre`, `fechaEntrada` (AAAA-MM-DD), `fechaCita` (texto libre), `estado`, `observaciones`, `creado`, y opcionales: `documentos`, `fechaCierre`, `motivoCierre` (`'devuelto' | 'infructuosa'`), `nombreTaller` (cerrados cuyo taller ya no existe), `franquicia` (€ o `'sin'`), `franquiciaAceptada`, `franquiciaNoAplica`, `franquiciaCoberturaLunas`, `peritaje` (piezas: `{ id, pieza, zona?, horas?, pintura?: 'leve'|'media'|'fuerte' }`; ausente = ninguna; no va al CSV; sin precios), `pendienteTaller` («Conf. cierre», fila amarilla).
- **Documento**: `id` (clave en IndexedDB), `tipo` (`caratula | rehuse | peritacion | otro`; en la lista, marcas C/R/P), `nombre`, `mime`, `tamano`, `fecha`, `siniestro?`.

**Versiones del almacén** (`migrarAlmacen` en `almacen.ts`; actual **v7**): v2 `siniestros` · v3 `pendienteTaller` · v4 `documentos` · v5 `excedencia` · v6 lista `cerrados` · v7 `fechaCierre` en todos los cerrados. Los campos opcionales nuevos (franquicia, motivo…) no necesitaron migración porque «ausente» ya significa «no».

**Para añadir un campo**: opcional en `tipos.ts` → validarlo en `leerCopiaCompleta` (`copia.ts`) para que viaje en las copias → si va al CSV, en `crearCsv*` → la mezcla de la sincronización lo lleva solo (trabaja por coche completo) → si cambia datos existentes, nueva versión del almacén con migración y prueba.

## 5. Importar (`src/features/importar/`)

- `leerArchivo.ts` detecta el tipo **por los bytes**, no por la extensión: PDF, `.xls` (BIFF8, `leerXls.ts` sin librerías), ZIP (`.xlsx`/`.ods` vía `xml.ts`) o texto (CSV, UTF-8 o Windows-1252). PDF solo en la web (pdf.js en `leerPdf.web.ts`).
- `leerTabla.ts`: busca la cabecera (fila con MATRICULA u OBJETO en las 30 primeras), reconoce columnas por nombre (el orden de comprobación importa), hoja plana (columna TALLER) o agrupada por bandas de taller; si no hay coches, lista de talleres (con columna EXCEDENCIA). Listado de encargos de la aseguradora: agrupa por taller + matrícula y omite los cerrados.
- `interpretarPdf.ts`: reconstruye tablas por posición. Orden: carátula → listado → tabla.
- `interpretarCaratula.ts`: carátulas (EXPEDIENTE + «Vehículo a Peritar»/«Peritación»): un coche por matrícula con siniestro, fecha, taller y teléfono, modelo, taxi y piezas dañadas (solo pieza y zona). **Nunca** guarda personas, póliza ni direcciones.
- `franquiciaPdf.ts`: en un PDF con varias carátulas, toma solo las de ese coche (franquicia y piezas).
- **Piezas del peritaje** (2.11.0): la carátula solo las añade a un coche **sin** peritaje (al importar, al subirla en Nuevo coche y al adjuntarla en la ficha, `anadirPiezasPeritaje`); nunca borra ni cambia las puestas.
- `caratulasDocumento.ts` (2.8.0): carátula en el expediente. Al importar un PDF de carátulas, `leerFichas` recuerda las páginas de cada ficha (`paginasCaratula` en el resultado) y `importar` del almacén devuelve `idsPorMatricula`; cada coche creado o actualizado recibe un documento `caratula` «Carátula <siniestro>.pdf» con solo sus páginas, que sustituye a la carátula del mismo siniestro. «Subir carátula» en Nuevo coche (`FormularioCoche.tsx`) usa `rellenarDesdeCaratula`: solo rellena campos vacíos (también el peritaje) y, si el taller no existe, lo deja como taller nuevo.
- `recortarPdf.web.ts` / `recortarPdf.ts`: recorta páginas con pdf-lib, importado desde `pdf-lib/dist/pdf-lib.esm.min.js` (la versión por módulos falla en Metro por `tslib`). Si no se puede recortar, se guarda el PDF entero. En nativo lanza error.
- **Emparejar talleres** (`emparejarTaller`): mismo nombre normalizado o exactamente las mismas palabras significativas; si no, **taller nuevo** (2.5.1). Añade teléfonos que falten; la excedencia se activa pero nunca se quita.
- **Emparejar coches**: por matrícula contra los **abiertos** (no contra Cerrados). Si existe, rellena vacíos, une siniestros, aplica franquicia y, sin peritaje, pone las piezas. Modo «sustituir» reemplaza talleres y coches.

## 6. Franquicia (`src/datos/franquicia.ts`)

- Botón «FQ» en la fila: alterna aceptada (con Deshacer); quitarla borra las marcas y conserva el importe.
- De la carátula: importe («franquicia (300 EUR)» o «Sin franquicia»), **aceptada** (FRANQUICIA/FQ ACEPTADA, RECLAMACIÓN ACEPTADA…, salvo negaciones como PENDIENTE, NO, SIN, ¿…), **no aplica**.
- **Lunas**: si todos los daños declarados son lunas (sin faros, retrovisores ni TECHO) y no es robo/hurto → aceptada + `franquiciaCoberturaLunas` (verde «Franquicia aceptada por cobertura lunas»). Varias carátulas: lunas solo si todas lo son.
- **Regla de oro**: un PDF marca, nunca desmarca (sí puede actualizar el importe).

## 7. Avisos y días (`src/datos/calculos.ts`)

- Fecha base: la **cita** si `leerFechaCita` la entiende (AAAA-MM-DD o dd-mm/dd/mm con año opcional; sin año, el más cercano a la entrada); si no, la **entrada**.
- `+1 semana` 7–13 días, `+14 días` desde 14 días, `+1 mes` desde el mismo día del mes siguiente (de calendario). Cita futura: sin aviso. Taller en excedencia: sin días ni avisos.
- La pantalla Avisos pone cada coche solo en su nivel más alto, separados por número de días, los más antiguos primero. **Nunca** avisos de citas.

## 8. Documentos, copia y Novedades

- **Documentos**: los bytes en IndexedDB (solo web; por navegador/equipo), la ficha en `coche.documentos`. Máximo 25 MB por archivo. Al quitar uno, se borra a los 30 s (para Deshacer). Al arrancar se borran los huérfanos (del equipo). Con cuenta abierta, los bytes también se sincronizan (§9); `obtenerArchivo` trae de internet al abrir uno que aún no está aquí.
- **Copia de seguridad** (`copia.ts`): JSON `{ app, formato: 1, fecha, talleres, coches, cerrados, archivosDocumentos? }`, nombre `coches-para-cerrar-copia-AAAA-MM-DD.json`. Si los archivos pasan de 50 MB, sale sin archivos y avisa. Al leer se valida campo a campo (máx. 100 MB). CSV con BOM, «;» y CRLF para Excel.
- **Novedades** (`novedades/`): `notas.ts` tiene `NOTAS` (versión, fecha, título y 1–4 puntos para el usuario), de la más nueva a la más antigua, desde la 2.4.0. **Cada versión nueva añade su entrada al principio**; una prueba exige que `NOTAS[0].version` sea la de `package.json` y `app.json`. `VERSION_NOVEDADES` es `NOTAS[0].version` y se guarda en `peritar-novedades-vistas` al cerrar la ventana. `novedadesPendientes` da las posteriores a la guardada (todas si no hay o no se entiende). La ventana se abre sola en la web y en el `.exe` (no en el móvil) si hay pendientes; abierta con el botón sin pendientes enseña las 3 últimas.

## 9. Sincronización (`src/sincro/`)

- Solo con cuenta (Supabase Auth, correo y contraseña). Sin cuenta todo queda en el dispositivo. Proyecto y clave publishable en `ajustes.ts`.
- Tabla `public.peritar_real` (`supabase/esquema.sql`): una fila por usuario (`user_id`, `contenido` jsonb, `version`, `actualizado`), RLS (solo la propia fila, sin borrado) y realtime. `peritar_datos` es de la sandbox, no de esta app.
- `control.ts`: cuándo sincroniza (al arrancar, 2 s tras un cambio, cada 30 s, al volver o enfocar la ventana, al recuperar conexión, otra pestaña, tiempo real). `motor.ts`: una pasada con bloqueo optimista por `version` (3 intentos). `mezcla.ts`: mezcla de tres vías por id con la última base (gana el lado que cambió; si cambian los dos, gana el equipo; un coche en Cerrados y en la lista queda en Cerrados). Primera vez con datos distintos en los dos lados: pregunta «internet» o «juntar» (`unirPrimeraVez`: talleres por nombre, coches por matrícula) y antes hace copia previa (`copia-previa.ts`, en localStorage y descargada).
- Se suben talleres, coches y cerrados.
- **Archivos de los documentos** (2.10.0): tras cada pasada de datos correcta, `control.ts` lanza una pasada de archivos (`archivos.ts`, lógica pura con pruebas; `nubeArchivos.ts`, Supabase Storage). Almacén **privado** `peritar-real-documentos` (`BUCKET_DOCUMENTOS` en `ajustes.ts`; el de la sandbox es `peritar-sandbox-documentos`), 25 MB por archivo, ruta `<user_id>/<id del documento>`. RLS en `storage.objects`: ver, subir y borrar solo en la carpeta propia; **sin** update (un id es siempre el mismo archivo; subir con `upsert: false`, «ya existe» = ya subido).
  - Sube lo que está aquí y no allí; baja lo que está allí y no aquí. **Nunca borra nada del equipo.**
  - En internet borra solo archivos que no usa ningún documento (ni local ni de la última base) y subidos hace más de 7 días; con cero documentos no borra nada.
  - Recuperar una copia sin archivos los trae de internet antes de dar un documento por perdido (`aplicarArchivosCopia`).
  - Estado en `useEstadoSincro().archivos` y línea en `PanelInternet.tsx`. Las peticiones a `/storage/v1/object/` tienen 180 s de espera (el resto, 20 s).
  - Plan gratuito de Supabase (por organización, compartido con el otro proyecto): 1 GB de espacio y unos 10 GB de bajada al mes.

## 10. Programa de Windows (`escritorio/`)

- `npm run escritorio:exe`: exporta la web, `copiar-web.mjs` la mete en `escritorio/web` (sin service worker) y electron-builder genera instalador NSIS y portable en `escritorio/dist/`.
- Sirve la app en `app://peritar/PERITACIONES/` (origen fijo: de él dependen los datos guardados). Datos en `%APPDATA%\PERITAR`, separados del navegador.
- Se actualiza solo (`actualizaciones.js`): al abrir y cada 3 h lee `version-web.json` de Pages, descarga a `%APPDATA%\PERITAR\web-actualizada\<versión>\`, comprueba tamaño y sha256, nunca baja de la versión del `.exe` y pregunta antes de reiniciar. Solo escribe en esa carpeta: **nunca borra datos**.
- Cambios en `escritorio/*.js` necesitan un `.exe` nuevo; cambios en la web no.

## 11. Publicar una versión

1. Subir `version` en `app.json` y `package.json`, añadir `## X.Y.Z · Título` al principio de `CHANGELOG.md` y su entrada al principio de `NOTAS` (§8).
2. Actualizar esta guía si hace falta.
3. Antes del PR: `npm run typecheck`, `npm test`, `npm run lint`.
4. Al fusionar en `main` (rama protegida: siempre por PR):
   - `publicar-web.yml`: typecheck, pruebas, exporta y publica en Pages (en PR solo comprueba).
   - `versiones.yml`: crea etiqueta `vX.Y.Z` y Release con las notas del CHANGELOG.
   - `escritorio.yml`: tras lo anterior, construye los `.exe` en Windows y los adjunta a la Release.

## 12. Pruebas

Jest (`jest-expo`, alias `@/` → `src/`). Hay pruebas junto a cada módulo de lógica: `almacen`, `calculos`, `copia`, `excedencia`, `franquicia`, `recuperar`, `mezcla`, `motor`, lectores de importación, `peritaje`, `notaEnEdicion` y `aviso`. Al cambiar lógica, añade o ajusta la prueba del mismo archivo.

## 13. Detalles a tener en cuenta

- Importar en modo «añadir» compara matrículas solo con los coches abiertos: un coche ya cerrado puede volver a entrar desde un Excel o PDF.
- El comentario junto a `version: 7` en `almacen.ts` resume hasta la v6; la lista completa está en `migrarAlmacen`.
- Cambios drásticos: primero en la sandbox (repo SANDBOX_APPS, carpeta PERITAR) y confirmación; el resto va directo a esta app.
