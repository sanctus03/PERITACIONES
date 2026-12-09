# Registro de versiones

Todas las versiones de **Coches para cerrar**, de la más nueva a la más antigua. Cada una tiene su página en [Releases](https://github.com/sanctus03/Coches_Para_Cerrar/releases).

> **Cómo se añade una versión nueva**: se sube `version` en `app.json` y `package.json` y se añade su apartado al principio de este archivo, con el mismo formato. Al fusionar en `main`, GitHub crea la etiqueta `vX.Y.Z` y su *Release* con estas notas.

---

## 1.0.0 · Primera versión: la hoja convertida en app

*9 de diciembre de 2026*

- **Por taller**: cada taller con su nombre, su teléfono (se pulsa para llamar) y cuántos coches tiene; debajo sus coches, ordenados por fecha de entrada. Total de coches arriba.
- **Por fecha**: todos los coches por fecha de entrada, los más antiguos arriba y los que no tienen fecha al final, con su taller y su teléfono.
- **Avisos** de «Pasada 1 semana» (naranja) y «Pasado 1 mes» (rojo) desde la entrada, y «Sin fecha de entrada».
- **Apuntar un coche** con taller, modelo, matrícula, taxi día libre, fecha de entrada (se escribe como en la hoja, «04-12», o con Hoy / Ayer), fecha de cita, estado tras semana y observaciones. Avisa si la matrícula ya está apuntada.
- **Talleres**: crear (también desde el propio formulario del coche), cambiar nombre y teléfono, y borrar si no tienen coches.
- **Cerrar un coche** lo quita de la lista, con «Deshacer».
- **Buscador** por matrícula, modelo, taller, cita, estado u observaciones. Atajos en el ordenador: `/` busca y `N` apunta un coche.
- **Datos**: copia de seguridad (guardar y recuperar) y exportar a Excel (CSV).
- Web app instalable en la pantalla de inicio, funciona sin conexión. Modo claro y oscuro.
