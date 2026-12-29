// =============================================================================
// IMPORTAR · LEER HOJAS DE CÁLCULO (XLSX, ODS, CSV) Y CONVERTIRLAS EN DATOS
// -----------------------------------------------------------------------------
// Funciones puras, sin pantallas, que también funcionan en las pruebas (node):
//   - leerXlsx / leerOds: abren el ZIP con fflate y sacan, de cada hoja, sus
//     filas como textos (con el lector de XML mínimo de xml.ts).
//   - leerCsv: lee un CSV con ";", "," o tabulador, comillas y saltos de línea.
//   - interpretarTabla: reconoce la cabecera de la hoja «COCHES PARA CERRAR»
//     (o de nuestro propio CSV) y crea los talleres y los coches.
//   - elegirHojaYInterpretar: prueba todas las hojas y se queda con la mejor.
// El .xls (Excel 97) se lee en leerXls.ts; el listado de encargos de las aseguradoras se entiende aquí.
// =============================================================================

// Descompresor de ZIP (los .xlsx y .ods son ZIP).
import { unzipSync } from 'fflate';

// Cálculos de la app: fechas escritas, matrículas y nombres.
import { crearId, fechaIso, leerFechaEscrita, leerSiniestros, limpiarMatricula, normalizar, unirSiniestros } from '@/datos/calculos';
// Tipos de datos.
import type { Coche, Taller } from '@/datos/tipos';
// Lector de XML.
import { descendientes, elementos, hijo, leerXml, textoDe, type Nodo } from './xml';

// Una hoja: filas de celdas de texto.
export type Hoja = string[][];

// Resultado de interpretar una tabla.
export interface ResultadoImportar {
  talleres: Taller[]; // Talleres encontrados.
  coches: Coche[]; // Coches encontrados.
  avisos: string[]; // Cosas que no se entendieron del todo.
  agrupados?: number; // Encargos que se juntaron con otro del mismo coche y taller (listado de encargos).
  cerrados?: number; // Encargos ya cerrados (con fecha de cierre) que no se importan.
  caratulas?: number; // Carátulas de peritación leídas (PDF de la aseguradora con una ficha por siniestro).
  paginasCaratula?: PaginasCaratula[]; // Solo en PDF de carátulas: qué páginas (desde 0) ocupa cada una.
}

// Las páginas del PDF de una carátula, con el coche (matrícula limpia) y el siniestro que son.
export interface PaginasCaratula {
  matricula: string;
  siniestro: string; // Número de expediente (vacío si no lo trae).
  paginas: number[];
}

// Máximo de columnas que miramos (la hoja real tiene 8; el resto es relleno).
export const MAX_COLUMNAS = 200;
// Decodifica los bytes de un texto.
const DECODIFICADOR = new TextDecoder('utf-8');

// -----------------------------------------------------------------------------
// Utilidades comunes
// -----------------------------------------------------------------------------

// Quita los espacios de las celdas y las vacías del final de la fila.
export function limpiarFila(fila: string[]): string[] {
  // Copia con cada celda recortada.
  const limpia = fila.map((c) => c.trim());
  // Quitamos las vacías del final.
  while (limpia.length > 0 && limpia[limpia.length - 1] === '') limpia.pop();
  // Fila lista.
  return limpia;
}

// Número de columna (0 = A) a partir de una referencia de celda como "AB12".
function columnaDe(referencia: string): number {
  // Solo las letras del principio.
  const letras = /^[A-Za-z]+/.exec(referencia)?.[0].toUpperCase() ?? '';
  // Sin letras no hay columna.
  if (!letras) return -1;
  // Base 26 sin cero: A=1 ... Z=26, AA=27.
  let numero = 0;
  for (const letra of letras) numero = numero * 26 + (letra.charCodeAt(0) - 64);
  // Empezando en 0.
  return numero - 1;
}

// Saca un archivo de texto de un ZIP (o undefined si no está).
function archivoDeZip(archivos: Record<string, Uint8Array>, nombre: string): string | undefined {
  // El archivo, si existe.
  const bytes = archivos[nombre];
  // Lo decodificamos como UTF-8.
  return bytes ? DECODIFICADOR.decode(bytes) : undefined;
}

// Abre un ZIP y solo descomprime los archivos que pasan el filtro (así no se gasta memoria en imágenes).
function abrirZip(bytes: Uint8Array, quiere: (nombre: string) => boolean): Record<string, Uint8Array> {
  try {
    // Descomprimimos solo lo que interesa.
    return unzipSync(bytes, { filter: (archivo) => quiere(archivo.name) });
  } catch {
    // No es un ZIP válido.
    throw new Error('El archivo no se puede abrir. ¿Está dañado?');
  }
}

// -----------------------------------------------------------------------------
// XLSX
// -----------------------------------------------------------------------------

// Texto de una cadena compartida o en línea: une todos los <t> menos los de la pronunciación (<rPh>).
function textoRico(nodo: Nodo): string {
  // Recorremos los hijos.
  return nodo.h
    .map((x) => {
      // Texto suelto: solo cuenta dentro de <t>, así que aquí lo ignoramos.
      if (typeof x === 'string') return '';
      // Pronunciación (japonés): fuera.
      if (x.n === 'rPh' || x.n === 'phoneticPr') return '';
      // <t>: su texto.
      if (x.n === 't') return textoDe(x);
      // <r> (texto con formato), <is>...: seguimos hacia dentro.
      return textoRico(x);
    })
    .join('');
}

// Lee todas las hojas de un .xlsx: hojas → filas → celdas (texto recortado).
export function leerXlsx(bytes: Uint8Array): string[][][] {
  // Solo los archivos que necesitamos.
  const archivos = abrirZip(bytes, (n) => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(n));
  // Libro de trabajo: nombres y orden de las hojas.
  const libro = archivoDeZip(archivos, 'xl/workbook.xml');
  if (!libro) throw new Error('No parece un archivo .xlsx válido.');
  // Relaciones: id → archivo de la hoja.
  const relaciones = new Map<string, string>();
  const textoRelaciones = archivoDeZip(archivos, 'xl/_rels/workbook.xml.rels');
  if (textoRelaciones) {
    // Cada <Relationship Id="rId3" Target="worksheets/sheet1.xml">.
    for (const r of descendientes(leerXml(textoRelaciones), 'Relationship')) {
      // Destino sin "/" inicial ni "xl/" (puede ser absoluto o relativo).
      relaciones.set(r.a.Id, (r.a.Target ?? '').replace(/^\/?(xl\/)?/, ''));
    }
  }
  // Textos compartidos (la mayoría de las celdas de texto apuntan aquí).
  const compartidos: string[] = [];
  const textoCompartidos = archivoDeZip(archivos, 'xl/sharedStrings.xml');
  if (textoCompartidos) for (const si of descendientes(leerXml(textoCompartidos), 'si')) compartidos.push(textoRico(si));
  // Archivos de cada hoja, en el orden del libro.
  const hojasLibro = descendientes(leerXml(libro), 'sheet');
  const hojas: string[][][] = [];
  // Recorremos las hojas.
  hojasLibro.forEach((hoja, posicion) => {
    // Su archivo: por la relación o, si falta, sheet1.xml, sheet2.xml...
    const destino = relaciones.get(hoja.a['r:id'] ?? '') ?? `worksheets/sheet${posicion + 1}.xml`;
    // Su contenido.
    const contenido = archivoDeZip(archivos, `xl/${destino}`);
    // Sin contenido (hoja de gráfico, por ejemplo): hoja vacía para no descuadrar.
    if (!contenido) return void hojas.push([]);
    // Filas de la hoja.
    const filas: string[][] = [];
    // Recorremos las filas.
    for (const fila of descendientes(leerXml(contenido), 'row')) {
      // Celdas de esta fila.
      const celdas: string[] = [];
      // Posición de la siguiente celda sin referencia.
      let siguiente = 0;
      for (const c of elementos(fila, 'c')) {
        // Columna: la de su referencia ("C5" → 2) o la siguiente.
        const columna = c.a.r ? columnaDe(c.a.r) : siguiente;
        siguiente = columna + 1;
        // Columnas lejanas no interesan.
        if (columna < 0 || columna >= MAX_COLUMNAS) continue;
        // Tipo de celda y su valor.
        const tipo = c.a.t ?? 'n';
        const valor = hijo(c, 'v');
        let texto = '';
        // Texto compartido: el valor es la posición en la lista.
        if (tipo === 's') texto = compartidos[Number(valor ? textoDe(valor) : NaN)] ?? '';
        // Texto en la propia celda.
        else if (tipo === 'inlineStr') texto = hijo(c, 'is') ? textoRico(hijo(c, 'is') as Nodo) : '';
        // Booleano.
        else if (tipo === 'b') texto = valor && textoDe(valor).trim() === '1' ? 'VERDADERO' : 'FALSO';
        // Error (#N/A...): vacío.
        else if (tipo === 'e') texto = '';
        // Número, fecha (número de serie) o texto de una fórmula: el valor tal cual.
        else texto = valor ? textoDe(valor) : '';
        // Colocamos la celda en su columna.
        while (celdas.length < columna) celdas.push('');
        celdas[columna] = texto;
      }
      // Fila limpia (las filas vacías también se guardan: conservan el orden).
      filas.push(limpiarFila(celdas));
    }
    // Hoja terminada.
    hojas.push(filas);
  });
  // Todas las hojas.
  return hojas;
}

// -----------------------------------------------------------------------------
// ODS (LibreOffice)
// -----------------------------------------------------------------------------

// Texto de una celda ODS: párrafos (<text:p>) con espacios (<text:s>), tabuladores y saltos.
function textoCeldaOds(celda: Nodo): string {
  // Texto de un trozo de párrafo.
  const trozo = (nodo: Nodo): string =>
    nodo.h
      .map((x) => {
        // Texto suelto.
        if (typeof x === 'string') return x;
        // Espacios repetidos.
        if (x.n === 'text:s') return ' '.repeat(Math.min(Number(x.a['text:c'] ?? 1) || 1, 100));
        // Tabulador y salto de línea.
        if (x.n === 'text:tab') return '\t';
        if (x.n === 'text:line-break') return '\n';
        // Cualquier otra etiqueta (span, enlace...): su contenido.
        return trozo(x);
      })
      .join('');
  // Cada párrafo en una línea.
  return elementos(celda, 'text:p').map(trozo).join('\n');
}

// Valor de una celda ODS como texto (las fechas, en formato ISO).
function valorCeldaOds(celda: Nodo): string {
  // Tipo de valor.
  const tipo = celda.a['office:value-type'];
  // Fecha: su valor ISO (sin la hora si es medianoche).
  if (tipo === 'date' && celda.a['office:date-value']) return celda.a['office:date-value'].replace(/T00:00:00(\.0+)?$/, '');
  // Números: el valor exacto, no el redondeado que se ve.
  if ((tipo === 'float' || tipo === 'percentage' || tipo === 'currency') && celda.a['office:value'] !== undefined) return celda.a['office:value'];
  // Booleano.
  if (tipo === 'boolean') return celda.a['office:boolean-value'] === 'true' ? 'VERDADERO' : 'FALSO';
  // Texto (o lo que se vea).
  return textoCeldaOds(celda);
}

// Filas de una tabla ODS, entrando en los grupos (<table:table-header-rows>, <table:table-row-group>...).
function filasOds(tabla: Nodo, salida: Nodo[] = []): Nodo[] {
  // Recorremos los hijos elemento.
  for (const x of elementos(tabla)) {
    // Una fila.
    if (x.n === 'table:table-row') salida.push(x);
    // Un grupo de filas: entramos.
    else if (x.n === 'table:table-header-rows' || x.n === 'table:table-rows' || x.n === 'table:table-row-group') filasOds(x, salida);
  }
  // Filas en orden.
  return salida;
}

// Lee todas las hojas de un .ods: hojas → filas → celdas (texto recortado).
export function leerOds(bytes: Uint8Array): string[][][] {
  // Solo el contenido.
  const archivos = abrirZip(bytes, (n) => n === 'content.xml');
  const contenido = archivoDeZip(archivos, 'content.xml');
  if (!contenido) throw new Error('No parece un archivo .ods válido.');
  // Hojas: las tablas que cuelgan directamente de la hoja de cálculo.
  const cuerpo = descendientes(leerXml(contenido), 'office:spreadsheet')[0];
  const tablas = cuerpo ? elementos(cuerpo, 'table:table') : [];
  // Cada hoja.
  return tablas.map((tabla) => {
    // Filas de la hoja.
    const filas: string[][] = [];
    for (const fila of filasOds(tabla)) {
      // Veces que se repite la fila.
      const repeticion = Number(fila.a['table:number-rows-repeated'] ?? 1) || 1;
      // Celdas de la fila (las "cubiertas" son parte de una celda combinada y valen vacío).
      const celdas: string[] = [];
      for (const celda of elementos(fila)) {
        // Solo celdas.
        if (celda.n !== 'table:table-cell' && celda.n !== 'table:covered-table-cell') continue;
        // Veces que se repite la celda (límite: no expandimos las miles de celdas vacías del final).
        const veces = Math.min(Number(celda.a['table:number-columns-repeated'] ?? 1) || 1, MAX_COLUMNAS);
        // Su texto (las cubiertas, vacío).
        const texto = celda.n === 'table:table-cell' ? valorCeldaOds(celda) : '';
        // La añadimos tantas veces como se repite (sin pasar del máximo de columnas).
        for (let i = 0; i < veces && celdas.length < MAX_COLUMNAS; i++) celdas.push(texto);
      }
      // Fila limpia.
      const limpia = limpiarFila(celdas);
      // Las filas vacías repetidas (el relleno hasta el final de la hoja) se quedan en una sola;
      // las que tienen datos se repiten, con un tope.
      const copias = limpia.length === 0 ? 1 : Math.min(repeticion, 100);
      for (let i = 0; i < copias; i++) filas.push(limpia);
    }
    // Hoja terminada.
    return filas;
  });
}

// -----------------------------------------------------------------------------
// CSV
// -----------------------------------------------------------------------------

// Lee un CSV: separa por ";", "," o tabulador (lo detecta), con comillas ("" = una comilla) y saltos dentro de comillas.
export function leerCsv(texto: string): string[][] {
  // Quitamos la marca BOM del principio (la pone Excel).
  const contenido = texto.charCodeAt(0) === 0xfeff ? texto.slice(1) : texto;
  // Detectamos el separador con las primeras líneas (fuera de comillas): el más repetido.
  const cuentas: Record<string, number> = { ';': 0, ',': 0, '\t': 0 };
  let enComillas = false;
  let lineas = 0;
  for (let i = 0; i < contenido.length && lineas < 5; i++) {
    // Carácter actual.
    const c = contenido[i];
    // Las comillas abren o cierran.
    if (c === '"') enComillas = !enComillas;
    // Fin de línea fuera de comillas: contamos la línea.
    else if (!enComillas && c === '\n') lineas++;
    // Separador posible fuera de comillas.
    else if (!enComillas && c in cuentas) cuentas[c]++;
  }
  // El separador con más apariciones (con empate gana ";", el de Excel en español).
  const separador = cuentas[';'] >= cuentas[','] && cuentas[';'] >= cuentas['\t'] ? ';' : cuentas[','] >= cuentas['\t'] ? ',' : '\t';
  // Filas leídas.
  const filas: string[][] = [];
  // Fila y celda en construcción.
  let fila: string[] = [];
  let celda = '';
  // ¿Estamos dentro de comillas?
  let dentro = false;
  for (let i = 0; i < contenido.length; i++) {
    // Carácter actual.
    const c = contenido[i];
    // Dentro de comillas.
    if (dentro) {
      if (c === '"') {
        // Dos comillas seguidas: una comilla de verdad.
        if (contenido[i + 1] === '"') {
          celda += '"';
          i++;
        } else dentro = false; // Si no, se cierran.
      } else celda += c; // Cualquier otra cosa (incluidos saltos de línea) es texto.
      continue;
    }
    // Comilla: se abre (normalmente al principio de la celda).
    if (c === '"') dentro = true;
    // Separador: termina la celda.
    else if (c === separador) {
      fila.push(celda);
      celda = '';
    }
    // Fin de línea (\n, \r\n o \r): termina la fila.
    else if (c === '\n' || c === '\r') {
      // Con \r\n saltamos el \n.
      if (c === '\r' && contenido[i + 1] === '\n') i++;
      fila.push(celda);
      filas.push(limpiarFila(fila));
      fila = [];
      celda = '';
    }
    // Cualquier otro carácter es parte de la celda.
    else celda += c;
  }
  // Última fila (si el archivo no acaba en salto de línea).
  if (celda !== '' || fila.length > 0) {
    fila.push(celda);
    filas.push(limpiarFila(fila));
  }
  // Filas.
  return filas;
}

// -----------------------------------------------------------------------------
// Interpretar la tabla
// -----------------------------------------------------------------------------

// Columnas que reconocemos (las tres últimas son del «listado de encargos» de las aseguradoras).
type Columna = 'modelo' | 'matricula' | 'taxi' | 'entrada' | 'cita' | 'estado' | 'observaciones' | 'telefono' | 'taller' | 'siniestro' | 'encargo' | 'cierre';

// Reconoce qué columna es una celda de la cabecera (o null).
function columnaDeCabecera(celda: string): Columna | null {
  // Texto sin acentos, en mayúsculas.
  const texto = normalizar(celda);
  // Orden importante: "TELÉFONO TALLER" es teléfono, no taller; "MATRÍCULA TALLER" sería matrícula.
  // En el listado de encargos la matrícula está en la columna «Objeto».
  if (texto.includes('MATRICULA') || texto === 'OBJETO') return 'matricula';
  // «Tel. Video» (otro teléfono, del cliente) no es el del taller.
  if (texto.includes('TELEFONO') || texto.includes('TLF') || texto === 'TEL') return 'telefono';
  if (texto.includes('MODELO')) return 'modelo';
  if (texto.includes('TAXI')) return 'taxi';
  // Fecha de entrada; en el listado de encargos, «F. Visita».
  if (texto.includes('ENTRADA') || texto.includes('VISITA')) return 'entrada';
  if (texto.includes('CIERRE')) return 'cierre';
  if (texto.includes('CITA')) return 'cita';
  // «Estado tras semana»: solo con SEMANA (el «Estado» del listado es el del encargo, «Recibido»).
  if (texto.includes('ESTADO')) return texto.includes('SEMANA') ? 'estado' : null;
  if (texto.includes('OBSERV')) return 'observaciones';
  if (texto.includes('SINIESTRO')) return 'siniestro';
  if (texto.includes('ENCARGO')) return 'encargo';
  if (texto.includes('TALLER')) return 'taller';
  // Otra cosa (Tipo, Perito, Importe, Flota, Tomador...): no se importa.
  return null;
}

// Nombre del taller del listado de encargos: «Nombre, calle, número, CP - población - provincia».
// Se queda con el nombre: lo anterior a la primera coma, sin un «(ig)» inicial y sin S.L., S.A.... al final.
// Solo si la celda parece una dirección (coma seguida de más texto, o un código postal de 5 cifras).
export function limpiarNombreTaller(texto: string): string {
  const entero = texto.trim().replace(/\s+/g, ' ');
  // ¿Parece una dirección?
  if (!/,\s*\S/.test(entero) && !/\b\d{5}\b/.test(entero)) return entero;
  // Antes de la primera coma.
  let nombre = entero.split(',')[0];
  // Prefijos entre paréntesis: «(ig) Car Condal».
  nombre = nombre.replace(/^(\s*\([^)]*\))+\s*/, '');
  // Sin formas legales al final; si no queda nada, el texto entero.
  return quitarFormaLegal(nombre) || entero;
}

// Quita las formas legales del final de un nombre (S.L., S.L.U., S.A., SL, SA, S.l...), una o varias veces.
export function quitarFormaLegal(nombre: string): string {
  const legal = /\s+(S\.?\s?L\.?(\s?U\.?)?|S\.?\s?A\.?)$/i;
  let limpio = nombre.trim();
  while (legal.test(limpio)) limpio = limpio.replace(legal, '');
  return limpio.trim();
}

// Teléfono con alternativas («913552475//6 26526599»): el primero completo y, si el resto parece otro número, también.
export function limpiarTelefono(texto: string): string {
  // Sin «//» no hay alternativas.
  if (!texto.includes('//')) return texto.trim();
  const partes = texto.split('//');
  // Resto pegado sin espacios (en un PDF el segundo número puede venir partido en dos líneas).
  const resto = partes.slice(1).join('').replace(/\s+/g, '');
  const primero = partes[0].trim();
  // Solo se añade el segundo si es un número razonable.
  return /^\+?\d{6,}$/.test(resto) ? `${primero} / ${resto}` : primero;
}

// Convierte un número de serie de Excel (días desde 1899-12-30) en "AAAA-MM-DD", o '' si no lo parece.
function fechaDeSerie(texto: string): string {
  // Solo números (con decimales opcionales).
  if (!/^\d{5}(\.\d+)?$/.test(texto)) return '';
  // Número de días.
  const dias = Number(texto);
  // Solo los que parecen fechas (de 1954 a 2118).
  if (dias <= 20000 || dias >= 80000) return '';
  // Fecha en UTC (así no influye la zona horaria) y la pasamos a texto.
  const fecha = new Date(Date.UTC(1899, 11, 30) + Math.floor(dias) * 864e5);
  return fechaIso(new Date(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate()));
}

// Texto de una fecha de cita que viene como fecha (serie de Excel o ISO): "04-12". Si no, el texto tal cual.
function citaComoTexto(texto: string): string {
  // Serie de Excel o fecha ISO.
  const iso = fechaDeSerie(texto) || (/^\d{4}-\d{2}-\d{2}$/.test(texto) ? texto : '');
  // Si es fecha: día-mes como en la hoja.
  return iso ? `${iso.slice(8, 10)}-${iso.slice(5, 7)}` : texto;
}

// Limpia un texto como lo hace el almacén: espacios simples y mayúsculas.
function mayusculas(texto: string): string {
  // Espacios simples y mayúsculas.
  return texto.trim().replace(/\s+/g, ' ').toUpperCase();
}

// Coche del listado de encargos con las referencias de sus encargos.
interface Agrupado {
  coche: Coche; // El coche creado.
  observaciones: string; // Observaciones de la hoja (antes de añadir las referencias).
  siniestros: string[]; // Siniestros de sus encargos (pasan al campo «siniestros» del coche).
  encargos: string[]; // Números de encargo (solo si el encargo no trae siniestro).
}

// ¿Es una celda «sí»? (SÍ, SI, X, 1, VERDADERO, TRUE).
function esSi(texto: string): boolean {
  return ['SI', 'X', '1', 'TRUE', 'VERDADERO'].includes(normalizar(texto.trim()));
}

// Interpreta una lista de talleres (sin coches): cabecera con TALLER (o NOMBRE / TALLERES) y sin MATRÍCULA.
// Lee el nombre, el teléfono (con varios números tal cual) y la excedencia (SÍ). Los recuentos se ignoran
// y la fila TOTAL no es un taller. Sin esa cabecera devuelve un resultado vacío.
function interpretarListaTalleres(filas: string[][]): ResultadoImportar {
  // Resultado vacío.
  const talleres: Taller[] = [];
  const avisos: string[] = [];
  // Columna del nombre en una celda de cabecera: TALLER, TALLERES o NOMBRE (no «TELÉFONO TALLER» ni «EXCEDENCIA TALLER»).
  const esNombre = (celda: string) => ['TALLER', 'TALLERES', 'NOMBRE'].includes(normalizar(celda.trim()));
  // Cabecera: primera fila (de las 30 primeras) con una columna de nombre.
  const posCabecera = filas.slice(0, 30).findIndex((fila) => fila.some(esNombre));
  if (posCabecera < 0) return { talleres, coches: [], avisos };
  // Posiciones de las columnas.
  const cabecera = filas[posCabecera];
  const colNombre = cabecera.findIndex(esNombre);
  const colTelefono = cabecera.findIndex((c) => columnaDeCabecera(c) === 'telefono');
  const colExcedencia = cabecera.findIndex((c) => normalizar(c).includes('EXCEDENCIA'));
  // Talleres ya leídos, por nombre normalizado (un nombre repetido se junta).
  const porNombre = new Map<string, Taller>();
  for (const fila of filas.slice(posCabecera + 1)) {
    // Nombre limpio; sin nombre, la fila no vale.
    const nombre = mayusculas(limpiarNombreTaller(fila[colNombre] ?? ''));
    if (!nombre) continue;
    // La fila de totales no es un taller.
    if (/^(TOTAL|TOTALES)$/.test(normalizar(nombre))) continue;
    // Teléfono: «600000001 / 600000002» se queda tal cual.
    const telefono = colTelefono >= 0 ? limpiarTelefono(fila[colTelefono] ?? '') : '';
    const excedencia = colExcedencia >= 0 && esSi(fila[colExcedencia] ?? '');
    // ¿Repetido? Se completan el teléfono y la excedencia.
    const previo = porNombre.get(normalizar(nombre));
    if (previo) {
      if (!previo.telefono && telefono) previo.telefono = telefono;
      if (excedencia) previo.excedencia = true;
      continue;
    }
    const nuevo: Taller = { id: crearId('t'), nombre, telefono, ...(excedencia ? { excedencia: true } : null) };
    porNombre.set(normalizar(nombre), nuevo);
    talleres.push(nuevo);
  }
  // Sin coches: solo talleres.
  return { talleres, coches: [], avisos };
}

// Interpreta las filas de una hoja y crea talleres y coches.
// Admite la hoja agrupada por taller (fila-banda con el nombre y luego sus coches) y la plana (columna TALLER).
// "referencia" es la fecha de hoy: sirve para deducir el año de las fechas escritas sin año ("04-12").
export function interpretarTabla(filas: string[][], referencia: Date): ResultadoImportar {
  // Resultado.
  const talleres: Taller[] = [];
  const coches: Coche[] = [];
  const avisos: string[] = [];
  // Buscamos la fila de cabecera: la primera (entre las 30 primeras) con una celda "MATRICULA" (o «Objeto», en el listado de encargos).
  const posCabecera = filas.slice(0, 30).findIndex((fila) => fila.some((c) => columnaDeCabecera(c) === 'matricula'));
  // Sin cabecera de coches: quizá sea una lista de talleres (la que exporta «Exportar talleres (CSV)»).
  if (posCabecera < 0) return interpretarListaTalleres(filas);
  // Posición de cada columna.
  const columnas: Partial<Record<Columna, number>> = {};
  filas[posCabecera].forEach((celda, posicion) => {
    // Qué columna es.
    const columna = columnaDeCabecera(celda);
    // Solo la primera de cada tipo.
    if (columna && columnas[columna] === undefined) columnas[columna] = posicion;
  });
  // ¿Es el listado de encargos de una aseguradora (con columna de siniestro o de encargo)?
  // (Una hoja con columna «Nº SINIESTRO» y también MODELO, como el CSV que exporta la app, no es un listado: solo se leen sus siniestros.)
  const listado = columnas.encargo !== undefined || (columnas.siniestro !== undefined && columnas.modelo === undefined);
  // Sin columna de modelo escrita, suponemos que es la primera (salvo en el listado de encargos, que no tiene modelo).
  if (columnas.modelo === undefined && !listado) columnas.modelo = 0;
  // Texto de una columna en una fila.
  const leer = (fila: string[], columna: Columna): string => {
    // Posición de la columna.
    const posicion = columnas[columna];
    // Vacío si no existe.
    return posicion === undefined ? '' : (fila[posicion] ?? '').trim();
  };
  // ¿Hay columna TALLER? Entonces la hoja es plana.
  const plana = columnas.taller !== undefined;
  // Talleres por nombre normalizado.
  const porNombre = new Map<string, Taller>();
  // Busca o crea un taller.
  const taller = (nombre: string, telefono: string): Taller => {
    // Nombre limpio.
    const limpio = mayusculas(nombre);
    // ¿Ya existe?
    let existente = porNombre.get(normalizar(limpio));
    if (existente) {
      // Si no tenía teléfono y ahora hay, lo rellenamos.
      if (!existente.telefono && telefono) existente.telefono = telefono.trim();
      return existente;
    }
    // Lo creamos.
    existente = { id: crearId('t'), nombre: limpio, telefono: telefono.trim() };
    porNombre.set(normalizar(limpio), existente);
    talleres.push(existente);
    return existente;
  };
  // Listado de encargos: coches ya creados por taller y matrícula, con sus referencias, y contadores.
  const agrupadosPorClave = new Map<string, Agrupado>();
  const listaAgrupados: Agrupado[] = [];
  let agrupados = 0;
  let cerrados = 0;
  // Taller actual (en la hoja agrupada).
  let actual: Taller | null = null;
  // ¿Ya avisamos de coches sin taller?
  let avisadoSinTaller = false;
  // Momento de alta.
  const ahora = new Date().toISOString();
  // Recorremos las filas siguientes a la cabecera.
  for (const fila of filas.slice(posCabecera + 1)) {
    // Campos de la fila.
    const modelo = leer(fila, 'modelo');
    const matricula = limpiarMatricula(leer(fila, 'matricula'));
    const entradaBruta = leer(fila, 'entrada');
    const nombreTaller = listado ? limpiarNombreTaller(leer(fila, 'taller')) : leer(fila, 'taller');
    const telefono = limpiarTelefono(leer(fila, 'telefono'));
    // Una fila sin modelo, matrícula, fecha ni taller (vacía, o un total suelto) no interesa.
    if (!modelo && !matricula && !entradaBruta && !nombreTaller) continue;
    // Títulos y totales ("TOTAL COCHES:", "COCHES PARA CERRAR"): fuera.
    if (!matricula && /^(TOTAL|COCHES PARA CERRAR)/.test(normalizar(modelo))) continue;
    // Hoja agrupada: una fila sin matrícula ni fecha ni más datos del coche es la banda de un taller.
    const sinDatosDeCoche = !matricula && !entradaBruta && !leer(fila, 'taxi') && !leer(fila, 'cita') && !leer(fila, 'estado');
    if (!plana && modelo && sinDatosDeCoche) {
      // Pasa a ser el taller actual, con su teléfono.
      actual = taller(modelo, telefono);
      continue;
    }
    // Un coche necesita al menos modelo o matrícula.
    if (!modelo && !matricula) continue;
    // Listado de encargos: un encargo con fecha de cierre ya está cerrado.
    if (listado && leer(fila, 'cierre')) {
      cerrados++;
      continue;
    }
    // Taller del coche.
    let propietario: Taller;
    if (plana) {
      // Columna TALLER (si la celda está vacía, «SIN TALLER»).
      propietario = taller(nombreTaller || 'SIN TALLER', telefono);
    } else {
      // Sin banda previa, lo apuntamos a «SIN TALLER» y avisamos una vez.
      if (!actual) {
        actual = taller('SIN TALLER', '');
        if (!avisadoSinTaller) avisos.push('Hay coches antes del primer taller: se apuntan en «SIN TALLER».');
        avisadoSinTaller = true;
      }
      propietario = actual;
    }
    // Nombre para los avisos.
    const quien = matricula || modelo;
    // Fecha de entrada: número de serie de Excel, o fecha escrita.
    const serie = fechaDeSerie(entradaBruta);
    const entrada = serie || leerFechaEscrita(entradaBruta, referencia);
    // Si no se entiende, vacía y avisamos.
    if (entrada === null) avisos.push(`Fecha no entendida en ${quien}: «${entradaBruta}»`);
    // Referencias del encargo (siniestro y, si no hay, número de encargo).
    const siniestros = leerSiniestros(leer(fila, 'siniestro'));
    // (En el PDF el número de encargo trae comas de millares: 190,758,179.)
    const encargo = leer(fila, 'encargo').replace(/^(\d{1,3}(,\d{3})+)$/, (n) => n.replace(/,/g, ''));
    // Listado de encargos: varios encargos del mismo coche en el mismo taller son un solo coche.
    const clave = `${propietario.id}|${matricula}`;
    const previo = listado && matricula ? agrupadosPorClave.get(clave) : undefined;
    if (previo) {
      agrupados++;
      // Se queda la fecha de entrada más antigua.
      if (entrada && (!previo.coche.fechaEntrada || entrada < previo.coche.fechaEntrada)) previo.coche.fechaEntrada = entrada;
      // Y se apuntan sus referencias.
      previo.siniestros = unirSiniestros(previo.siniestros, siniestros);
      if (siniestros.length === 0 && encargo && !previo.encargos.includes(encargo)) previo.encargos.push(encargo);
      continue;
    }
    // Creamos el coche con las mismas mayúsculas que usa el almacén.
    const coche: Coche = {
      id: crearId('c'),
      tallerId: propietario.id,
      siniestros,
      modelo: mayusculas(modelo),
      matricula,
      taxiDiaLibre: mayusculas(leer(fila, 'taxi')),
      fechaEntrada: entrada ?? '',
      fechaCita: mayusculas(citaComoTexto(leer(fila, 'cita'))),
      estado: mayusculas(leer(fila, 'estado')),
      observaciones: leer(fila, 'observaciones'),
      creado: ahora,
    };
    coches.push(coche);
    if (listado) {
      const agrupado = { coche, observaciones: coche.observaciones, siniestros, encargos: siniestros.length === 0 && encargo ? [encargo] : [] };
      listaAgrupados.push(agrupado);
      if (matricula) agrupadosPorClave.set(clave, agrupado);
    }
  }
  // Listado de encargos: los siniestros van a su campo y, si el encargo no trae siniestro, su número de encargo a las observaciones.
  for (const g of listaAgrupados) {
    g.coche.siniestros = g.siniestros;
    const partes = [g.observaciones];
    if (g.encargos.length > 0) partes.push(`${g.encargos.length > 1 ? 'Encargos' : 'Encargo'}: ${g.encargos.join(', ')}`);
    g.coche.observaciones = partes.filter(Boolean).join(' · ');
  }
  // Avisos del listado.
  if (cerrados > 0) avisos.push(`${cerrados} ${cerrados === 1 ? 'encargo ya cerrado (con fecha de cierre) no se importa' : 'encargos ya cerrados (con fecha de cierre) no se importan'}.`);
  if (agrupados > 0) avisos.push(`${agrupados} ${agrupados === 1 ? 'encargo era del mismo coche y taller que otro' : 'encargos eran del mismo coche y taller que otros'}: se juntan y se apuntan todos sus siniestros.`);
  // Resultado.
  return listado ? { talleres, coches, avisos, agrupados, cerrados } : { talleres, coches, avisos };
}

// Prueba todas las hojas y se queda con la que da más coches (con empate, más talleres y, luego, la primera).
export function elegirHojaYInterpretar(hojas: string[][][], referencia: Date): ResultadoImportar {
  // Mejor resultado hasta ahora.
  let mejor: ResultadoImportar = { talleres: [], coches: [], avisos: [] };
  // Probamos cada hoja.
  for (const hoja of hojas) {
    // Resultado de esta hoja.
    const resultado = interpretarTabla(hoja, referencia);
    // Mejor si tiene más coches, o los mismos y más talleres.
    if (resultado.coches.length > mejor.coches.length || (resultado.coches.length === mejor.coches.length && resultado.talleres.length > mejor.talleres.length)) mejor = resultado;
  }
  // Si no se encontró nada, lo decimos.
  if (mejor.coches.length === 0 && mejor.talleres.length === 0) mejor.avisos.push('No encuentro la columna de matrícula (MATRÍCULA u OBJETO)');
  // Mejor hoja.
  return mejor;
}

// Decodifica un CSV en bytes: UTF-8 y, si no lo es, Windows-1252 (el «CSV» de Excel en español).
export function decodificarTexto(bytes: Uint8Array): string {
  try {
    // UTF-8 estricto.
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    // Codificación antigua de Windows.
    return new TextDecoder('windows-1252').decode(bytes);
  }
}
