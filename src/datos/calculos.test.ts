// Pruebas de los cálculos (fechas, avisos, orden y búsqueda). Siempre con fecha de referencia explícita.
import {
  agruparPorTaller,
  avisoCoche,
  diasDesdeEntrada,
  leerFechaEscrita,
  limpiarMatricula,
  normalizar,
  ordenarPorFecha,
} from './calculos';
import type { Coche, Taller } from './tipos';

// Referencia fija: 9 de diciembre de 2026.
const REF = new Date(2026, 11, 9);

// Crea un coche de prueba.
function coche(id: string, tallerId: string, extra: Partial<Coche> = {}): Coche {
  return { id, tallerId, modelo: 'SEAT IBIZA', matricula: '1111AAA', taxiDiaLibre: '', fechaEntrada: '', fechaCita: '', estado: '', observaciones: '', creado: '', ...extra };
}

const talleres: Taller[] = [
  { id: 'b', nombre: 'ÁLAMO', telefono: '600 111 222' },
  { id: 'a', nombre: 'BRASINCA', telefono: '' },
  { id: 'c', nombre: 'ZETA', telefono: '' },
];

describe('texto', () => {
  it('normalizar quita acentos y pasa a mayúsculas', () => {
    expect(normalizar('  álamo ñu ')).toBe('ALAMO NU');
    expect(normalizar(null)).toBe('');
  });
  it('limpiarMatricula quita espacios y guiones', () => {
    expect(limpiarMatricula('7318 hrm')).toBe('7318HRM');
    expect(limpiarMatricula('1234-bcd')).toBe('1234BCD');
  });
});

describe('leerFechaEscrita', () => {
  it('entiende el año según la referencia', () => {
    expect(leerFechaEscrita('04-12', REF)).toBe('2026-12-04');
    expect(leerFechaEscrita('15-01', REF)).toBe('2026-01-15');
    expect(leerFechaEscrita('20-02', new Date(2026, 0, 10))).toBe('2026-02-20');
  });
  it('rechaza lo imposible y acepta vacío', () => {
    expect(leerFechaEscrita('31-02', REF)).toBeNull();
    expect(leerFechaEscrita('', REF)).toBe('');
    expect(leerFechaEscrita('abc', REF)).toBeNull();
  });
});

describe('avisos', () => {
  it('cuenta los días desde la entrada', () => {
    expect(diasDesdeEntrada({ fechaEntrada: '2026-12-04' }, REF)).toBe(5);
    expect(diasDesdeEntrada({ fechaEntrada: '' }, REF)).toBeNull();
  });
  it('respeta los límites de semana y mes', () => {
    expect(avisoCoche({ fechaEntrada: '2026-12-03' }, REF)).toBeNull(); // 6 días.
    expect(avisoCoche({ fechaEntrada: '2026-12-02' }, REF)).toBe('semana'); // 7 días.
    expect(avisoCoche({ fechaEntrada: '2026-11-09' }, REF)).toBe('mes'); // Un mes exacto.
    expect(avisoCoche({ fechaEntrada: '2026-11-10' }, REF)).toBe('semana');
    expect(avisoCoche({ fechaEntrada: '' }, REF)).toBe('sin-fecha');
  });
});

describe('agruparPorTaller', () => {
  const lista = [
    coche('1', 'a', { fechaEntrada: '2026-12-05', modelo: 'B' }),
    coche('2', 'a', { fechaEntrada: '', modelo: 'A' }),
    coche('3', 'a', { fechaEntrada: '2026-12-01', modelo: 'C' }),
    coche('4', 'b', { matricula: '7318HRM' }),
  ];
  it('ordena talleres A-Z sin acentos y coches por entrada, sin fecha al final', () => {
    const grupos = agruparPorTaller(talleres, lista, '', false);
    expect(grupos.map((g) => g.taller.nombre)).toEqual(['ÁLAMO', 'BRASINCA']);
    expect(grupos[1].coches.map((c) => c.id)).toEqual(['3', '1', '2']);
  });
  it('muestra los talleres vacíos si se pide', () => {
    expect(agruparPorTaller(talleres, lista, '', true).map((g) => g.taller.id)).toEqual(['b', 'a', 'c']);
  });
  it('busca por matrícula y por nombre de taller', () => {
    expect(agruparPorTaller(talleres, lista, '7318 hrm', false).map((g) => g.taller.id)).toEqual(['b']);
    const porNombre = agruparPorTaller(talleres, lista, 'zeta', true);
    expect(porNombre.map((g) => g.taller.id)).toEqual(['c']);
  });
});

describe('ordenarPorFecha', () => {
  it('pone los más antiguos primero y los sin fecha al final', () => {
    const lista = [coche('1', 'a', { fechaEntrada: '2026-12-05' }), coche('2', 'a'), coche('3', 'a', { fechaEntrada: '2026-11-01' })];
    expect(ordenarPorFecha(lista, talleres, '').map((c) => c.id)).toEqual(['3', '1', '2']);
  });
});
