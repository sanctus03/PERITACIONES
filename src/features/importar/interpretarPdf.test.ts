// Pruebas de la reconstrucción de la tabla a partir de las posiciones del texto de un PDF (datos inventados).
import { asignarColumna, buscarCabecera, interpretarPaginasPdf, separarSecciones, type LineaPdf, type PaginaPdf } from './interpretarPdf';

// Referencia fija.
const REF = new Date(2026, 11, 9);

// Atajo: una línea con trozos [texto, x, ancho].
function linea(y: number, ...trozos: [string, number, number][]): LineaPdf {
  return { y, trozos: trozos.map(([texto, x, ancho]) => ({ texto, x, ancho })) };
}

// Cabecera de las primeras columnas (el trozo "MATRICULA TAXI DÍA LIBRE" viene junto, como en LibreOffice).
const CABECERA_1 = [linea(757, ['FECHA', 362, 33]), linea(751, ['MODELO', 55, 43], ['MATRICULA TAXI DÍA LIBRE', 190, 144]), linea(745, ['ENTRADA', 354, 49])];

describe('buscarCabecera', () => {
  it('separa las palabras de un trozo y calcula el centro de cada columna', () => {
    const cab = buscarCabecera(CABECERA_1);
    expect(cab?.columnas.map((c) => c.clave)).toEqual(['modelo', 'matricula', 'taxi', 'entrada']);
    expect(cab?.yAbajo).toBe(745);
    // MATRICULA ocupa las 9 primeras de 24 letras del trozo.
    expect(cab?.columnas[1].centro).toBeCloseTo(190 + (144 * 4.5) / 24, 1);
  });
  it('no encuentra cabecera en una página de datos', () => {
    expect(buscarCabecera([linea(700, ['ALEJANDRO RICO', 55, 85])])).toBeNull();
  });
});

describe('asignarColumna', () => {
  const cab = buscarCabecera(CABECERA_1)!;
  it('lo que empieza antes que la matrícula es el modelo; el resto, la columna con el centro más cercano', () => {
    expect(asignarColumna({ texto: 'KOMET REP. CHAPA Y PINTURA', x: 55, ancho: 156 }, cab.columnas)).toBe('modelo');
    expect(asignarColumna({ texto: '6449LCB', x: 201, ancho: 39 }, cab.columnas)).toBe('matricula');
    expect(asignarColumna({ texto: 'JUEVES', x: 279, ancho: 33 }, cab.columnas)).toBe('taxi');
    expect(asignarColumna({ texto: '04-12', x: 366, ancho: 26 }, cab.columnas)).toBe('entrada');
  });
  it('con una sola columna, todo va a ella', () => {
    const una = buscarCabecera([linea(750, ['OBSERVACIONES', 225, 83])])!;
    expect(asignarColumna({ texto: 'nota larga', x: 55, ancho: 400 }, una.columnas)).toBe('observaciones');
  });
});

// Documento de prueba: 2 páginas de las primeras columnas, 2 de teléfono y observaciones, y otra hoja distinta al final.
const PAGINAS: PaginaPdf[] = [
  [linea(760, ['TÍTULO', 55, 40]), ...CABECERA_1, linea(716, ['BRASINCA', 55, 50]), linea(702, ['PEUGEOT 508', 55, 60], ['7318HRM', 200, 40], ['18-11', 366, 26]), linea(688, ['MERCEDES B', 55, 55], ['1425LWD', 200, 40], ['JUEVES', 279, 33], ['04-12', 366, 26])],
  [...CABECERA_1, linea(716, ['AUTOLEX', 55, 45]), linea(702, ['OPEL ASTRA', 55, 54], ['4138JDM', 200, 40], ['30-11', 366, 26])],
  // Columnas posteriores: página 1 (teléfono de BRASINCA, un poco más alto) y página 2.
  [linea(751, ['TELÉFONO TALLER', 67, 94]), linea(718, ['+34 618 81 63 62', 75, 77]), linea(702, ['no es teléfono', 75, 77])],
  [linea(751, ['TELÉFONO TALLER', 67, 94]), linea(718, ['+34 619 05 94 36', 75, 77])],
  // Otra hoja (POR FECHA): vuelve MODELO tras páginas de otras columnas.
  [linea(718, ['MODELO', 100, 41], ['MATRÍCULA TALLER', 186, 92]), linea(700, ['SEAT', 57, 20], ['1111AAA', 186, 42], ['OTRO', 245, 30])],
];

describe('separarSecciones e interpretarPaginasPdf', () => {
  it('separa la hoja siguiente', () => {
    expect(separarSecciones(PAGINAS).map((s) => s.length)).toEqual([4, 1]);
  });
  it('reconstruye filas, une las columnas de las páginas posteriores por altura y crea talleres con teléfono', () => {
    const r = interpretarPaginasPdf(PAGINAS, REF);
    expect(r.talleres.map((t) => [t.nombre, t.telefono])).toEqual([
      ['BRASINCA', '+34 618 81 63 62'],
      ['AUTOLEX', '+34 619 05 94 36'],
    ]);
    expect(r.coches.map((c) => [c.modelo, c.matricula, c.taxiDiaLibre, c.fechaEntrada])).toEqual([
      ['PEUGEOT 508', '7318HRM', '', '2026-11-18'],
      ['MERCEDES B', '1425LWD', 'JUEVES', '2026-12-04'],
      ['OPEL ASTRA', '4138JDM', '', '2026-11-30'],
    ]);
  });
});
