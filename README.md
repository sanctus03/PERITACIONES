# PERITAR

App web (antes «Coches para cerrar») para llevar los **coches pendientes de cerrar**, agrupados por taller. Sustituye a la hoja de cálculo «COCHES PARA CERRAR» con las mismas funciones, en una interfaz escueta y rápida que funciona en el ordenador y en el móvil.

**Úsala:** <https://sanctus03.github.io/PERITACIONES/> (se publica sola desde `main` con GitHub Pages).

## Qué hace

- **Por taller**: nombre, teléfono y número de coches de cada taller, y sus coches por fecha de entrada. Total de coches arriba.
- **Por fecha**: todos los coches por fecha de entrada (sin fecha al final), con taller y teléfono.
- **Avisos** de 1 semana y 1 mes desde la entrada. Sin avisos de citas.
- Apuntar, editar y cerrar coches (con «Deshacer»); crear, editar y borrar talleres.
- Buscador, copia de seguridad (guardar/recuperar) y exportar a CSV para Excel.
- **Importar** talleres y coches desde un archivo Excel (.xlsx y .xls), LibreOffice (.ods), CSV o PDF, también el listado de encargos de la aseguradora (Datos → Importar), añadiéndolos a los datos o sustituyéndolos.

## Tus datos

Se guardan **solo en el dispositivo** donde usas la app (no hay servidor). Para pasarlos a otro dispositivo: **Datos → Guardar copia de seguridad** y, en el otro, **Datos → Recuperar copia**.

## Instalarla en el iPhone

Abre la dirección en Safari, pulsa **Compartir → Añadir a pantalla de inicio**.

## Para desarrolladores

```bash
npm install
npm run web          # abrir en el navegador
npm test             # pruebas
npm run typecheck    # tipos
npm run lint         # estilo
npm run web:exportar # generar la web app en dist/
```

Reglas del proyecto en [AGENTS.md](AGENTS.md) y reparto de modelos de Claude Code en [CLAUDE.md](CLAUDE.md). Versiones en [CHANGELOG.md](CHANGELOG.md).
