# Reglas del proyecto «PERITAR» (coches para cerrar)

App web (Expo + React Native web, TypeScript) que sustituye a la hoja de cálculo «COCHES PARA CERRAR»: coches pendientes de cerrar, agrupados por taller.

## Antes de cambiar nada

Lee primero la guía interna [docs/GUIA.md](docs/GUIA.md): qué hace cada parte, en qué archivo está y qué no se toca. Así no hace falta revisar la app entera. **Cada PR que cambie el funcionamiento, los datos guardados o los archivos la actualiza también** (y su línea «Al día con»).

## Lo que la app debe hacer siempre (decisiones de santiago)

- Mantener **todas** las funciones de la hoja: talleres con nombre y teléfono, coches con modelo, matrícula, taxi día libre, fecha de entrada, fecha de cita, estado tras semana y observaciones; una única tabla de **Coches** con columnas ordenables (por defecto por taller A–Z; sin valor al final), la vista **Por taller** (talleres A–Z y, dentro, coches por fecha de entrada, orden fijo) y «Cerrados».
- Coches registrados por taller y **ordenados por fecha de entrada**.
- Avisos de **1 semana**, **14 días** y **1 mes** desde la fecha de la cita (si se entiende) o, si no, desde la entrada (como las columnas «AVISO TRAS SEMANA» y «AVISO TRAS UN MES», más el de 14 días).
- Pantalla **Avisos**: los coches que han llegado a 1 semana, en «+1 mes», «+14 días» y «+1 semana» (cada uno solo en el más alto), separados por número de días, los más antiguos primero.
- **Nunca** avisos ni recordatorios de citas (ni en la app ni programados).
- Interfaz **escueta, fácil y rápida**. Diseño propio (no copiar el de Auren Finance).
- Los datos se guardan siempre primero en el dispositivo y, solo si se ha entrado en una cuenta, además hay una copia en Supabase (tabla `peritar_real`, una fila por usuario protegida con RLS; ver `supabase/esquema.sql`). Los archivos de los documentos se suben al almacén privado `peritar-real-documentos` de Supabase Storage (una carpeta por usuario, RLS; nunca el de la sandbox).
- Nunca cambies los nombres de las claves `peritar-sincro-*` (sesión, base de la mezcla y copia de antes de sincronizar) ni subas la clave secreta de Supabase (la publishable es pública).
- Nunca se suben datos reales de coches o talleres al repositorio (las copias `coches-para-cerrar-copia-*.json` están en `.gitignore`).
- Nunca cambies el nombre del almacenamiento (`coches-para-cerrar-datos`) ni la marca `"app": "coches-para-cerrar"` de las copias: los datos guardados dejarían de abrirse.

## Reparto de modelos

Ver [CLAUDE.md](CLAUDE.md): Opus lidera y revisa, Haiku explora (`explorador`), Sonnet implementa (`implementador`).

## Estructura

- `src/app/`: pantallas (Expo Router). Solo hay una: `index.tsx`.
- `src/datos/`: tipos, almacén (zustand + AsyncStorage), cálculos puros y copia de seguridad, con sus pruebas.
- `src/sincro/`: sincronización por internet (mezcla, motor, cliente de Supabase y control), con sus pruebas.
- `src/compartido/`: tema (colores claro/oscuro) y componentes comunes.
- `src/features/`: formularios de coche y taller, vistas de la lista, ventana de datos, panel de Internet.
- `supabase/`: SQL de la tabla de la sincronización.
- `web-app/`: lo que convierte la exportación web en web app (iconos, manifiesto, service worker, CSP).

## Versiones

- La versión está en `app.json` y `package.json`. Cada versión nueva se apunta al principio de `CHANGELOG.md` con el formato `## X.Y.Z · Título`; al llegar a `main`, el flujo `versiones.yml` crea su etiqueta y su Release.
- Cada versión nueva añade su entrada al principio de `NOTAS` en `src/features/novedades/notas.ts`.
- Código, comentarios y textos en español, muy comentados, como el resto de archivos.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

