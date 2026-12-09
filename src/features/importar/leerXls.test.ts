// Pruebas del lector de .xls (BIFF8): se construye un archivo compuesto pequeño con datos inventados.
import { esFormatoFecha, leerFlujoLibro, leerXls, serieAFecha } from './leerXls';

// ---------------------------------------------------------------------------
// Constructor de registros BIFF8
// ---------------------------------------------------------------------------

// Bytes de números pequeños.
const u16 = (n: number) => [n & 255, (n >> 8) & 255];
const u32 = (n: number) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
const f64 = (n: number) => {
  const d = new DataView(new ArrayBuffer(8));
  d.setFloat64(0, n, true);
  return [...new Uint8Array(d.buffer)];
};
// Un registro: id, longitud y datos.
const reg = (id: number, datos: number[]) => [...u16(id), ...u16(datos.length), ...datos];
// Letras comprimidas (1 byte) o UTF-16.
const latin = (t: string) => [...t].map((c) => c.charCodeAt(0));
const utf16 = (t: string) => [...t].flatMap((c) => u16(c.charCodeAt(0)));
// Texto Unicode de Excel (cch de 2 bytes), comprimido o en UTF-16.
const texto2 = (t: string, doble = false) => [...u16(t.length), doble ? 1 : 0, ...(doble ? utf16(t) : latin(t))];

// Libro de prueba: devuelve los bytes del flujo «Workbook».
function crearLibro(): number[] {
  // SST: tres textos. El tercero ("ABCDEFGHIJ") se parte en un CONTINUE y cambia de 1 a 2 bytes por letra.
  const cadenas1 = [...texto2('Hola'), ...texto2('Ñandú ✓', true)];
  const largo = [...u16(10), 0, ...latin('ABCDE')];
  // El cuarto texto es «Rica» con formato rico (1 run de 4 bytes) y datos fonéticos (3 bytes).
  const cuarto = [...u16(4), 0x0c, ...u16(1), ...u32(3), ...latin('Rica'), 0, 0, 0, 0, 7, 8, 9];
  const continuacion = reg(0x003c, [1, ...utf16('FGHIJ'), ...cuarto]);
  // El SST declara 5 textos en total y 4 únicos; el CONTINUE empieza con el byte de opciones del texto partido.
  const sstFinal = reg(0x00fc, [...u32(5), ...u32(4), ...cadenas1, ...largo]);
  // Formatos: el 164 es una fecha escrita y el 165 un número.
  const formatos = [...reg(0x041e, [...u16(164), ...texto2('dd/mm/yyyy')]), ...reg(0x041e, [...u16(165), ...texto2('0.00')])];
  // XF: 0 = general, 1 = fecha incorporada (14), 2 = fecha escrita (164), 3 = número (165).
  const xf = (ifmt: number) => reg(0x00e0, [...u16(0), ...u16(ifmt), ...new Array(16).fill(0)]);
  const xfs = [xf(0), xf(14), xf(164), xf(165)];
  const bof = (tipo: number) => reg(0x0809, [...u16(0x0600), ...u16(tipo), ...new Array(12).fill(0)]);
  const eof = reg(0x000a, []);
  // Hoja: cabecera con LABELSST, número con fecha, RK entero, MULRK, fórmula de texto, booleano.
  const rk = (valor: number) => u32(((valor << 2) | 2) >>> 0);
  const rkCien = u32(((12345 << 2) | 2 | 1) >>> 0); // 123.45
  const hoja = [
    ...bof(0x10),
    // Fila 0: LABELSST 0 ("Hola"), 1, 2, 3 (rico).
    ...reg(0x00fd, [...u16(0), ...u16(0), ...u16(0), ...u32(0)]),
    ...reg(0x00fd, [...u16(0), ...u16(1), ...u16(0), ...u32(1)]),
    ...reg(0x00fd, [...u16(0), ...u16(2), ...u16(0), ...u32(2)]),
    ...reg(0x00fd, [...u16(0), ...u16(3), ...u16(0), ...u32(3)]),
    // Fila 2: NUMBER con fecha (46000 = 2025-12-09), NUMBER normal y con formato 165.
    ...reg(0x0203, [...u16(2), ...u16(0), ...u16(2), ...f64(46000)]),
    ...reg(0x0203, [...u16(2), ...u16(1), ...u16(0), ...f64(310.08)]),
    ...reg(0x0203, [...u16(2), ...u16(2), ...u16(3), ...f64(7)]),
    // Fila 3: RK entero con fecha incorporada, RK con /100, MULRK de dos celdas (columnas 3 y 4).
    ...reg(0x027e, [...u16(3), ...u16(0), ...u16(1), ...rk(45000)]),
    ...reg(0x027e, [...u16(3), ...u16(1), ...u16(0), ...rkCien]),
    ...reg(0x00bd, [...u16(3), ...u16(3), ...u16(0), ...rk(-5), ...u16(0), ...rk(77), ...u16(4)]),
    // Fila 4: LABEL, booleano, error y fórmula de texto con su STRING.
    ...reg(0x0204, [...u16(4), ...u16(0), ...u16(0), ...texto2('Etiqueta')]),
    ...reg(0x0205, [...u16(4), ...u16(1), ...u16(0), 1, 0]),
    ...reg(0x0205, [...u16(4), ...u16(2), ...u16(0), 7, 1]),
    ...reg(0x0006, [...u16(4), ...u16(3), ...u16(0), 0, 0, 0, 0, 0, 0, 0xff, 0xff, ...new Array(6).fill(0)]),
    ...reg(0x0207, texto2('Calculado')),
    ...eof,
  ];
  // Armamos el flujo: globales con la posición de la hoja (que depende de su propio tamaño).
  const globalesSin = (posicion: number) => [
    ...bof(0x05),
    ...reg(0x0022, [...u16(0)]),
    ...formatos,
    ...xfs.flat(),
    ...reg(0x0085, [...u32(posicion), 0, 0, 5, 0, ...latin('Hoja1')]),
    ...reg(0x0085, [...u32(0), 0, 2, 5, 0, ...latin('Graf1')]),
    ...sstFinal,
    ...continuacion,
    ...eof,
  ];
  const tamano = globalesSin(0).length;
  return [...globalesSin(tamano), ...hoja];
}

// ---------------------------------------------------------------------------
// Constructor de archivos compuestos (OLE2)
// ---------------------------------------------------------------------------

// Escribe un archivo compuesto con un flujo «Workbook». Si "mini", el flujo (pequeño) va en el mini stream.
function crearCfb(flujo: number[], opciones: { mini?: boolean; relleno?: number } = {}): Uint8Array {
  const S = 512;
  // Relleno opcional para que el flujo ocupe al menos esos bytes (los registros de relleno no se leen).
  const datos = [...flujo];
  while (datos.length < (opciones.relleno ?? 0)) datos.push(0);
  const sectores = Math.ceil(datos.length / S);
  // Entradas del directorio: raíz y «Workbook».
  const entrada = (nombre: string, tipo: number, hijo: number, inicio: number, tamano: number) => {
    const e = new Uint8Array(128);
    const dv = new DataView(e.buffer);
    [...nombre].forEach((c, i) => dv.setUint16(i * 2, c.charCodeAt(0), true));
    dv.setUint16(0x40, (nombre.length + 1) * 2, true);
    e[0x42] = tipo;
    dv.setUint32(0x44, 0xffffffff, true);
    dv.setUint32(0x48, 0xffffffff, true);
    dv.setUint32(0x4c, hijo, true);
    dv.setUint32(0x74, inicio, true);
    dv.setUint32(0x78, tamano, true);
    return e;
  };
  // Disposición: [FAT, Directorio, (MiniFAT, MiniStream)?, datos...] con tantas FAT como hagan falta.
  const minis = opciones.mini ? Math.ceil(datos.length / 64) : 0;
  const sectoresMini = opciones.mini ? Math.ceil((minis * 64) / S) : 0;
  // Número de sectores FAT necesarios (cada uno describe 128 sectores): directorio, minifat, datos y las propias FAT.
  const fijos = 1 + (opciones.mini ? 1 : 0) + (opciones.mini ? sectoresMini : sectores);
  let nFat = 1;
  while (nFat * 128 < fijos + nFat) nFat++;
  // DIFAT extra si hacen falta más de 109 sectores FAT.
  const nDifat = nFat > 109 ? Math.ceil((nFat - 109) / 127) : 0;
  const total = nFat + nDifat + fijos;
  const archivo = new Uint8Array(S + total * S);
  const dv = new DataView(archivo.buffer);
  archivo.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1], 0);
  dv.setUint16(0x18, 0x3e, true);
  dv.setUint16(0x1a, 3, true);
  dv.setUint16(0x1c, 0xfffe, true);
  dv.setUint16(0x1e, 9, true);
  dv.setUint16(0x20, 6, true);
  dv.setUint32(0x2c, nFat, true);
  dv.setUint32(0x38, 4096, true);
  // Sectores: FAT en 0..nFat-1, DIFAT después, luego directorio, minifat y datos.
  const iDifat = nFat;
  const iDir = nFat + nDifat;
  const iMiniFat = iDir + 1;
  const iDatos = opciones.mini ? iMiniFat + 1 : iDir + 1;
  dv.setUint32(0x30, iDir, true);
  dv.setUint32(0x3c, opciones.mini ? iMiniFat : 0xfffffffe, true);
  dv.setUint32(0x40, opciones.mini ? 1 : 0, true);
  dv.setUint32(0x44, nDifat ? iDifat : 0xfffffffe, true);
  dv.setUint32(0x48, nDifat, true);
  for (let i = 0; i < 109; i++) dv.setUint32(0x4c + i * 4, i < nFat ? i : 0xffffffff, true);
  // DIFAT: 127 entradas de FAT y el siguiente.
  for (let d = 0; d < nDifat; d++) {
    const base = S + (iDifat + d) * S;
    for (let j = 0; j < 127; j++) {
      const n = 109 + d * 127 + j;
      dv.setUint32(base + j * 4, n < nFat ? n : 0xffffffff, true);
    }
    dv.setUint32(base + 127 * 4, d + 1 < nDifat ? iDifat + d + 1 : 0xfffffffe, true);
  }
  // FAT: todo libre salvo lo que usamos.
  const fat = new Uint32Array(nFat * 128).fill(0xffffffff);
  for (let i = 0; i < nFat; i++) fat[i] = 0xfffffffd;
  for (let d = 0; d < nDifat; d++) fat[iDifat + d] = 0xfffffffc;
  fat[iDir] = 0xfffffffe;
  const cadena = (inicio: number, n: number) => {
    for (let i = 0; i < n; i++) fat[inicio + i] = i === n - 1 ? 0xfffffffe : inicio + i + 1;
  };
  let dir0: Uint8Array;
  if (opciones.mini) {
    fat[iMiniFat] = 0xfffffffe;
    cadena(iDatos, sectoresMini);
    // Mini FAT: cadena 0..minis-1.
    const mf = new DataView(archivo.buffer, S + iMiniFat * S, S);
    for (let i = 0; i < minis; i++) mf.setUint32(i * 4, i === minis - 1 ? 0xfffffffe : i + 1, true);
    // Mini stream = los datos.
    archivo.set(datos, S + iDatos * S);
    dir0 = entrada('Root Entry', 5, 1, iDatos, minis * 64);
  } else {
    cadena(iDatos, sectores);
    archivo.set(datos, S + iDatos * S);
    dir0 = entrada('Root Entry', 5, 1, 0xfffffffe, 0);
  }
  const dir1 = entrada('Workbook', 2, 0xffffffff, opciones.mini ? 0 : iDatos, datos.length);
  archivo.set(dir0, S + iDir * S);
  archivo.set(dir1, S + iDir * S + 128);
  // Escribimos la FAT en sus sectores.
  for (let i = 0; i < fat.length; i++) dv.setUint32(S + Math.floor(i / 128) * S + (i % 128) * 4, fat[i], true);
  return archivo;
}

// Lo esperado de la hoja de prueba.
const ESPERADO = [
  ['Hola', 'Ñandú ✓', 'ABCDEFGHIJ', 'Rica'],
  [],
  ['2025-12-09', '310.08', '7'],
  ['2023-03-15', '123.45', '', '-5', '77'],
  ['Etiqueta', 'VERDADERO', '', 'Calculado'],
];

describe('leerXls', () => {
  it('lee un .xls con flujo grande (FAT): textos con CONTINUE, rico, números, fechas, RK, MULRK, booleanos y fórmulas', () => {
    const hojas = leerXls(crearCfb(crearLibro(), { relleno: 5000 }));
    // La hoja de gráfico queda vacía para no descuadrar.
    expect(hojas).toHaveLength(2);
    expect(hojas[1]).toEqual([]);
    expect(hojas[0]).toEqual(ESPERADO);
  });
  it('lee un .xls pequeño guardado en el mini stream', () => {
    const libro = crearLibro();
    expect(libro.length).toBeLessThan(4096);
    expect(leerXls(crearCfb(libro, { mini: true }))[0]).toEqual(ESPERADO);
  });
  it('sigue los sectores DIFAT cuando hay más de 109 sectores FAT', () => {
    // Un flujo de ~7 MB necesita 110+ sectores FAT.
    const libro = crearLibro();
    const archivo = crearCfb(libro, { relleno: 7_300_000 });
    expect(new DataView(archivo.buffer).getUint32(0x48, true)).toBeGreaterThan(0);
    expect(leerFlujoLibro(archivo).length).toBe(7_300_000);
    expect(leerXls(archivo)[0]).toEqual(ESPERADO);
  });
  it('da errores claros', () => {
    expect(() => leerXls(new Uint8Array(100))).toThrow(/dañado/);
    const raro = crearCfb([1, 2, 3, 4, 5, 6, 7, 8], { mini: true });
    expect(() => leerXls(raro)).toThrow();
  });
});

describe('fechas y formatos', () => {
  it('convierte series de Excel (1900 y 1904)', () => {
    expect(serieAFecha(46000, false)).toBe('2025-12-09');
    expect(serieAFecha(46000.75, false)).toBe('2025-12-09');
    expect(serieAFecha(1, false)).toBe('1900-01-01');
    expect(serieAFecha(46000 - 1462, true)).toBe('2025-12-09');
    expect(serieAFecha(0, false)).toBe('');
  });
  it('reconoce formatos de fecha escritos', () => {
    expect(esFormatoFecha('dd/mm/yyyy')).toBe(true);
    expect(esFormatoFecha('[$-C0A]d\\ "de"\\ mmmm\\ "de"\\ yyyy;@')).toBe(true);
    expect(esFormatoFecha('mmm-yy')).toBe(true);
    expect(esFormatoFecha('h:mm:ss')).toBe(false);
    expect(esFormatoFecha('0.00')).toBe(false);
    expect(esFormatoFecha('#,##0.00 "d"')).toBe(false);
    expect(esFormatoFecha('Estándar')).toBe(false);
  });
});
