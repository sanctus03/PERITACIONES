# Registro de versiones

Todas las versiones de **PERITAR**, de la más nueva a la más antigua. Cada una tiene su página en [Releases](https://github.com/sanctus03/PERITACIONES/releases).

> **Cómo se añade una versión nueva**: se sube `version` en `app.json` y `package.json` y se añade su apartado al principio de este archivo, con el mismo formato. Al fusionar en `main`, GitHub crea la etiqueta `vX.Y.Z` y su *Release* con estas notas.

---

## 2.11.0 · Nuevo coche más compacto y peritaje

*30 de diciembre de 2026*

- La ventana de coche ocupa mucho menos: fecha de entrada y fecha de cita en la misma fila, los campos cortos de dos en dos y sin huecos de más.
- Nuevo apartado **Peritaje** (plegado) para apuntar las piezas dañadas: nombre, zona, horas de reparación y pintura leve, media o fuerte, con el total de horas.
- Las carátulas añaden solas sus piezas (los «Daños declarados»): al subirla en un coche nuevo, al adjuntarla a un coche y al importar. Solo añaden si el coche aún no tiene peritaje; nunca borran ni cambian lo que hayas puesto.
- El peritaje viaja en las copias de seguridad y en la sincronización (no va en el CSV).

---

## 2.10.0 · Documentos en todos los equipos

*29 de diciembre de 2026*

- Si has entrado en tu cuenta, las carátulas, rehúses, peritaciones y demás documentos se ven en todos tus equipos: antes solo viajaba su ficha.
- Se guardan de forma privada en tu cuenta (solo se ven entrando con ella) y se siguen guardando en el equipo, así que se abren sin conexión una vez bajados. Los que ya tenías se suben solos desde el equipo donde están.
- En **Datos → Internet** se ve cuántos documentos quedan por subir o bajar y si alguno ha fallado (se reintenta solo).
- Al quitar un documento, su archivo se borra de internet si hace más de 7 días que se subió. Del equipo la sincronización no borra nada.

---

## 2.9.1 · Botones de la fila más ordenados

*29 de diciembre de 2026*

- La **carátula** y los **documentos** (clip) van ahora debajo del número de siniestro, también en Cerrados.
- **FQ** y **Conf. cierre** van en línea, con «Conf. cierre» a la derecha del todo.
- La lista se ve como tabla a partir de 1100 px de ancho; en pantallas más estrechas salen fichas, para que nada se amontone.

---

## 2.9.0 · Novedades de todas las versiones desde tu último acceso

*29 de diciembre de 2026*

- La ventana **«Novedades»** reúne lo nuevo de todas las versiones publicadas desde la última vez que entraste, cada una con su título y su fecha. Si no hay ninguna pendiente, enseña las tres últimas.
- Ahora **también se abre sola en el programa de Windows** cuando se actualiza, además de en la web.

---

## 2.8.1 · Ver la carátula desde la lista

*29 de diciembre de 2026*

- Los coches con carátula tienen un botón **«Carátula»** en la propia lista (también en «Cerrados»): la abre en otra pestaña sin entrar en el coche. Si hay varias, abre la más reciente.
- Si el archivo no está guardado en este equipo, lo dice debajo del botón.

---

## 2.8.0 · Carátula en el expediente del coche

*29 de diciembre de 2026*

- En «Nuevo coche» hay un botón **«Subir carátula»** (PDF o foto): se queda guardada en el expediente del coche al pulsar «Guardar». Si es el PDF de la aseguradora, rellena los campos que tengas vacíos (matrícula, modelo, siniestro, fecha de entrada y taller) y la franquicia.
- En los coches que ya tienes, el botón **«Carátula»** está en «Documentos», y en la lista el clip lleva una **«C»**.
- Al **importar un PDF de carátulas** en «Datos», cada coche creado o actualizado se queda con las páginas de su carátula (no con el PDF entero). Si importas otra vez el mismo siniestro, se sustituye y no se duplica.
- Si el taller de la carátula aún no está en tus talleres, queda preparado como taller nuevo (con su teléfono) y se crea al guardar.
- Si el PDF no se puede recortar (por ejemplo, si está protegido), se guarda entero en el coche.
- Como el resto de documentos, el archivo se guarda en este equipo: la sincronización por internet lleva la ficha del coche, no el archivo.

---

## 2.7.0 · Devolver y visita infructuosa

*29 de diciembre de 2026*

- En «Editar coche», junto a «Cerrar coche» hay dos botones nuevos: **«Devolver»** y **«Visita infructuosa»**. También mandan el coche a Cerrados (dos pulsaciones y «Deshacer»), dejando apuntado el motivo.
- En Cerrados, esos coches llevan una etiqueta con el motivo y se pueden buscar por él. Al reabrirlos, el motivo se quita.
- El motivo va en las copias de seguridad y en el CSV de Cerrados (columna «MOTIVO CIERRE»).

---

## 2.6.0 · Franquicia aceptada por cobertura de lunas

*29 de diciembre de 2026*

- Al importar una carátula o adjuntar su PDF al coche, si todos los daños declarados son de lunas, la franquicia queda aceptada y en la lista pone en verde «Franquicia aceptada por cobertura lunas».
- No se aplica a la luna del techo (techo solar o panorámico) ni cuando el siniestro es un robo: ahí todo sigue como antes.
- Si el coche tiene varias carátulas, solo cuenta cuando todas son de lunas cubiertas.

---

## 2.5.1 · Talleres nuevos al leer carátulas

*28 de diciembre de 2026*

- Al importar una carátula, si el taller no existe se crea uno nuevo: ya no se une a otro que solo se llame parecido.

## 2.5.0 · Franquicia aceptada y arreglo de las notas rápidas

*28 de diciembre de 2026*

- **Franquicia en la lista**: cada coche tiene un botón «FQ» que marca la franquicia como aceptada sin entrar en el coche (con «Deshacer»). Si no tiene, pone «Sin FQ».
- **Se rellena sola** al importar una carátula y al adjuntar su PDF al coche: importe, «sin franquicia», aceptada y «no se aplica». Un PDF nunca desmarca lo que hayas marcado.
- La franquicia también se puede editar en el coche, se sincroniza y va en las copias de seguridad y en el CSV.
- **Arreglado: al escribir una nota rápida se abría el expediente.** Pasaba al seleccionar texto y soltar el ratón fuera del campo, o al tocar la fila sin querer: ahora ese clic solo guarda la nota.
- Lo que se está escribiendo ya no se pierde si la sincronización cambia la lista o si cambias de ventana, y las teclas «n» y «t» no abren formularios si estabas escribiendo.

---

## 2.4.0 · Sincronización por internet entre la web y el programa

*22 de diciembre de 2026*

- **Los mismos datos en todos tus equipos**: en **Datos → Internet** crea una cuenta con tu correo y una contraseña y entra con ella en la web, en el móvil y en el programa de Windows. Sin cuenta, la app funciona como siempre, solo en el equipo.
- **Copia de seguridad automática** antes de sincronizar por primera vez: se descarga un archivo y queda además guardada en el equipo («Recuperar la copia de antes de sincronizar»).
- Si en el equipo y en internet hay datos distintos, se pregunta. Al **juntar los dos**, los talleres con el mismo nombre y los coches con la misma matrícula no se repiten.
- **Documentos adjuntos**: se sincroniza solo su ficha; el archivo se queda en cada equipo.
- El programa de Windows la recibe actualizándose solo, sin reinstalar.
- **Botón «Novedades»** en la cabecera: explica la sincronización y permite descargar el programa de Windows. En la web se abre solo la primera vez.

---

## 2.3.0 · Versión de escritorio para Windows (.exe)

*22 de diciembre de 2026*

- **PERITAR como programa de Windows**: instalador y `.exe` portable con la app dentro, que funciona sin internet (ver `escritorio/README.md`).
- Sus datos son aparte de los del navegador: para pasarlos, «Guardar copia de seguridad» y «Recuperar copia».
- El programa se actualiza solo al publicar la web, conservando los datos.

---

## 2.2.1 · Avisos de 1 semana y separación por días

*22 de diciembre de 2026*

- La pantalla **Avisos** incluye también los coches de **+1 semana** (7 a 13 días, en naranja), además de «+1 mes» y «+14 días». Cada coche sale solo en su apartado más alto, y cada apartado indica su rango de días y cuántos coches tiene.
- Dentro de cada apartado, los coches van **separados por número de días** («23 días · 2 coches»), de más a menos.
- El número de «Avisos» suma los tres apartados; su insignia toma el color del aviso más grave.

---

## 2.2.0 · Aviso a los 14 días

*22 de diciembre de 2026*

- **Nuevo aviso «+14 días»**, entre el de 1 semana y el de 1 mes, contado desde la fecha de la cita (si se entiende) o, si no, desde la entrada. Las filas salen en naranja rojizo (barra, pastilla y días). Los talleres en excedencia siguen sin avisos.
- **Pantalla Avisos**: nuevo apartado en el selector, con el número de coches que han llegado a los 14 días en una insignia roja. Los muestra en «+1 mes» y «+14 días», los que llevan más días arriba.
- **Nueva ficha «+14 días»** que filtra la lista. «+1 semana» pasa a contar solo de 7 a 13 días; «+14 días», de 14 días hasta antes del mes. En el móvil las fichas van en dos filas.
- El CSV de talleres lleva la columna «+14 DÍAS» (al importarlo se ignora, como los demás recuentos) y el resumen de «Datos» incluye el nuevo recuento.

---

## 2.1.0 · Vuelve la página Por taller

*21 de diciembre de 2026*

- **Vuelve «Por taller»** como tercera vista, junto a «Coches (n)» y «Cerrados (n)»: una banda por taller (A–Z) con su nombre, teléfono, nº de coches y la etiqueta «Excedencia» (tocar el nombre o «Editar» abre el taller) y debajo sus coches por fecha de entrada. El orden es fijo, sin ordenar por columnas; los talleres sin coches se ven (se pueden ocultar con «Ocultar talleres sin coches») y la fila de cada coche es la misma de «Coches» sin la columna Taller.
- **El buscador y los totales** («+1 semana», «+1 mes», «Conf. cierre») funcionan igual en «Por taller». «Coches» (tabla ordenable) y «Cerrados» no cambian.
- Las preferencias guardadas con la vista «Por taller» vuelven a abrir esa vista; «Por fecha» sigue abriendo «Coches» ordenado por entrada.

---

## 2.0.0 · Una sola tabla de coches con columnas ordenables

*21 de diciembre de 2026*

- **Una única tabla de «Coches»** en lugar de «Por taller» y «Por fecha»: nº de siniestro, taller (con su teléfono y la etiqueta «Excedencia»), modelo, matrícula, taxi día libre, fecha de entrada, fecha de cita, aviso (días contados), observaciones editables, «Conf. cierre» y documentos. «Cerrados» queda como estaba.
- **Pulsa el título de una columna para ordenar**: una vez de menor a mayor, otra de mayor a menor (▲/▼). Los coches sin valor en esa columna van siempre al final; a igual valor, por taller A–Z y fecha de entrada. Por defecto se ordena por taller, así que sigue viéndose agrupada. El orden elegido se recuerda al reabrir la app.
- **En el móvil**, una fila «Ordenar por» sobre las fichas elige columna y sentido.
- **Pulsa el nombre del taller** en una fila para editarlo. En Datos › Talleres hay ahora la lista de todos los talleres (también los que no tienen coches), con teléfono, nº de coches y excedencia; tocar uno abre su formulario. Se quita «Ocultar talleres sin coches».
- Las preferencias antiguas (vista «Por taller» o «Por fecha») se migran solas.

---

## 1.9.2 · Fecha de cierre

*21 de diciembre de 2026*

- **Todos los cerrados tienen fecha de cierre**: en «Cerrados» ya no sale «Cierre: después del…» ni «sin fecha», sino siempre «Cierre: dd-mm-aaaa». Los coches recuperados de una copia antigua se cierran el día de esa copia (o hoy, si el archivo no trae fecha), y los que ya estaban recuperados se actualizan solos al abrir la app.
- **La fecha se puede cambiar**: toca «Cierre: …» (lápiz) y escribe la fecha (dd-mm, dd-mm-aa, dd-mm-aaaa o dd/mm/aaaa). Intro o salir del campo guarda, Escape cancela, y si no es una fecha sale «Fecha no válida» sin guardar. Después, «Deshacer».
- El CSV de cerrados y la lectura de copias de seguridad también usan siempre una fecha de cierre.

---

## 1.9.1 · Recuperar cerrados de una copia antigua

*21 de diciembre de 2026*

- **Datos → Copia de seguridad → «Recuperar cerrados de una copia antigua»**: los coches que se cerraron antes de la 1.9.0 se borraron, pero si los tienes en una copia de seguridad (.json) o en un Excel, ODS, CSV o PDF antiguo, se pasan a «Cerrados». Primero sale la vista previa («Se pasarán N coches a Cerrados», con los primeros de la lista) y se aplica con «Pasar a Cerrados» (o «Cancelar»); después, «Deshacer».
- Solo pasan los coches cuya matrícula no está ya en tu lista ni en Cerrados (sin matrícula, se comparan por modelo y siniestros). No se cambia nada más y no se crea ningún taller: si el taller ya no existe, se muestra su nombre del archivo; al reabrir el coche se crea o se usa el taller con ese nombre.
- En «Cerrados», los recuperados sin fecha muestran «Cierre: después del dd-mm-aaaa» (el día de la copia) o «Cierre: sin fecha», y van al final. Los documentos cuyo archivo no se guardó muestran «Archivo no disponible».

---

## 1.9.0 · Carpeta de Cerrados

*21 de diciembre de 2026*

- **Los coches cerrados ya no se pierden**: al cerrar un coche pasa a la carpeta «Cerrados» con su fecha de cierre (el aviso dice «cerrado (está en Cerrados)» y sigue el «Deshacer»). Sus documentos (rehúse, peritación…) se conservan.
- **Nueva vista «Cerrados (n)»** junto a «Por taller» y «Por fecha»: del cerrado más reciente al más antiguo, con el buscador. Cada fila muestra siniestros, modelo, matrícula, taller, fechas de entrada y cierre y observaciones, deja consultar los documentos y tiene «Reabrir» (vuelve a la lista) y «Borrar definitivamente» (dos pulsaciones y «Deshacer»). Los totales de arriba solo cuentan los coches de la lista.
- **Datos → Coches**: «Exportar cerrados (CSV)» (con columna FECHA CIERRE) y «Vaciar cerrados» en la zona de peligro.
- La copia de seguridad incluye los cerrados y sus documentos (las copias antiguas se siguen leyendo). «Borrar todos los datos» también los borra, con «Deshacer». Importar un coche cuya matrícula está en Cerrados no se bloquea, y el formulario avisa: «Esta matrícula está en Cerrados».

---

## 1.8.4 · Datos por pestañas

*16 de diciembre de 2026*

- **La ventana «Datos» se divide en tres pestañas**: Talleres, Coches y Copia de seguridad. Cada una muestra un resumen (nº de talleres y excedencias, avisos de los coches, o qué guarda la copia) y sus acciones como tarjetas con icono de color y una línea de ayuda. Los borrados quedan en una «Zona de peligro» aparte, con la misma confirmación de dos pulsaciones. Recuerda la última pestaña usada.

---

## 1.8.3 · Importar la lista de talleres

*16 de diciembre de 2026*

- **Botón «Importar lista de talleres»** en Datos: lee la lista que exporta «Exportar talleres (CSV)» (también si se guarda como Excel u ODS) y añade a tus datos el nombre, el teléfono y la excedencia de cada taller. Los talleres que ya tienes se completan (teléfono nuevo, excedencia activada) y no se borra nada; los recuentos y la fila TOTAL se ignoran.
- «Importar Excel, ODS, CSV o PDF» también reconoce esa lista. Si el archivo no trae coches, «Sustituir todos mis datos» no se ofrece, para no borrar los coches por error.

---

## 1.8.2 · Logo de MMT

*16 de diciembre de 2026*

- **Logo de MMT en la cabecera**: el logotipo de MMT Seguros aparece a la izquierda del título «PERITAR». En el móvil es algo más pequeño y el título se encoge si hace falta para que los botones sigan visibles.

---

## 1.8.1 · Exportar el listado de talleres

*16 de diciembre de 2026*

- **Exportar talleres (CSV)**: nuevo botón en la ventana «Datos», junto a «Exportar a Excel (CSV)». Guarda `talleres-AAAA-MM-DD.csv` con una fila por taller (de la A a la Z, también los que no tienen coches): teléfono, excedencia, nº de coches, «+1 semana», «+1 mes» y «Conf. cierre», y una fila final TOTAL.
- Los recuentos son los mismos que las fichas de la pantalla: un taller en excedencia no da avisos de 1 semana / 1 mes.

---

## 1.8.0 · Excedencia de taller

*15 de diciembre de 2026*

- **Excedencia en el perfil del taller**: al crear o editar un taller hay una casilla «Excedencia» («No cuenta los días ni da avisos de 1 semana / 1 mes para los coches de este taller»).
- Los coches de un taller en excedencia **no cuentan el tiempo ni dan aviso**: sin colores ni barra de aviso, sin «Pasada 1 semana», «Pasado 1 mes» ni «Sin fecha», y no suman en las fichas «+1 semana», «+1 mes» ni «sin fecha» (ni en sus filtros). En la columna «Aviso» sale «Excedencia» en lugar de los días.
- Los coches siguen en la lista con el mismo orden y cuentan en el total de «Coches»; «Conf. cierre» y los documentos no cambian. En «Por taller», la banda del taller muestra una pequeña etiqueta «Excedencia».
- **Copia de seguridad**: guarda y recupera la excedencia (las copias antiguas se leen igual). El CSV tiene la columna «EXCEDENCIA TALLER». Al importar y añadir, un taller que ya estaba en excedencia la conserva.
- Los datos guardados se migran solos (formato 5).

---

## 1.7.0 · Documentos en el expediente

*15 de diciembre de 2026*

- **Adjuntar documentos a cada coche**: en el formulario del coche, sección «Documentos» con los botones «+ Rehúse de daños», «+ Peritación» y «+ Otro». Se aceptan PDF, imágenes y cualquier archivo (hasta 25 MB cada uno, varios a la vez). Si el coche tiene varios siniestros, se elige a cuál pertenece. Cada documento se puede abrir en una pestaña nueva, descargar o quitar (con «Deshacer»).
- **Desde la lista**: un clip en cada fila (con la cuenta y las marcas R / P) abre los documentos del coche sin abrir el formulario.
- Los archivos se guardan solo en este navegador o dispositivo (IndexedDB), nunca salen de él. Los datos de cada documento van en el coche; los archivos, aparte, para no llenar el almacenamiento normal. Solo en la web.
- **Copia de seguridad**: incluye el contenido de los documentos si en total no pasan de 50 MB (si pasan, se avisa y solo se guardan sus datos). Al recuperar una copia se vuelven a guardar los archivos. Las copias antiguas se leen igual. El CSV tiene la columna «DOCUMENTOS».
- Los archivos de coches borrados o cerrados se limpian al abrir la app. Los datos guardados se migran solos (formato 4).

---

## 1.6.1 · «Conf. cierre» en amarillo

*14 de diciembre de 2026*

- La marca «Espera taller» pasa a llamarse **«Conf. cierre»** (botón de la fila, etiqueta, ficha de arriba, filtro, avisos de «Deshacer», mensaje de lista vacía y columna «CONF. CIERRE» del CSV).
- Las filas marcadas se resaltan ahora en **amarillo** (antes verde azulado), claramente distinto del naranja del aviso de 1 semana, en el tema claro y en el oscuro. El botón marcado lleva texto e icono oscuros para leerse bien.
- Solo cambian textos y colores: los datos guardados y las copias de seguridad son los mismos (sin migración).

---

## 1.6.0 · Marcar «espera taller» y notas rápidas

*14 de diciembre de 2026*

- **Marcar coches desde la lista**: cada fila tiene un botón «Espera taller» para señalar que el coche se puede cerrar y está a la espera de confirmación del taller, sin abrir el formulario. La fila se resalta en verde azulado con la etiqueta «Se puede cerrar · espera taller»; se desmarca tocando el botón otra vez (o con «Deshacer»).
- **Nueva ficha «Espera taller»** arriba, con su cuenta, que filtra la lista para ver solo los marcados.
- **Observaciones rápidas**: tocando las observaciones de una fila (o «+ nota» si está vacía) se editan allí mismo; Intro o salir del campo guarda, Escape cancela. Sale «Deshacer».
- La marca va en las copias de seguridad (las copias antiguas se leen igual) y en el CSV (columna «ESPERA TALLER»). Importar hojas o carátulas nunca la cambia. Los datos guardados se migran solos (formato 3).
- **El tiempo se cuenta desde la cita**: si la fecha de cita trae una fecha legible («LUNES 30-11», «15/12», «04-12-26»...), los días y los avisos de 1 semana / 1 mes (y las fichas «+1 semana» y «+1 mes») se cuentan desde ella y no desde la entrada. Una cita futura no da aviso y se ve como «cita en 3 días»; una pasada, como «12 días · cita». Si el texto no tiene fecha («PEND. ACEPTAR FRANQUICIA»...), se sigue contando desde la entrada. El formulario muestra bajo la cita la fecha entendida. El orden de «Por fecha» sigue siendo por fecha de entrada.

---

## 1.5.0 · Importar carátulas en PDF

*9 de diciembre de 2026*

- **Importar la carátula de una peritación (PDF de la aseguradora)**: se reconoce la ficha del siniestro y se crea el coche con su número de siniestro (EXPEDIENTE), su matrícula (la del «Vehículo a Peritar», o la de la Póliza si falta), el modelo, la fecha de entrada (la «Fecha para peritar») y su taller con el teléfono del taller. Nunca se importan nombres de personas, datos de la póliza, direcciones ni daños, ni la matrícula del vehículo contrario.
- Un PDF puede traer varias carátulas; si un mismo coche sale en varias, se junta en uno con todos sus siniestros y la fecha más antigua. Una carátula sin matrícula se avisa como «Carátula sin matrícula (expediente N)».
- Al añadir, si el coche ya existe sin modelo, se completa con el de la carátula (igual con la cita y el día libre del taxi vacíos; nunca se pisa lo ya escrito).
- **Taxi detectado en la carátula**: si en la póliza el uso es taxi, el modelo se guarda con «TAXI» delante (el día libre se pone a mano).

---

## 1.4.1 · Talleres sin coches visibles

*9 de diciembre de 2026*

- **Los talleres sin coches ya se ven por defecto**, como en la hoja de cálculo (por ejemplo, tras importar una hoja con talleres vacíos). El chip ahora es «Ocultar talleres sin coches»; la preferencia antigua se ignora. Los filtros por aviso siguen ocultándolos.

---

## 1.4.0 · Borrar datos y botón de taller

*9 de diciembre de 2026*

- **Borrar todos los datos** (ventana Datos): vacía talleres y coches de este dispositivo. Pide pulsar dos veces, avisa de cuántos se borrarán y recomienda guardar antes una copia de seguridad.
- **Borrar solo los coches**: deja los talleres y sus teléfonos.
- **Borrar un taller con coches**: en «Editar taller», si tiene coches, ahora se ofrece «Borrar taller y sus N coches» (dos pulsaciones).
- **Deshacer**: tras cualquier borrado sale la barra «Deshacer» (15 segundos al borrar datos desde la ventana Datos) y devuelve todo tal como estaba, sin duplicar nada.
- **Botón «+ Taller»** en la pantalla principal (atajo T), junto a «+ Coche»; en el móvil sale en la cabecera junto a «Datos». «+ Taller nuevo» sigue también en la ventana Datos.

---

## 1.3.0 · Columna de siniestro y columna Aviso

*9 de diciembre de 2026*

- **Número de siniestro**: cada coche tiene ahora su propio campo «Nº siniestro», con varios números si hace falta (se escriben separados por comas, espacios o «/»). Sale **a la izquierda del todo** en las dos vistas, un número por línea; en el móvil, en la primera línea de la ficha. El buscador también los encuentra.
- **Por taller**: columnas Nº siniestro, Modelo, Matrícula, Entrada, Fecha cita, Observaciones, Taxi día libre y Estado tras semana.
- **Por fecha**: la columna «Estado tras semana» pasa a llamarse **Aviso** y muestra los días exactos desde la entrada («12 días», «1 día», «hoy»), en naranja desde 7 días y en rojo desde 1 mes; debajo, el aviso y, en pequeño, el estado si lo había.
- **Importar**: los siniestros del listado de encargos (.xls y PDF) y de cualquier hoja con columna «SINIESTRO» van a su campo y ya no a observaciones. Al añadir a datos existentes, los siniestros del mismo coche se suman.
- **Tus datos se actualizan solos**: los números que la versión anterior dejó en observaciones («Siniestros: …») pasan al campo nuevo. Las copias de seguridad antiguas se siguen pudiendo recuperar, y el CSV exportado empieza por la columna «Nº SINIESTRO».

---

## 1.2.0 · Importar el listado de encargos (.xls y PDF)

*9 de diciembre de 2026*

- **Importar archivos `.xls`** (Excel 97-2003): ya se leen directamente, sin guardarlos antes como `.xlsx`. Las fechas del archivo se entienden como fechas.
- **Listado de encargos de la aseguradora** («LISTADO DE ENCARGOS A PERITOS»), en `.xls` o PDF: la matrícula se toma de la columna **Objeto**, la fecha de entrada de **F. Visita** y el teléfono de **Teléfono** (no del teléfono de vídeo). El PDF junta las celdas que se parten en varias líneas y páginas (matrículas, talleres, teléfonos).
- El nombre del taller se queda sin dirección, sin «(ig)» y sin «S.L.»/«S.A.» (por ejemplo, «CAR CONDAL LA LLAGOSTA»).
- Los encargos con **fecha de cierre** no se importan. Varios siniestros del mismo coche en el mismo taller pasan a ser **un solo coche**, con la fecha más antigua y los números en observaciones («Siniestros: …»). Perito, importe, flota y tomador se ignoran.
- **Añadir a mis datos** reconoce talleres de nombre parecido («Talleres Monte Rally» y «MONTE RALLY»), no repite coches que ya estaban y completa su fecha de entrada y observaciones si las tenían vacías.
- El resumen antes de importar muestra talleres, coches, siniestros agrupados y encargos cerrados omitidos, y el error por falta de columna dice «MATRÍCULA u OBJETO».

---

## 1.1.0 · PERITAR: importar desde Excel, ODS, CSV o PDF y nueva interfaz

*9 de diciembre de 2026*

- **Importar** (Datos → «Importar Excel, ODS, CSV o PDF»): crea tus talleres y coches desde la hoja de cálculo en `.xlsx`, `.ods` o `.csv`, o desde un PDF de la hoja. Los `.xls` antiguos no se leen: se guardan como `.xlsx`.
- Entiende la hoja agrupada por talleres (banda con el nombre y el teléfono) y también el CSV plano con columna TALLER, como el que exporta la app.
- Antes de importar muestra cuántos talleres y coches ha encontrado y los avisos (por ejemplo, fechas que no entiende).
- **Añadir a mis datos** (une talleres por nombre, rellena teléfonos vacíos y no repite coches con la misma matrícula en el mismo taller) o **Sustituir todos mis datos** (pide confirmar).
- El archivo se lee en el propio dispositivo; el PDF usa pdf.js incluido en la app, sin servidores externos.
- **Nuevo nombre: PERITAR** (debajo, pequeño, «Coches para cerrar»). Tus datos y copias de seguridad siguen funcionando igual.
- **Totales automáticos** arriba: coches, «+1 semana», «+1 mes» y talleres con coches, siempre al día. Tocar «+1 semana» o «+1 mes» filtra la lista (se combina con el buscador); «Quitar filtro» lo deshace.
- **Interfaz más cuidada**: cabecera fija con título, totales, buscador y vista; buscador con lupa y botón para borrar; barra de color a la izquierda de cada coche con aviso; bandas de taller más claras (nombre en negrita, número de coches y teléfono con icono); botón «+» flotante en el móvil; mensajes de lista vacía más amables.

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
