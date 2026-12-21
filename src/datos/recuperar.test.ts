// Pruebas de «Recuperar cerrados de una copia antigua» (datos inventados).
import { migrarAlmacen, useAlmacen } from './almacen';
import { crearCopia, crearCsvCerrados, leerCopia, leerCopiaCompleta } from './copia';
import { fechaIso, hoy, ordenarCerrados } from './calculos';
import { leerArchivoImportado } from '@/features/importar/leerArchivo';
import type { Coche, Datos } from './tipos';

const coche = (id: string, tallerId: string, modelo: string, matricula: string, extra: Partial<Coche> = {}): Coche => ({
  id, tallerId, siniestros: [], modelo, matricula, taxiDiaLibre: '', fechaEntrada: '2026-01-10', fechaCita: '', estado: '', observaciones: '', creado: '2026-01-10T10:00:00.000Z', ...extra,
});

// Copia antigua inventada: 4 coches (uno activo hoy, uno ya cerrado hoy, dos desaparecidos) y dos talleres.
const antigua: Datos = {
  talleres: [
    { id: 'o1', nombre: 'TALLERES LUNA', telefono: '' },
    { id: 'o2', nombre: 'ESTRELLA', telefono: '' },
  ],
  coches: [
    coche('a1', 'o1', 'SEAT LEON', '1111AAA'),
    coche('a2', 'o1', 'FORD KA', '2222BBB', { siniestros: ['555'], observaciones: 'nota', documentos: [{ id: 'd1', tipo: 'rehuse', nombre: 'r.pdf', mime: 'application/pdf', tamano: 10, fecha: '2026-01-11T00:00:00.000Z' }] }),
    coche('a3', 'o2', 'OPEL CORSA', '3333CCC'),
    coche('a4', 'o2', 'KIA RIO', '4444DDD'),
  ],
};

beforeEach(() => {
  useAlmacen.setState({
    talleres: [{ id: 't1', nombre: 'LUNA', telefono: '' }],
    coches: [coche('c1', 't1', 'SEAT LEON', '1111AAA')],
    cerrados: [coche('c9', 't1', 'KIA RIO', '4444DDD', { fechaCierre: '2026-05-01' })],
  });
});

describe('recuperarCerradosDe', () => {
  it('solo añade las matrículas que faltan y no toca nada más', () => {
    const antes = useAlmacen.getState();
    const r = antes.recuperarCerradosDe(antigua, '2026-03-01');
    const s = useAlmacen.getState();
    expect(r.anadidos).toBe(2);
    expect(s.cerrados.map((c) => c.matricula).sort()).toEqual(['2222BBB', '3333CCC', '4444DDD']);
    expect(s.coches).toEqual(antes.coches);
    expect(s.talleres).toEqual(antes.talleres);
  });
  it('mapea el taller por nombre y, si no existe, guarda nombreTaller sin crear talleres', () => {
    useAlmacen.getState().recuperarCerradosDe(antigua, '2026-03-01');
    const s = useAlmacen.getState();
    const ka = s.cerrados.find((c) => c.matricula === '2222BBB')!;
    const corsa = s.cerrados.find((c) => c.matricula === '3333CCC')!;
    expect(ka.tallerId).toBe('t1');
    expect(ka.nombreTaller).toBeUndefined();
    expect(corsa.tallerId).toBe('');
    expect(corsa.nombreTaller).toBe('ESTRELLA');
    expect(s.talleres).toHaveLength(1);
    // Conserva siniestros, observaciones y documentos; fecha de cierre = día de la copia.
    expect(ka.siniestros).toEqual(['555']);
    expect(ka.observaciones).toBe('nota');
    expect(ka.documentos).toHaveLength(1);
    expect(ka.fechaCierre).toBe('2026-03-01');
    expect(ka).not.toHaveProperty('cierreAproximado');
    expect(ka.id).not.toBe('a2');
  });
  it('sin matrícula usa modelo y siniestros, y se puede repetir sin duplicar', () => {
    const sinPlaca: Datos = { talleres: antigua.talleres, coches: [coche('x1', 'o1', 'DACIA SANDERO', '', { siniestros: ['9'] }), coche('x2', 'o1', '', '')] };
    expect(useAlmacen.getState().recuperarCerradosDe(sinPlaca).anadidos).toBe(1);
    expect(useAlmacen.getState().recuperarCerradosDe(sinPlaca).anadidos).toBe(0);
    // Sin fecha de copia: se cierra hoy.
    expect(useAlmacen.getState().cerrados.find((c) => c.modelo === 'DACIA SANDERO')?.fechaCierre).toBe(fechaIso(hoy()));
  });
  it('se deshace con quitarCerrados', () => {
    const r = useAlmacen.getState().recuperarCerradosDe(antigua);
    useAlmacen.getState().quitarCerrados(r.ids);
    expect(useAlmacen.getState().cerrados.map((c) => c.id)).toEqual(['c9']);
  });
  it('acepta una hoja (CSV) como origen', async () => {
    const csv = 'MODELO;MATRÍCULA;TALLER;FECHA ENTRADA\r\nFIAT PANDA;5555EEE;ESTRELLA;2026-01-05\r\nSEAT LEON;1111AAA;LUNA;2026-01-05\r\n';
    const hoja = await leerArchivoImportado('vieja.csv', new TextEncoder().encode(csv), new Date(2026, 5, 1));
    const r = useAlmacen.getState().recuperarCerradosDe({ talleres: hoja.talleres, coches: hoja.coches }, '2026-06-01');
    expect(r.anadidos).toBe(1);
    const nuevo = useAlmacen.getState().cerrados.find((c) => c.matricula === '5555EEE')!;
    expect(nuevo.nombreTaller).toBe('ESTRELLA');
  });
  it('lee una copia JSON con su fecha', () => {
    const lectura = leerCopiaCompleta(crearCopia(antigua, new Date('2026-03-01T12:00:00Z')));
    expect(lectura.fecha).toBe('2026-03-01');
    expect(useAlmacen.getState().recuperarCerradosDe(lectura.datos, lectura.fecha).anadidos).toBe(2);
  });
});

describe('cerrados recuperados en la copia, el orden y el CSV', () => {
  it('la copia conserva nombreTaller, fecha de cierre y tallerId vacío', () => {
    useAlmacen.getState().recuperarCerradosDe(antigua, '2026-03-01');
    const { talleres, coches, cerrados } = useAlmacen.getState();
    const leido = leerCopia(crearCopia({ talleres, coches, cerrados }));
    expect(leido.cerrados).toEqual(cerrados);
  });
  it('los recuperados se ordenan por fecha y el CSV muestra nombre y fecha de cierre', () => {
    useAlmacen.getState().recuperarCerradosDe(antigua, '2026-03-01');
    const { talleres, cerrados } = useAlmacen.getState();
    const orden = ordenarCerrados(cerrados, talleres, '');
    expect(orden[0].id).toBe('c9');
    expect(orden.every((c) => !!c.fechaCierre)).toBe(true);
    const csv = crearCsvCerrados({ talleres, coches: [], cerrados });
    expect(csv).toContain('ESTRELLA');
    expect(csv).toContain('01-03-2026');
    expect(csv).not.toContain('después del');
    expect(ordenarCerrados(cerrados, talleres, 'estrella')).toHaveLength(1);
  });
  it('reabrir uno sin taller usa o crea el taller por su nombre', () => {
    useAlmacen.getState().recuperarCerradosDe(antigua, '2026-03-01');
    const corsa = useAlmacen.getState().cerrados.find((c) => c.matricula === '3333CCC')!;
    useAlmacen.getState().reabrirCoche(corsa.id);
    const s = useAlmacen.getState();
    const abierto = s.coches.find((c) => c.id === corsa.id)!;
    expect(s.talleres.find((t) => t.id === abierto.tallerId)?.nombre).toBe('ESTRELLA');
    expect(abierto.nombreTaller).toBeUndefined();
    expect(abierto.fechaCierre).toBeUndefined();
  });
});

describe('fecha de cierre de los cerrados (1.9.2)', () => {
  it('migración 6→7: los cerrados sin fecha usan cierreAproximado o hoy, y se quita ese campo', () => {
    const viejo = { talleres: [], coches: [], cerrados: [
      { ...coche('m1', 't1', 'SEAT LEON', '1000ZZZ'), fechaCierre: '', cierreAproximado: '2026-02-03' },
      { ...coche('m2', 't1', 'FIAT PANDA', '2000YYY'), fechaCierre: '' },
      { ...coche('m3', 't1', 'KIA RIO', '3000XXX'), fechaCierre: '2026-04-05' },
    ] };
    const r = migrarAlmacen(viejo, 6).cerrados!;
    expect(r.map((c) => c.fechaCierre)).toEqual(['2026-02-03', fechaIso(hoy()), '2026-04-05']);
    expect(r.every((c) => !('cierreAproximado' in c))).toBe(true);
  });
  it('cambiarFechaCierre cambia la fecha, devuelve la anterior y rechaza lo no válido', () => {
    useAlmacen.getState().recuperarCerradosDe(antigua, '2026-03-01');
    const id = useAlmacen.getState().cerrados.find((c) => c.matricula === '2222BBB')!.id;
    expect(useAlmacen.getState().cambiarFechaCierre(id, '2026-03-15')).toBe('2026-03-01');
    expect(useAlmacen.getState().cerrados.find((c) => c.id === id)?.fechaCierre).toBe('2026-03-15');
    expect(useAlmacen.getState().cambiarFechaCierre(id, 'mañana')).toBeUndefined();
    expect(useAlmacen.getState().cambiarFechaCierre('nada', '2026-03-15')).toBeUndefined();
    // Sigue ordenando del más reciente al más antiguo.
    const { talleres, cerrados } = useAlmacen.getState();
    expect(ordenarCerrados(cerrados, talleres, '')[0].id).toBe('c9');
  });
  it('leerCopia pone la fecha de la copia (o hoy) a los cerrados sin ella y convierte cierreAproximado', () => {
    const copia = JSON.parse(crearCopia({ talleres: antigua.talleres, coches: [], cerrados: [coche('z1', 'o1', 'OPEL CORSA', '7777RRR', { fechaCierre: '' }), coche('z2', 'o1', 'AUDI A3', '8888SSS')] }, new Date('2026-03-01T12:00:00Z')));
    copia.cerrados[1] = { ...copia.cerrados[1], fechaCierre: '', cierreAproximado: '2026-02-10' };
    const leido = leerCopia(JSON.stringify(copia));
    expect(leido.cerrados!.map((c) => c.fechaCierre)).toEqual(['2026-03-01', '2026-02-10']);
    delete copia.fecha;
    expect(leerCopia(JSON.stringify(copia)).cerrados![0].fechaCierre).toBe(fechaIso(hoy()));
  });
});
