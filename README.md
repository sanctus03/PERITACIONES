# PERITAR

App web (antes «Coches para cerrar») para llevar los **coches pendientes de cerrar**, agrupados por taller. Sustituye a la hoja de cálculo «COCHES PARA CERRAR» con las mismas funciones, en una interfaz escueta y rápida que funciona en el ordenador y en el móvil.

**Úsala:** <https://sanctus03.github.io/PERITACIONES/> (se publica sola desde `main` con GitHub Pages).

## Qué hace

- **Coches** y **Por taller**: «Coches» es una única tabla con todos los coches abiertos (siniestro, taller y teléfono, modelo, matrícula, taxi, entrada, cita, aviso, observaciones). Pulsa el título de una columna para ordenar (▲/▼); por defecto, por taller. «Por taller»: una banda por taller (A–Z) con sus coches por fecha de entrada, orden fijo (se puede ocultar los talleres sin coches). Total de coches arriba.
- **Avisos** de 1 semana, 14 días y 1 mes desde la fecha de la cita (si se entiende) o, si no, desde la entrada. La pantalla **Avisos** reúne los coches que han llegado a 1 semana («+1 mes», «+14 días» y «+1 semana», separados por número de días, los más antiguos primero). No hay recordatorios de citas.
- Apuntar, editar y cerrar coches (con «Deshacer»); crear, editar y borrar talleres.
- Buscador, copia de seguridad (guardar/recuperar) y exportar a CSV para Excel.
- **Importar** talleres y coches desde un archivo Excel (.xlsx y .xls), LibreOffice (.ods), CSV o PDF, también el listado de encargos de la aseguradora (Datos → Importar), añadiéndolos a los datos o sustituyéndolos.

## Tus datos

Se guardan **siempre en el dispositivo** donde usas la app. Si además entras en una cuenta (**Datos → Internet**, con correo y contraseña), se sincronizan por internet entre la web y el programa de Windows; antes de la primera vez se hace una copia de seguridad. Los documentos adjuntos (carátulas, rehúses, peritaciones…) también, guardados de forma privada en tu cuenta.

Sin cuenta, para pasarlos a otro dispositivo: **Datos → Guardar copia de seguridad** y, en el otro, **Datos → Recuperar copia**.

## Instalarla en el iPhone

Abre la dirección en Safari, pulsa **Compartir → Añadir a pantalla de inicio**.

## Programa para Windows

Instalador y `.exe` portable con la app dentro (sin internet): ver [escritorio/README.md](escritorio/README.md).

## Para desarrolladores

```bash
npm install
npm run web          # abrir en el navegador
npm test             # pruebas
npm run typecheck    # tipos
npm run lint         # estilo
npm run web:exportar # generar la web app en dist/
```

Guía interna (cómo está hecha) en [docs/GUIA.md](docs/GUIA.md), reglas del proyecto en [AGENTS.md](AGENTS.md) y reparto de modelos de Claude Code en [CLAUDE.md](CLAUDE.md). Versiones en [CHANGELOG.md](CHANGELOG.md).
