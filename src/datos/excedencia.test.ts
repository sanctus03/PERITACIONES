// Pruebas de la excedencia de taller: sus coches no cuentan el tiempo ni dan aviso.
import { useAlmacen, migrarAlmacen } from './almacen';
import { avisoCoche, calcularTotales, filtrarPorAviso, idsExcedencia } from './calculos';
import { crearCopia, crearCsv, leerCopia } from './copia';
import type { Coche, Datos, Taller } from './tipos';

// Fecha de referencia fija.
const REF = new Date(2026, 11, 15);
// Un taller normal y otro en excedencia (datos inventados).
const normal: Taller = {
  id: 't1',
  nombre: 'TALLER UNO',
  telefono: '600000001',
};
const exento: Taller = {
  id: 't2',
  nombre: 'TALLER DOS',
  telefono: '600000002',
  excedencia: true,
};
// Coche de ejemplo.
const coche = (id: string, tallerId: string, fechaEntrada: string): Coche => ({
  id,
  tallerId,
  siniestros: [],
  modelo: 'SEAT LEON',
  matricula: `000${id}ABC`,
  taxiDiaLibre: '',
  fechaEntrada,
  fechaCita: '',
  estado: '',
  observaciones: '',
  creado: '',
});
// Por taller: un coche con aviso de mes, otro de semana y otro sin fecha.
const coches = ['t1', 't2'].flatMap((t, i) => [coche(`${i}1`, t, '2026-10-01'), coche(`${i}2`, t, '2026-12-05'), coche(`${i}3`, t, '')]);

beforeEach(() => useAlmacen.setState({ talleres: [], coches: [] }));

describe('avisoCoche con excedencia', () => {
  it('sin excedencia avisa y con excedencia no', () => {
    expect(avisoCoche(coches[0], REF)).toBe('mes');
    expect(avisoCoche(coches[1], REF)).toBe('semana');
    expect(avisoCoche(coches[2], REF)).toBe('sin-fecha');
    for (const c of coches.slice(0, 3)) expect(avisoCoche(c, REF, true)).toBeNull();
  });
});

describe('totales y filtro', () => {
  const ids = idsExcedencia([normal, exento]);
  it('idsExcedencia solo recoge los talleres marcados', () => {
    expect([...ids]).toEqual(['t2']);
  });
  it('los coches en excedencia no suman avisos pero sí el total', () => {
    const t = calcularTotales(coches, REF, ids);
    expect(t).toMatchObject({
      coches: 6,
      semana: 1,
      mes: 1,
      sinFecha: 1,
      talleres: 2,
    });
  });
  it('el filtro por aviso los deja fuera', () => {
    expect(filtrarPorAviso(coches, 'mes', REF, ids).map((c) => c.id)).toEqual(['01']);
    expect(filtrarPorAviso(coches, 'semana', REF, ids).map((c) => c.id)).toEqual(['02']);
    expect(filtrarPorAviso(coches, 'mes', REF).map((c) => c.id)).toEqual(['01', '11']);
  });
});

describe('guardado, migración y copia', () => {
  it('guardarTaller conserva la excedencia y no escribe false', () => {
    const s = useAlmacen.getState();
    const a = s.guardarTaller({ nombre: 'a', telefono: '', excedencia: true });
    const b = s.guardarTaller({ nombre: 'b', telefono: '', excedencia: false });
    const [ta, tb] = [a, b].map((id) => useAlmacen.getState().talleres.find((t) => t.id === id)!);
    expect(ta.excedencia).toBe(true);
    expect('excedencia' in tb).toBe(false);
  });
  it('la migración 4 → 5 deja los talleres tal cual, sin excedencia', () => {
    const r = migrarAlmacen({ talleres: [normal], coches: [] }, 4);
    expect(r.talleres).toEqual([normal]);
    expect(r.talleres[0].excedencia).toBeUndefined();
    expect(migrarAlmacen({ talleres: [exento], coches: [] }, 5).talleres[0].excedencia).toBe(true);
  });
  it('la copia guarda y recupera la excedencia, y tolera que falte', () => {
    const datos: Datos = {
      talleres: [normal, exento],
      coches: [coche('1', 't2', '')],
    };
    const leidos = leerCopia(crearCopia(datos));
    expect(leidos.talleres[1].excedencia).toBe(true);
    expect(leidos.talleres[0].excedencia).toBeUndefined();
    const vieja = JSON.stringify({
      app: 'coches-para-cerrar',
      formato: 1,
      talleres: [normal],
      coches: [],
    });
    expect(leerCopia(vieja).talleres[0].excedencia).toBeUndefined();
  });
  it('el CSV trae la columna EXCEDENCIA TALLER', () => {
    const filas = crearCsv({
      talleres: [normal, exento],
      coches: [coche('1', 't1', ''), coche('2', 't2', '')],
    }).split('\r\n');
    expect(filas[0].endsWith(';"EXCEDENCIA TALLER"')).toBe(true);
    expect(filas[1].endsWith(';"SÍ"')).toBe(true); // TALLER DOS va antes (A–Z).
    expect(filas[2].endsWith(';""')).toBe(true);
  });
});

describe('importar (añadir)', () => {
  it('un taller que ya estaba en excedencia la conserva', () => {
    useAlmacen.setState({ talleres: [exento], coches: [] });
    useAlmacen.getState().importar(
      {
        talleres: [{ id: 'x', nombre: 'Taller dos', telefono: '' }],
        coches: [coche('9', 'x', '')],
      },
      'añadir',
    );
    const { talleres, coches: cs } = useAlmacen.getState();
    expect(talleres).toHaveLength(1);
    expect(talleres[0].excedencia).toBe(true);
    expect(cs[0].tallerId).toBe('t2');
  });
});
