// =============================================================================
// IMPORTAR · RECONSTRUIR LA HOJA A PARTIR DE UN PDF
// -----------------------------------------------------------------------------
// Un PDF exportado de la hoja no tiene filas ni columnas: solo trozos de texto
// con su posición. Aquí se reconstruye la tabla:
//   1. En cada página se busca la cabecera (MODELO, MATRICULA, TAXI DÍA LIBRE...)
//      y se calcula el centro de cada columna a partir de la posición de sus
//      palabras (un trozo de la cabecera puede traer varias palabras juntas).
//   2. Cada trozo de texto de los datos se asigna a su columna: el que empieza
//      antes que la columna MATRICULA es el MODELO (o el nombre de un taller);
//      los demás, a la columna de cabecera con el centro más cercano.
//   3. LibreOffice y Excel reparten las columnas que no caben en varias páginas
//      (primero las páginas de las primeras columnas, luego las de las demás).
//      Las páginas de columnas posteriores se unen a las primeras por su
//      posición vertical (la altura de cada fila es la misma en todas).
//   4. Las filas resultantes se interpretan como cualquier otra hoja.
// Además se entiende el «LISTADO DE ENCARGOS A PERITOS» de las aseguradoras
// (reconstruirListado): su cabecera (Tipo, Nº Encargo, Siniestro, Objeto...) fija
// las columnas de cada página y las celdas que se parten en varias líneas
// (matrícula, taller, teléfono) se vuelven a unir.
// Todo son funciones puras (sin pdf.js): se prueban con datos inventados.
// =============================================================================

// Carátulas de peritación.
import { esCaratula, interpretarCaratulas, lineasConPagina } from './interpretarCaratula';
// Interpretación de la tabla.
import { elegirHojaYInterpretar, type Hoja, type ResultadoImportar } from './leerTabla';
// Normalizar texto.
import { normalizar } from '@/datos/calculos';

// Un trozo de texto con su posición horizontal.
export interface TrozoPdf {
  texto: string; // Texto del trozo.
  x: number; // Izquierda del trozo.
  ancho: number; // Ancho del trozo.
}

// Una línea de texto: trozos a la misma altura.
export interface LineaPdf {
  y: number; // Altura (más alto = más arriba, como en los PDF).
  trozos: TrozoPdf[]; // Trozos de izquierda a derecha.
}

// Una página: sus líneas, de arriba abajo.
export type PaginaPdf = LineaPdf[];

// Columnas de la hoja, en el orden con el que se arma la tabla.
export const COLUMNAS_PDF = ['modelo', 'matricula', 'taxi', 'entrada', 'cita', 'estado', 'observaciones', 'telefono', 'taller'] as const;
export type ColumnaPdf = (typeof COLUMNAS_PDF)[number];

// Textos de cabecera con los que se arma la tabla (los que reconoce interpretarTabla).
const TITULOS: Record<ColumnaPdf, string> = {
  modelo: 'MODELO',
  matricula: 'MATRICULA',
  taxi: 'TAXI DÍA LIBRE',
  entrada: 'FECHA ENTRADA',
  cita: 'FECHA CITA',
  estado: 'ESTADO TRAS SEMANA',
  observaciones: 'OBSERVACIONES',
  telefono: 'TELÉFONO TALLER',
  taller: 'TALLER',
};

// Una columna encontrada en la cabecera de una página.
export interface ColumnaEncontrada {
  clave: ColumnaPdf; // Cuál es.
  inicio: number; // Dónde empieza su cabecera.
  centro: number; // Centro de su cabecera.
}

// Cabecera de una página.
export interface CabeceraPdf {
  columnas: ColumnaEncontrada[]; // Columnas, de izquierda a derecha.
  yAbajo: number; // Altura de la línea de cabecera más baja: los datos están por debajo.
}

// Palabra de una cabecera con su posición estimada (repartiendo el ancho del trozo por letras).
interface Palabra {
  texto: string; // Palabra normalizada (sin acentos, en mayúsculas).
  inicio: number; // Izquierda estimada.
  fin: number; // Derecha estimada.
}

// Palabras que significan una columna.
const CLAVES: Record<string, ColumnaPdf> = {
  MODELO: 'modelo',
  MATRICULA: 'matricula',
  TAXI: 'taxi',
  ENTRADA: 'entrada',
  CITA: 'cita',
  ESTADO: 'estado',
  OBSERVACIONES: 'observaciones',
  TELEFONO: 'telefono',
  TALLER: 'taller', // Solo cuenta si no sigue a TELÉFONO ("TELÉFONO TALLER" es el teléfono).
};
// Palabras que acompañan a una columna sin ser su nombre ("TAXI DÍA LIBRE", "ESTADO TRAS SEMANA"...).
const ACOMPANANTES = new Set(['FECHA', 'DIA', 'LIBRE', 'TRAS', 'SEMANA', 'AVISO', 'UN', 'MES']);

// Parte un trozo en palabras y calcula dónde está cada una (suponiendo letras del mismo ancho).
function palabrasDe(trozo: TrozoPdf): Palabra[] {
  // Largo del texto (mínimo 1 para no dividir entre 0).
  const largo = Math.max(trozo.texto.length, 1);
  // Palabras con su posición dentro del texto.
  const palabras: Palabra[] = [];
  for (const m of trozo.texto.matchAll(/\S+/g)) {
    // Posición de la palabra dentro del trozo.
    const desde = m.index ?? 0;
    palabras.push({
      texto: normalizar(m[0]),
      inicio: trozo.x + (trozo.ancho * desde) / largo,
      fin: trozo.x + (trozo.ancho * (desde + m[0].length)) / largo,
    });
  }
  // Palabras.
  return palabras;
}

// Busca la cabecera en las líneas de una página (o null si la página no tiene cabecera).
export function buscarCabecera(lineas: PaginaPdf): CabeceraPdf | null {
  // Primera línea con una palabra de cabecera (MODELO, MATRICULA, FECHA CITA...).
  const ancla = lineas.find((linea) => linea.trozos.some((t) => palabrasDe(t).some((p) => p.texto in CLAVES)));
  // Sin ella, la página no tiene cabecera.
  if (!ancla) return null;
  // Líneas de la cabecera: las cercanas (puede ocupar 2 líneas, como «FECHA / ENTRADA») cuyas palabras son de cabecera.
  const lineasCabecera = lineas.filter(
    (linea) => Math.abs(linea.y - ancla.y) <= 25 && linea.trozos.length > 0 && linea.trozos.every((t) => palabrasDe(t).every((p) => p.texto in CLAVES || ACOMPANANTES.has(p.texto))),
  );
  // Columnas encontradas.
  const columnas: ColumnaEncontrada[] = [];
  // Recorremos los trozos de la cabecera.
  for (const linea of lineasCabecera) {
    for (const trozo of linea.trozos) {
      // Palabras del trozo.
      const palabras = palabrasDe(trozo);
      palabras.forEach((palabra, i) => {
        // Solo las palabras que dan nombre a una columna.
        const clave = CLAVES[palabra.texto];
        if (!clave) return;
        // "TALLER" justo después de "TELÉFONO" es parte de esa columna, no una columna nueva.
        if (clave === 'taller' && i > 0 && palabras[i - 1].texto === 'TELEFONO') return;
        // La columna abarca las palabras vecinas que la acompañan (en el mismo trozo): "TAXI DÍA LIBRE", "ESTADO TRAS SEMANA"...
        let desde = i;
        let hasta = i;
        // Hacia atrás solo "FECHA" (FECHA CITA, FECHA ENTRADA).
        if (i > 0 && palabras[i - 1].texto === 'FECHA') desde = i - 1;
        // Hacia delante, mientras sean acompañantes (pero no el nombre de otra columna).
        while (hasta + 1 < palabras.length && ACOMPANANTES.has(palabras[hasta + 1].texto) && palabras[hasta + 1].texto !== 'FECHA') hasta++;
        // El teléfono admite «TALLER» detrás.
        if (clave === 'telefono' && palabras[hasta + 1]?.texto === 'TALLER') hasta++;
        // Inicio y fin de la cabecera de la columna.
        const inicio = palabras[desde].inicio;
        const fin = palabras[hasta].fin;
        // Guardamos la columna (si ya estaba, la primera gana).
        if (!columnas.some((c) => c.clave === clave)) columnas.push({ clave, inicio, centro: (inicio + fin) / 2 });
      });
    }
  }
  // Sin columnas no hay cabecera.
  if (columnas.length === 0) return null;
  // De izquierda a derecha.
  columnas.sort((a, b) => a.centro - b.centro);
  // Los datos empiezan por debajo de la línea de cabecera más baja.
  return { columnas, yAbajo: Math.min(...lineasCabecera.map((l) => l.y)) };
}

// Decide a qué columna pertenece un trozo de texto.
export function asignarColumna(trozo: TrozoPdf, columnas: ColumnaEncontrada[]): ColumnaPdf {
  // Con una sola columna (páginas de observaciones o teléfonos), todo es suyo.
  if (columnas.length === 1) return columnas[0].clave;
  // Si hay columna MODELO y matrícula, lo que empieza antes que la matrícula es el modelo (o el nombre del taller).
  const modelo = columnas.find((c) => c.clave === 'modelo');
  const matricula = columnas.find((c) => c.clave === 'matricula');
  if (modelo && matricula && trozo.x < matricula.inicio - 3) return 'modelo';
  // Si no, la columna con el centro más cercano al centro del trozo.
  const centro = trozo.x + trozo.ancho / 2;
  let mejor = columnas[0];
  for (const columna of columnas) if (Math.abs(columna.centro - centro) < Math.abs(mejor.centro - centro)) mejor = columna;
  // Columna elegida.
  return mejor.clave;
}

// Una fila reconstruida: texto de cada columna.
interface FilaPdf {
  y: number; // Altura de la fila.
  celdas: Partial<Record<ColumnaPdf, string>>; // Texto por columna.
}

// Reparte los trozos de las líneas de datos de una página en filas con columnas.
export function filasDePagina(lineas: PaginaPdf, cabecera: CabeceraPdf): FilaPdf[] {
  // Líneas de datos: por debajo de la cabecera.
  const datos = lineas.filter((linea) => linea.y < cabecera.yAbajo - 0.5);
  // Una fila por línea.
  return datos
    .map((linea) => {
      // Texto de cada columna.
      const celdas: Partial<Record<ColumnaPdf, string>> = {};
      // Trozos de izquierda a derecha.
      for (const trozo of [...linea.trozos].sort((a, b) => a.x - b.x)) {
        // Los trozos vacíos (espacios) no cuentan.
        const texto = trozo.texto.trim();
        if (!texto) continue;
        // Su columna.
        const columna = asignarColumna(trozo, cabecera.columnas);
        // Se junta con lo que ya hubiera en la columna.
        celdas[columna] = celdas[columna] ? `${celdas[columna]} ${texto}` : texto;
      }
      // Fila.
      return { y: linea.y, celdas };
    })
    .filter((fila) => Object.keys(fila.celdas).length > 0);
}

// Máxima diferencia de altura para considerar que dos textos son de la misma fila.
const TOLERANCIA_Y = 6;

// Reconstruye la tabla de un grupo de páginas (una sola hoja del documento).
// Las primeras páginas son las de la columna MODELO; las siguientes, las columnas que no cabían.
export function reconstruirTabla(paginas: PaginaPdf[]): Hoja {
  // Cabecera de cada página.
  const cabeceras = paginas.map(buscarCabecera);
  // Páginas con columna MODELO al principio: son el grupo base.
  let base = 0;
  while (base < paginas.length && cabeceras[base]?.columnas.some((c) => c.clave === 'modelo')) base++;
  // Sin grupo base no hay tabla.
  if (base === 0) return [];
  // Filas de las páginas base: [página][fila].
  const filasBase = paginas.slice(0, base).map((pagina, i) => filasDePagina(pagina, cabeceras[i] as CabeceraPdf));
  // Unimos las páginas siguientes: la página base + k·base + j... corresponde a la base j.
  for (let p = base; p < paginas.length; p++) {
    // Cabecera de esta página (sin ella, no se puede leer).
    const cabecera = cabeceras[p];
    if (!cabecera) continue;
    // Página base a la que corresponde.
    const filas = filasBase[(p - base) % base];
    // Cada fila de la página se une a la fila base más cercana en altura.
    for (const fila of filasDePagina(paginas[p], cabecera)) {
      // Fila base más cercana.
      let cercana: FilaPdf | undefined;
      for (const candidata of filas) if (!cercana || Math.abs(candidata.y - fila.y) < Math.abs(cercana.y - fila.y)) cercana = candidata;
      // Si no hay ninguna lo bastante cerca, ese texto se pierde (p. ej. observaciones en varias líneas).
      if (!cercana || Math.abs(cercana.y - fila.y) > TOLERANCIA_Y) continue;
      // Añadimos sus columnas (sin pisar lo que ya hubiera).
      for (const [clave, texto] of Object.entries(fila.celdas)) {
        const columna = clave as ColumnaPdf;
        cercana.celdas[columna] = cercana.celdas[columna] ? `${cercana.celdas[columna]} ${texto}` : texto;
      }
    }
  }
  // Columnas que aparecen en alguna página (para no crear columnas vacías).
  const usadas = COLUMNAS_PDF.filter((c) => cabeceras.some((cab) => cab?.columnas.some((x) => x.clave === c)));
  // La tabla: cabecera y una fila por cada fila reconstruida, de arriba abajo y página a página.
  const tabla: Hoja = [usadas.map((c) => TITULOS[c])];
  for (const filas of filasBase) for (const fila of filas) tabla.push(usadas.map((c) => fila.celdas[c] ?? ''));
  // Tabla.
  return tabla;
}

// Separa las páginas en secciones (una por hoja del documento): una sección nueva empieza cuando
// vuelve a aparecer la columna MODELO después de páginas de otras columnas, o cuando cambia el tipo de hoja.
export function separarSecciones(paginas: PaginaPdf[]): PaginaPdf[][] {
  // Secciones.
  const secciones: PaginaPdf[][] = [];
  // Tipo de hoja del grupo base actual y si seguimos en él.
  let firma = '';
  let enBase = false;
  for (const pagina of paginas) {
    // Cabecera de la página.
    const cabecera = buscarCabecera(pagina);
    // ¿Es una página de la columna MODELO?
    const conModelo = !!cabecera?.columnas.some((c) => c.clave === 'modelo');
    // Firma: ¿tiene columna TALLER? (una hoja plana, distinta de la agrupada por bandas).
    const nueva = cabecera?.columnas.some((c) => c.clave === 'taller') ? 'taller' : '';
    // Empieza sección nueva: primera página, o página con modelo tras salir del grupo base, o con otro tipo de columnas.
    if (secciones.length === 0 || (conModelo && (!enBase || nueva !== firma))) {
      secciones.push([]);
      firma = nueva;
    }
    // Estado: ¿seguimos en el grupo base?
    enBase = conModelo;
    // La página va a la última sección.
    secciones[secciones.length - 1].push(pagina);
  }
  // Secciones.
  return secciones;
}

// -----------------------------------------------------------------------------
// Listado de encargos de la aseguradora
// -----------------------------------------------------------------------------

// Una columna de la cabecera del listado: su texto y el centro (el texto de las celdas va centrado).
export interface ColumnaListado {
  texto: string; // Texto de la cabecera, tal cual ("NºEncargo", "F. Visita"...).
  centro: number; // Centro horizontal.
}

// Cabecera del listado en una página.
export interface CabeceraListado {
  columnas: ColumnaListado[]; // De izquierda a derecha.
  yAbajo: number; // Altura de la línea de cabecera: los datos están por debajo.
}

// Busca la cabecera del listado de encargos (una línea con «Siniestro» y «Objeto» o «Matrícula»), o null.
export function buscarCabeceraListado(lineas: PaginaPdf): CabeceraListado | null {
  for (const linea of lineas) {
    // Textos de la línea (unimos los trozos que casi se tocan: un mismo título partido).
    const unidos: TrozoPdf[] = [];
    for (const t of [...linea.trozos].sort((a, b) => a.x - b.x)) {
      const ultimo = unidos[unidos.length - 1];
      if (ultimo && t.x - (ultimo.x + ultimo.ancho) < 2) unidos[unidos.length - 1] = { texto: `${ultimo.texto}${t.texto}`, x: ultimo.x, ancho: t.x + t.ancho - ultimo.x };
      else unidos.push({ ...t });
    }
    // Palabras de la línea.
    const textos = unidos.map((t) => normalizar(t.texto));
    // Debe tener «SINIESTRO» y «OBJETO» (o «MATRÍCULA») como títulos enteros y varias columnas.
    if (unidos.length >= 4 && textos.includes('SINIESTRO') && (textos.includes('OBJETO') || textos.includes('MATRICULA'))) {
      return { columnas: unidos.map((t) => ({ texto: t.texto.trim(), centro: t.x + t.ancho / 2 })), yAbajo: linea.y };
    }
  }
  return null;
}

// Junta un trozo de texto a una celda: sin espacio si la celda acaba en guion pegado a una letra o cifra (matrícula «1111-» + «AAA»), con espacio si no.
function unirCelda(actual: string, texto: string): string {
  if (!actual) return texto;
  return /[A-Za-z0-9]-$/.test(actual) ? `${actual}${texto}` : `${actual} ${texto}`;
}

// Reconstruye la tabla del listado de encargos (o null si el PDF no es uno).
// Cada página con cabecera fija sus columnas (las páginas sin cabecera usan la última); un encargo empieza en la
// línea con texto en la primera columna (Tipo) o en la de siniestro/encargo, y las líneas siguientes sin eso
// (aunque sean de otra página) son la continuación de sus celdas.
export function reconstruirListado(paginas: PaginaPdf[]): Hoja | null {
  // Cabecera vigente.
  let cabecera: CabeceraListado | null = null;
  // Primera cabecera encontrada (la que se pone en la tabla).
  let primera: CabeceraListado | null = null;
  // Encargos (una lista de celdas por encargo).
  const registros: string[][] = [];
  for (const pagina of paginas) {
    // ¿Esta página trae su cabecera?
    const propia = buscarCabeceraListado(pagina);
    if (propia) {
      cabecera = propia;
      primera ??= propia;
    }
    // Sin cabecera todavía, no sabemos leer.
    if (!cabecera) continue;
    // Líneas de datos: bajo la cabecera de la página (o todas, si no trae).
    const lineas = propia ? pagina.filter((l) => l.y < propia.yAbajo - 0.5) : pagina;
    // Columnas que marcan el inicio de un encargo: la primera, siniestro y nº de encargo.
    const inicio = cabecera.columnas.map((c, i) => i === 0 || /SINIESTRO|ENCARGO/.test(normalizar(c.texto)));
    for (const linea of lineas) {
      // Texto de cada columna en esta línea (la columna con el centro más cercano).
      const celdas: string[] = cabecera.columnas.map(() => '');
      for (const trozo of [...linea.trozos].sort((a, b) => a.x - b.x)) {
        const texto = trozo.texto.trim();
        if (!texto) continue;
        const centro = trozo.x + trozo.ancho / 2;
        let mejor = 0;
        cabecera.columnas.forEach((c, i) => {
          if (Math.abs(c.centro - centro) < Math.abs((cabecera as CabeceraListado).columnas[mejor].centro - centro)) mejor = i;
        });
        celdas[mejor] = celdas[mejor] ? `${celdas[mejor]} ${texto}` : texto;
      }
      // Línea vacía: nada.
      if (celdas.every((c) => !c)) continue;
      // ¿Empieza un encargo nuevo?
      if (celdas.some((c, i) => c && inicio[i])) registros.push(celdas);
      else if (registros.length > 0) {
        // Continuación: se añade a cada columna del encargo anterior.
        const ultimo = registros[registros.length - 1];
        celdas.forEach((c, i) => {
          if (c) ultimo[i] = unirCelda(ultimo[i], c);
        });
      }
    }
  }
  // Sin cabecera o sin encargos, no es un listado.
  if (!primera || registros.length === 0) return null;
  // La tabla: cabecera y un encargo por fila.
  return [primera.columnas.map((c) => c.texto), ...registros];
}

// Interpreta las páginas de un PDF: cada sección se reconstruye como tabla y se elige la que más coches da.
export function interpretarPaginasPdf(paginas: PaginaPdf[], referencia: Date): ResultadoImportar {
  // ¿Son carátulas de peritación (fichas de siniestro)? Se prueban antes que las tablas.
  const conPagina = lineasConPagina(paginas);
  const lineasCaratula = conPagina.map((l) => l.texto);
  if (esCaratula(lineasCaratula)) return interpretarCaratulas(lineasCaratula, referencia, conPagina.map((l) => l.pagina));
  // ¿Es un listado de encargos de la aseguradora?
  const listado = reconstruirListado(paginas);
  if (listado) return elegirHojaYInterpretar([listado], referencia);
  // Tablas de cada sección.
  const tablas = separarSecciones(paginas).map(reconstruirTabla);
  // Interpretamos y elegimos la mejor.
  return elegirHojaYInterpretar(tablas, referencia);
}
