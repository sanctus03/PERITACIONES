// Pruebas del peritaje: piezas de la carátula, horas, copia y almacén (datos inventados).
import { useAlmacen } from './almacen';
import { crearCopia, leerCopia } from './copia';
import { anadirPiezas, leerHoras, piezasDeCaratula, resumenPeritaje, textoHoras, totalHoras } from './peritaje';
import type { Datos, PiezaPeritaje } from './tipos';
import { piezasDeLineas } from '@/features/importar/franquiciaPdf';
import { interpretarCaratulas } from '@/features/importar/interpretarCaratula';

// Carátula inventada con la forma de la real.
const caratula = (danos: string[], expediente = '111', matricula = '1111-AAA') => [
  `EXPEDIENTE: ${expediente}`,
  `Vehículo a Peritar: ${matricula}`,
  'Taller: TALLER INVENTADO',
  '                                         Daños Vehículo Asegurado',
  `Daños declarados:          ${danos[0] ?? ''}`,
  ...danos.slice(1).map((d) => `                           ${d}`),
  'Vehículo: CITROEN C5 X 1.2 (10/2021)',
];

describe('piezasDeCaratula', () => {
  it('una pieza por línea, con su zona', () => {
    expect(piezasDeCaratula(caratula(['PARABRISAS (Lunas)', 'PORTÓN (Trasera)']))).toEqual([
      { pieza: 'PARABRISAS', zona: 'Lunas' },
      { pieza: 'PORTÓN', zona: 'Trasera' },
    ]);
  });
  it('dos en columnas, sin DESCONOCIDOS ni repetidas', () => {
    const lineas = caratula(['PARABRISAS (Lunas)   ALETA DELANTERA IZQUIERDA (Lateral Izquierdo)', 'DESCONOCIDOS   PARABRISAS (Lunas)', 'DESCONOCIDOS (DESCONOCIDOS)']);
    expect(piezasDeCaratula(lineas)).toEqual([
      { pieza: 'PARABRISAS', zona: 'Lunas' },
      { pieza: 'ALETA DELANTERA IZQUIERDA', zona: 'Lateral Izquierdo' },
    ]);
  });
  it('sin el apartado no hay piezas, ni se leen las del vehículo contrario', () => {
    expect(piezasDeCaratula(['EXPEDIENTE: 1', 'Vehículo: SEAT (2020)'])).toEqual([]);
    expect(piezasDeCaratula(['Vehículo Contrario', 'Daños declarados: CAPO (Delantera)'])).toEqual([]);
  });
  it('viajan en la importación, juntando las carátulas del mismo coche', () => {
    const lineas = [...caratula(['CAPO (Delantera)']), ...caratula(['CAPO (Delantera)', 'FARO (Delantera)'], '222')];
    const [coche] = interpretarCaratulas(lineas, new Date(2026, 11, 1)).coches;
    expect(coche.peritaje?.map((p) => p.pieza)).toEqual(['CAPO', 'FARO']);
    expect(piezasDeLineas(lineas, { matricula: '1111AAA', siniestros: ['222'] }).map((p) => p.pieza)).toEqual(['CAPO', 'FARO']);
    expect(piezasDeLineas(lineas, { matricula: '9999ZZZ', siniestros: [] })).toEqual([]);
  });
});

describe('horas y resumen', () => {
  it('lee decimales con coma', () => {
    expect(leerHoras('1,5')).toBe(1.5);
    expect(leerHoras(' ')).toBeUndefined();
    expect(leerHoras('dos')).toBeNull();
    expect(textoHoras(2.5)).toBe('2,5');
  });
  it('suma las horas y las cuenta en la cabecera', () => {
    const piezas = [{ horas: 0.1 }, { horas: 0.2 }, {}];
    expect(totalHoras(piezas)).toBe(0.3);
    expect(resumenPeritaje(piezas)).toBe('Peritaje · 3 piezas · 0,3 h');
    expect(resumenPeritaje([])).toBe('Peritaje');
  });
  it('anadirPiezas no repite ni cambia las que hay', () => {
    const actuales: PiezaPeritaje[] = [{ id: 'p1', pieza: 'CAPÓ', horas: 2 }];
    expect(anadirPiezas(actuales, [{ pieza: 'CAPO', zona: 'Delantera' }])).toBe(actuales);
    expect(anadirPiezas(actuales, [{ pieza: 'FARO' }])).toHaveLength(2);
  });
});

describe('copia y almacén', () => {
  const pieza: PiezaPeritaje = { id: 'p1', pieza: 'CAPÓ', zona: 'Delantera', horas: 1.5, pintura: 'media' };
  const base = { siniestros: [] as string[], modelo: 'SEAT IBIZA', matricula: '1111AAA', taxiDiaLibre: '', fechaEntrada: '', fechaCita: '', estado: '', observaciones: '' };
  const coche = () => useAlmacen.getState().coches[0];
  let taller = '';
  beforeEach(() => {
    useAlmacen.setState({ talleres: [], coches: [], cerrados: [] });
    taller = useAlmacen.getState().guardarTaller({ nombre: 'A', telefono: '' });
  });

  it('viaja en la copia, descartando lo mal formado', () => {
    const datos = {
      talleres: [{ id: 't', nombre: 'A', telefono: '' }],
      coches: [{ ...base, id: 'c', tallerId: 't', creado: '', peritaje: [pieza, { id: 'p2' }, null, { id: 'p3', pieza: 'FARO', horas: -1, pintura: 'mucha' }] }],
    } as unknown as Datos;
    expect(leerCopia(crearCopia(datos)).coches[0].peritaje).toEqual([pieza, { id: 'p3', pieza: 'FARO' }]);
  });
  it('guardarCoche conserva el peritaje si no se dice nada y lo quita con la lista vacía', () => {
    const id = useAlmacen.getState().guardarCoche({ ...base, tallerId: taller, peritaje: [pieza] });
    useAlmacen.getState().guardarCoche({ ...base, tallerId: taller }, id);
    expect(coche().peritaje).toEqual([pieza]);
    useAlmacen.getState().guardarCoche({ ...base, tallerId: taller, peritaje: [] }, id);
    expect(coche()).not.toHaveProperty('peritaje');
  });
  it('anadirPiezasPeritaje no duplica', () => {
    const id = useAlmacen.getState().guardarCoche({ ...base, tallerId: taller, peritaje: [pieza] });
    expect(useAlmacen.getState().anadirPiezasPeritaje(id, [{ pieza: 'CAPÓ' }, { pieza: 'FARO' }, { pieza: 'FARO' }])).toBe(1);
    expect(coche().peritaje?.[0]).toEqual(pieza);
    expect(coche().peritaje).toHaveLength(2);
  });
  it('importar da las piezas solo a quien no tiene peritaje', () => {
    const leido = interpretarCaratulas(caratula(['FARO (Delantera)']), new Date(2026, 11, 1));
    useAlmacen.getState().guardarCoche({ ...base, tallerId: taller });
    useAlmacen.getState().importar({ talleres: leido.talleres, coches: leido.coches }, 'añadir');
    expect(coche().peritaje?.map((p) => p.pieza)).toEqual(['FARO']);
    useAlmacen.getState().guardarCoche({ ...base, tallerId: taller, peritaje: [pieza] }, coche().id);
    useAlmacen.getState().importar({ talleres: leido.talleres, coches: leido.coches }, 'añadir');
    expect(coche().peritaje).toEqual([pieza]);
  });
});
