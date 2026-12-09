// =============================================================================
// IMPORTAR · LEER EXCEL ANTIGUO (.xls, BIFF8) SIN LIBRERÍAS
// -----------------------------------------------------------------------------
// Un .xls de Excel 97-2003 es un «archivo compuesto» de Microsoft (OLE2, como un
// pequeño disco duro con carpetas) y, dentro, un flujo «Workbook» con registros
// BIFF8. Este lector hace las dos cosas, en TypeScript puro:
//   1. Abre el contenedor: cabecera, tabla de sectores (FAT, con sus sectores
//      extra DIFAT), directorio y flujos pequeños (< 4096 bytes: «mini stream»).
//   2. Lee los registros del libro: nombres de hojas (BOUNDSHEET), textos
//      compartidos (SST + CONTINUE), formatos (FORMAT/XF) y las celdas
//      (LABELSST, LABEL, RSTRING, NUMBER, RK, MULRK, BOOLERR, FORMULA + STRING).
// Devuelve lo mismo que leerXlsx y leerOds: hojas → filas → celdas de texto.
// Los números con formato de fecha salen como «AAAA-MM-DD».
// Solo funciones puras: se prueba en node con archivos inventados.
// =============================================================================

// Utilidades de hojas compartidas con el resto de lectores.
import { limpiarFila, MAX_COLUMNAS } from './leerTabla';

// Marcas especiales de la tabla de sectores.
const FIN_CADENA = 0xfffffffe;
const LIBRE = 0xffffffff;

// -----------------------------------------------------------------------------
// Contenedor OLE2
// -----------------------------------------------------------------------------

// Error de archivo dañado.
function danado(): Error {
  return new Error('El archivo .xls no se puede leer. ¿Está dañado?');
}

// Lee la tabla de sectores y devuelve la lista de sectores de una cadena (con tope por si hay un bucle).
function cadenaDeSectores(inicio: number, tabla: Uint32Array): number[] {
  // Sectores recorridos.
  const sectores: number[] = [];
  // Seguimos hasta el final de la cadena (o hasta un sector que no existe).
  for (let s = inicio; s < tabla.length && s !== FIN_CADENA && s !== LIBRE; s = tabla[s]) {
    sectores.push(s);
    // Una cadena no puede ser más larga que la tabla: si lo es, hay un bucle.
    if (sectores.length > tabla.length) throw danado();
  }
  // Cadena completa.
  return sectores;
}

// Abre un archivo compuesto y devuelve el contenido del flujo «Workbook» (o «Book»).
export function leerFlujoLibro(bytes: Uint8Array): Uint8Array {
  // Cabecera mínima.
  if (bytes.length < 512) throw danado();
  // Vista para leer números.
  const vista = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u32 = (posicion: number): number => vista.getUint32(posicion, true);
  // Tamaños de sector: 512 (versión 3) o 4096 (versión 4); el mini sector es de 64.
  const tamanoSector = 1 << vista.getUint16(0x1e, true);
  const tamanoMini = 1 << vista.getUint16(0x20, true);
  if (tamanoSector < 128 || tamanoSector > 65536 || tamanoMini < 4 || tamanoMini > tamanoSector) throw danado();
  // Los flujos de menos de este tamaño viven en el «mini stream».
  const corte = u32(0x38);
  // El sector 0 empieza tras la cabecera (que ocupa un sector entero, con un mínimo de 512 bytes).
  const base = Math.max(512, tamanoSector);
  // Contenido de un sector.
  const sector = (n: number): Uint8Array => {
    const inicio = base + n * tamanoSector;
    // Un sector fuera del archivo es un archivo cortado: leemos lo que haya.
    if (inicio >= bytes.length) throw danado();
    return bytes.subarray(inicio, Math.min(inicio + tamanoSector, bytes.length));
  };
  // Sectores de la tabla FAT: los 109 de la cabecera y, si hacen falta más, los de los sectores DIFAT.
  const sectoresFat: number[] = [];
  for (let i = 0; i < 109; i++) {
    const s = u32(0x4c + i * 4);
    if (s !== LIBRE && s !== FIN_CADENA) sectoresFat.push(s);
  }
  // Cadena de sectores DIFAT: cada uno trae (tamaño/4 − 1) sectores FAT y, al final, el siguiente DIFAT.
  let difat = u32(0x44);
  const numDifat = u32(0x48);
  for (let i = 0; i < numDifat && difat !== FIN_CADENA && difat !== LIBRE; i++) {
    const datos = sector(difat);
    const v = new DataView(datos.buffer, datos.byteOffset, datos.byteLength);
    const entradas = Math.floor(datos.length / 4) - 1;
    for (let j = 0; j < entradas; j++) {
      const s = v.getUint32(j * 4, true);
      if (s !== LIBRE && s !== FIN_CADENA) sectoresFat.push(s);
    }
    difat = v.getUint32(entradas * 4, true);
  }
  // La FAT completa: para cada sector, cuál es el siguiente.
  const porSector = tamanoSector / 4;
  const fat = new Uint32Array(sectoresFat.length * porSector);
  sectoresFat.forEach((s, i) => {
    const datos = sector(s);
    const v = new DataView(datos.buffer, datos.byteOffset, datos.byteLength);
    for (let j = 0; j < Math.floor(datos.length / 4); j++) fat[i * porSector + j] = v.getUint32(j * 4, true);
  });
  // Lee un flujo normal (por la FAT), recortado a su tamaño si se conoce.
  const leerFlujo = (inicio: number, tamano?: number): Uint8Array => {
    const sectores = cadenaDeSectores(inicio, fat);
    const salida = new Uint8Array(sectores.length * tamanoSector);
    sectores.forEach((s, i) => salida.set(sector(s), i * tamanoSector));
    return tamano === undefined ? salida : salida.subarray(0, Math.min(tamano, salida.length));
  };
  // Directorio: entradas de 128 bytes.
  const directorio = leerFlujo(u32(0x30));
  const vd = new DataView(directorio.buffer, directorio.byteOffset, directorio.byteLength);
  // Cada entrada: nombre, tipo, sector inicial y tamaño.
  const entradas: { nombre: string; tipo: number; inicio: number; tamano: number }[] = [];
  for (let desde = 0; desde + 128 <= directorio.length; desde += 128) {
    // Longitud del nombre en bytes (con el cero final).
    const largo = Math.min(Math.max(vd.getUint16(desde + 0x40, true) - 2, 0), 62);
    let nombre = '';
    for (let i = 0; i < largo; i += 2) nombre += String.fromCharCode(vd.getUint16(desde + i, true));
    entradas.push({ nombre, tipo: directorio[desde + 0x42], inicio: vd.getUint32(desde + 0x74, true), tamano: vd.getUint32(desde + 0x78, true) });
  }
  // El flujo del libro (sin distinguir mayúsculas): «Workbook» en Excel 97+, «Book» en las versiones anteriores.
  const libro = entradas.find((e) => e.tipo === 2 && /^(workbook|book)$/i.test(e.nombre));
  if (!libro) throw new Error('El archivo .xls no contiene ninguna hoja de cálculo.');
  // Flujo grande: por la FAT.
  if (libro.tamano >= corte) return leerFlujo(libro.inicio, libro.tamano);
  // Flujo pequeño: por el mini stream, que es el flujo de la entrada raíz, cortado en mini sectores.
  const raiz = entradas[0];
  if (!raiz || raiz.tipo !== 5) throw danado();
  const miniFlujo = leerFlujo(raiz.inicio, raiz.tamano);
  // Tabla de mini sectores (mini FAT): su cadena empieza en la cabecera.
  const bytesMiniFat = leerFlujo(u32(0x3c));
  const vm = new DataView(bytesMiniFat.buffer, bytesMiniFat.byteOffset, bytesMiniFat.byteLength);
  const miniFat = new Uint32Array(Math.floor(bytesMiniFat.length / 4));
  for (let i = 0; i < miniFat.length; i++) miniFat[i] = vm.getUint32(i * 4, true);
  // Unimos los mini sectores del flujo.
  const minis = cadenaDeSectores(libro.inicio, miniFat);
  const salida = new Uint8Array(minis.length * tamanoMini);
  minis.forEach((m, i) => salida.set(miniFlujo.subarray(m * tamanoMini, (m + 1) * tamanoMini), i * tamanoMini));
  // Recortado a su tamaño.
  return salida.subarray(0, Math.min(libro.tamano, salida.length));
}

// -----------------------------------------------------------------------------
// Lector de textos BIFF8 (con CONTINUE)
// -----------------------------------------------------------------------------

// Lee bytes de una lista de trozos (el registro SST más sus CONTINUE) como si fueran uno solo,
// salvo en los textos, donde cada trozo nuevo empieza con un byte de formato propio.
class LectorTrozos {
  // Trozo actual y posición dentro de él.
  private trozo = 0;
  private pos = 0;

  constructor(private readonly trozos: Uint8Array[]) {}

  // ¿Se acabó todo?
  get fin(): boolean {
    // Saltamos trozos agotados.
    while (this.trozo < this.trozos.length && this.pos >= this.trozos[this.trozo].length) {
      this.trozo++;
      this.pos = 0;
    }
    return this.trozo >= this.trozos.length;
  }

  // Siguiente byte (0 si no hay más).
  byte(): number {
    if (this.fin) return 0;
    return this.trozos[this.trozo][this.pos++];
  }

  // Número de 16 bits.
  u16(): number {
    return this.byte() | (this.byte() << 8);
  }

  // Número de 32 bits sin signo.
  u32(): number {
    return (this.byte() | (this.byte() << 8) | (this.byte() << 16) | (this.byte() << 24)) >>> 0;
  }

  // Se salta n bytes, pasando de un trozo al siguiente sin leer bytes de formato.
  saltar(n: number): void {
    while (n > 0 && !this.fin) {
      const quedan = this.trozos[this.trozo].length - this.pos;
      const salto = Math.min(n, quedan);
      this.pos += salto;
      n -= salto;
    }
  }

  // Lee un texto Unicode de Excel: cch (1 o 2 bytes), opciones, [runs], [ext] y letras.
  // Si el texto se parte entre dos trozos, el trozo nuevo empieza con un byte que dice si las letras restantes
  // son de 1 o de 2 bytes.
  texto(bytesLargo: 1 | 2): string {
    // Número de letras.
    const letras = bytesLargo === 1 ? this.byte() : this.u16();
    // Opciones: bit 0 = letras de 2 bytes, bit 2 = datos fonéticos, bit 3 = formato rico.
    const opciones = this.byte();
    // Runs de formato (4 bytes cada uno) y datos fonéticos (su tamaño).
    const runs = opciones & 0x08 ? this.u16() : 0;
    const extension = opciones & 0x04 ? this.u32() : 0;
    // Letras.
    let doble = (opciones & 0x01) !== 0;
    let restantes = letras;
    let salida = '';
    while (restantes > 0) {
      // Trozo agotado: el siguiente empieza con su propio byte de opciones.
      if (this.trozo < this.trozos.length && this.pos >= this.trozos[this.trozo].length) {
        this.trozo++;
        this.pos = 0;
        if (this.trozo >= this.trozos.length) break;
        doble = (this.trozos[this.trozo][this.pos++] & 0x01) !== 0;
        continue;
      }
      if (this.trozo >= this.trozos.length) break;
      // Letras que caben en lo que queda del trozo.
      const actual = this.trozos[this.trozo];
      const caben = Math.min(restantes, Math.floor((actual.length - this.pos) / (doble ? 2 : 1)));
      // Con una letra de 2 bytes partida por la mitad (no debería pasar), pasamos al siguiente trozo.
      if (caben <= 0) {
        this.pos = actual.length;
        continue;
      }
      for (let i = 0; i < caben; i++) {
        salida += String.fromCharCode(doble ? actual[this.pos] | (actual[this.pos + 1] << 8) : actual[this.pos]);
        this.pos += doble ? 2 : 1;
      }
      restantes -= caben;
    }
    // Saltamos los datos que no nos interesan.
    this.saltar(runs * 4 + extension);
    // Texto leído.
    return salida;
  }
}

// -----------------------------------------------------------------------------
// Fechas y formatos
// -----------------------------------------------------------------------------

// Formatos de fecha que trae Excel de fábrica (14-22 y 45-47).
function esFormatoFechaIncorporado(id: number): boolean {
  return (id >= 14 && id <= 22) || (id >= 45 && id <= 47);
}

// ¿Un formato escrito (por ejemplo «dd/mm/yyyy») es de fecha?
export function esFormatoFecha(formato: string): boolean {
  // Quitamos lo que no son códigos: textos entre comillas, corchetes ([Red], [$-0C0A]), caracteres escapados y AM/PM.
  const codigos = formato
    .split(';')[0]
    .replace(/"[^"]*"/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\\./g, '')
    .replace(/[_*].?/g, '')
    .replace(/AM\/PM|A\/P/gi, '');
  // Si queda alguna letra que no es de fecha («General», «Estándar»...), no lo es.
  if (/[^dmyhsegbDMYHSEGB\W]/.test(codigos.replace(/\d/g, ''))) return false;
  // Con marcador de número (0, #, ?) tampoco.
  if (/[0#?]/.test(codigos)) return false;
  // Día o año: fecha. Mes sin horas ni segundos («mmm-yy» sí; «h:mm» no).
  return /[dy]/i.test(codigos) || (/m/i.test(codigos) && !/[hs]/i.test(codigos));
}

// Convierte un número de serie de Excel en «AAAA-MM-DD» (o '' si no es una fecha válida).
export function serieAFecha(serie: number, sistema1904: boolean): string {
  // Solo días enteros positivos tienen sentido como fecha.
  const dias = Math.floor(serie);
  if (!Number.isFinite(dias) || dias < 1) return '';
  // Día 0 de cada sistema: en 1900 Excel cree que 1900 fue bisiesto (el día 60 no existe), así que
  // hasta el día 59 el origen es un día antes.
  const origen = sistema1904 ? Date.UTC(1904, 0, 1) : dias < 60 ? Date.UTC(1899, 11, 31) : Date.UTC(1899, 11, 30);
  // Fecha en UTC (así la zona horaria no influye).
  const fecha = new Date(origen + dias * 864e5);
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${fecha.getUTCFullYear()}-${dos(fecha.getUTCMonth() + 1)}-${dos(fecha.getUTCDate())}`;
}

// Valor de un RK (número comprimido en 4 bytes).
function valorRk(rk: number): number {
  // Bit 1: entero de 30 bits (con signo); si no, los 30 bits altos de un número de 64 bits.
  let valor: number;
  if (rk & 2) valor = (rk | 0) >> 2;
  else {
    const buffer = new DataView(new ArrayBuffer(8));
    buffer.setUint32(4, (rk & 0xfffffffc) >>> 0, true);
    valor = buffer.getFloat64(0, true);
  }
  // Bit 0: el valor está multiplicado por 100.
  return rk & 1 ? valor / 100 : valor;
}

// -----------------------------------------------------------------------------
// Registros BIFF8
// -----------------------------------------------------------------------------

// Un registro: tipo y datos.
interface Registro {
  id: number;
  datos: Uint8Array;
}

// Siguiente registro desde una posición (o null si no hay más).
function registroEn(flujo: Uint8Array, posicion: number): (Registro & { siguiente: number }) | null {
  if (posicion + 4 > flujo.length) return null;
  const id = flujo[posicion] | (flujo[posicion + 1] << 8);
  const largo = flujo[posicion + 2] | (flujo[posicion + 3] << 8);
  const fin = Math.min(posicion + 4 + largo, flujo.length);
  return { id, datos: flujo.subarray(posicion + 4, fin), siguiente: posicion + 4 + largo };
}

// Registros que usamos.
const REG = {
  BOF: 0x0809,
  EOF: 0x000a,
  CONTINUE: 0x003c,
  FILEPASS: 0x002f,
  DATEMODE: 0x0022,
  BOUNDSHEET: 0x0085,
  SST: 0x00fc,
  FORMAT: 0x041e,
  XF: 0x00e0,
  LABELSST: 0x00fd,
  LABEL: 0x0204,
  RSTRING: 0x00d6,
  NUMBER: 0x0203,
  RK: 0x027e,
  MULRK: 0x00bd,
  BOOLERR: 0x0205,
  FORMULA: 0x0006,
  STRING: 0x0207,
};

// Lee todas las hojas de un .xls: hojas → filas → celdas (texto recortado).
export function leerXls(bytes: Uint8Array): string[][][] {
  // Flujo del libro (error si no es un archivo compuesto válido).
  const flujo = leerFlujoLibro(bytes);
  // Primer registro: debe ser BOF de BIFF8 (versión 0x0600).
  const primero = registroEn(flujo, 0);
  if (!primero || primero.id !== REG.BOF) throw danado();
  if (primero.datos.length >= 2 && (primero.datos[0] | (primero.datos[1] << 8)) < 0x0600) {
    throw new Error('Este .xls es de una versión de Excel demasiado antigua (anterior a 97). Ábrelo en Excel y guárdalo como .xlsx.');
  }
  // Datos del libro.
  const textos: string[] = []; // Textos compartidos (SST).
  const formatos = new Map<number, string>(); // Formatos escritos (FORMAT).
  const formatoDeXf: number[] = []; // Formato de cada XF, por orden.
  const hojas: { nombre: string; posicion: number; tipo: number }[] = [];
  let sistema1904 = false;
  // Recorremos el apartado general, hasta el EOF (con BOF anidados por si los hay).
  let profundidad = 0;
  for (let pos = 0; ; ) {
    const registro = registroEn(flujo, pos);
    if (!registro) break;
    pos = registro.siguiente;
    const { id, datos } = registro;
    const v = new DataView(datos.buffer, datos.byteOffset, datos.byteLength);
    if (id === REG.BOF) profundidad++;
    else if (id === REG.EOF) {
      profundidad--;
      if (profundidad <= 0) break;
    } else if (id === REG.FILEPASS) throw new Error('El archivo .xls está protegido con contraseña.');
    else if (id === REG.DATEMODE && datos.length >= 2) sistema1904 = v.getUint16(0, true) === 1;
    else if (id === REG.BOUNDSHEET && datos.length >= 8) {
      // Posición de la hoja en el flujo, tipo (0 = hoja de cálculo) y nombre.
      const nombre = new LectorTrozos([datos.subarray(6)]).texto(1);
      hojas.push({ nombre, posicion: v.getUint32(0, true), tipo: datos[5] });
    } else if (id === REG.FORMAT && datos.length >= 4) formatos.set(v.getUint16(0, true), new LectorTrozos([datos.subarray(2)]).texto(2));
    else if (id === REG.XF && datos.length >= 4) formatoDeXf.push(v.getUint16(2, true));
    else if (id === REG.SST) {
      // El SST sigue en los CONTINUE que vengan detrás: los juntamos como trozos.
      const trozos = [datos.subarray(8)];
      for (let siguiente = registroEn(flujo, pos); siguiente && siguiente.id === REG.CONTINUE; siguiente = registroEn(flujo, pos)) {
        trozos.push(siguiente.datos);
        pos = siguiente.siguiente;
      }
      // Textos únicos (los primeros 8 bytes son los totales).
      const unicos = datos.length >= 8 ? v.getUint32(4, true) : 0;
      const lector = new LectorTrozos(trozos);
      for (let i = 0; i < unicos && !lector.fin; i++) textos.push(lector.texto(2));
    }
  }
  // ¿El XF tiene formato de fecha? (con caché).
  const cacheFecha = new Map<number, boolean>();
  const xfEsFecha = (xf: number): boolean => {
    const guardado = cacheFecha.get(xf);
    if (guardado !== undefined) return guardado;
    const formato = formatoDeXf[xf];
    let fecha = false;
    if (formato !== undefined) {
      const escrito = formatos.get(formato);
      fecha = escrito !== undefined ? esFormatoFecha(escrito) : esFormatoFechaIncorporado(formato);
    }
    cacheFecha.set(xf, fecha);
    return fecha;
  };
  // Texto de un número según su formato.
  const numero = (xf: number, valor: number): string => {
    // Fecha: AAAA-MM-DD (si no se puede, el número tal cual).
    if (xfEsFecha(xf)) {
      const fecha = serieAFecha(valor, sistema1904);
      if (fecha) return fecha;
    }
    return Number.isFinite(valor) ? String(valor) : '';
  };
  // Cada hoja.
  return hojas.map((hoja) => {
    // Solo las hojas de cálculo (las de gráficos y macros quedan vacías para no descuadrar el orden).
    if (hoja.tipo !== 0) return [];
    // Celdas por fila.
    const filas = new Map<number, string[]>();
    // Escribe una celda.
    const poner = (fila: number, columna: number, texto: string) => {
      if (columna >= MAX_COLUMNAS) return;
      let celdas = filas.get(fila);
      if (!celdas) filas.set(fila, (celdas = []));
      while (celdas.length < columna) celdas.push('');
      celdas[columna] = texto;
    };
    // Fórmula pendiente de su STRING.
    let formulaTexto: { fila: number; columna: number } | null = null; // Se rellena al llegar su STRING.
    let profundidadHoja = 0;
    for (let pos = hoja.posicion; ; ) {
      const registro = registroEn(flujo, pos);
      if (!registro) break;
      pos = registro.siguiente;
      const { id, datos } = registro;
      const v = new DataView(datos.buffer, datos.byteOffset, datos.byteLength);
      if (id === REG.BOF) {
        profundidadHoja++;
        continue;
      }
      if (id === REG.EOF) {
        profundidadHoja--;
        if (profundidadHoja <= 0) break;
        continue;
      }
      // Texto resultado de la fórmula anterior.
      if (id === REG.STRING) {
        if (formulaTexto) poner(formulaTexto.fila, formulaTexto.columna, new LectorTrozos([datos]).texto(2));
        formulaTexto = null;
        continue;
      }
      // Celdas con fila, columna y formato al principio.
      if (datos.length < 6) continue;
      const fila = v.getUint16(0, true);
      const columna = v.getUint16(2, true);
      const xf = v.getUint16(4, true);
      if (id === REG.LABELSST && datos.length >= 10) poner(fila, columna, textos[v.getUint32(6, true)] ?? '');
      else if (id === REG.LABEL || id === REG.RSTRING) poner(fila, columna, new LectorTrozos([datos.subarray(6)]).texto(2));
      else if (id === REG.NUMBER && datos.length >= 14) poner(fila, columna, numero(xf, v.getFloat64(6, true)));
      else if (id === REG.RK && datos.length >= 10) poner(fila, columna, numero(xf, valorRk(v.getUint32(6, true))));
      else if (id === REG.MULRK) {
        // Varios RK seguidos: [fila, primera columna] y, por cada uno, [xf, rk]; al final, la última columna.
        for (let i = 4, c = columna; i + 6 <= datos.length - 2; i += 6, c++) poner(fila, c, numero(v.getUint16(i, true), valorRk(v.getUint32(i + 2, true))));
      } else if (id === REG.BOOLERR && datos.length >= 8) {
        // Booleano (si no es error); los errores quedan vacíos.
        if (datos[7] === 0) poner(fila, columna, datos[6] ? 'VERDADERO' : 'FALSO');
      } else if (id === REG.FORMULA && datos.length >= 14) {
        // Resultado: número, o (con 0xFFFF al final de los 8 bytes) texto, booleano, error o vacío.
        if (v.getUint16(12, true) === 0xffff) {
          const tipo = datos[6];
          if (tipo === 0) formulaTexto = { fila, columna }; // El texto viene en el registro STRING siguiente.
          else if (tipo === 1) poner(fila, columna, datos[8] ? 'VERDADERO' : 'FALSO');
        } else poner(fila, columna, numero(xf, v.getFloat64(6, true)));
      }
    }
    // Filas en orden, con las vacías entre medias (conservan los números de fila).
    const ultima = Math.max(-1, ...filas.keys());
    const salida: string[][] = [];
    for (let f = 0; f <= ultima; f++) salida.push(limpiarFila(filas.get(f) ?? []));
    return salida;
  });
}
