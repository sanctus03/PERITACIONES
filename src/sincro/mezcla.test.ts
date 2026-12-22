// Pruebas de la mezcla a tres bandas de la sincronización.
import { mezclar, mismosDatos, sinDatos, unirPrimeraVez } from './mezcla';
import type { Coche, Datos, Taller } from '@/datos/tipos';

// Fichas mínimas.
const taller = (id: string, nombre = id): Taller => ({ id, nombre, telefono: '' });
const coche = (id: string, modelo = 'A', tallerId = 't'): Coche => ({ id, tallerId, siniestros: [], modelo, matricula: id, taxiDiaLibre: '', fechaEntrada: '', fechaCita: '', estado: '', observaciones: '', creado: '' });
const datos = (coches: Coche[] = [], cerrados: Coche[] = [], talleres: Taller[] = [taller('t')]): Datos => ({ talleres, coches, cerrados });
const modelos = (d: Datos) => d.coches.map((c) => `${c.id}:${c.modelo}`);

describe('fichas que están en los tres', () => {
  const base = datos([coche('1')]);
  it('si aquí no se ha tocado, gana internet', () => {
    expect(modelos(mezclar(base, base, datos([coche('1', 'B')])))).toEqual(['1:B']);
  });
  it('si internet no ha cambiado, gana lo de aquí', () => {
    expect(modelos(mezclar(base, datos([coche('1', 'B')]), base))).toEqual(['1:B']);
  });
  it('si han cambiado los dos, gana lo de aquí', () => {
    expect(modelos(mezclar(base, datos([coche('1', 'B')]), datos([coche('1', 'C')])))).toEqual(['1:B']);
  });
});

describe('fichas nuevas', () => {
  it('en los dos lados y no en la base: gana lo de aquí', () => {
    expect(modelos(mezclar(datos(), datos([coche('1', 'B')]), datos([coche('1', 'C')])))).toEqual(['1:B']);
  });
  it('solo en un lado: se añade; primero el orden de aquí y luego lo de internet', () => {
    expect(modelos(mezclar(datos(), datos([coche('2'), coche('1')]), datos([coche('3'), coche('1')])))).toEqual(['2:A', '1:A', '3:A']);
  });
  it('sin base es la unión por id (lo de aquí gana si chocan)', () => {
    expect(modelos(mezclar(null, datos([coche('1', 'B')]), datos([coche('1', 'C'), coche('2')])))).toEqual(['1:B', '2:A']);
  });
});

describe('borrados', () => {
  const base = datos([coche('1')]);
  it('borrado en internet y sin tocar aquí: se borra', () => {
    expect(mezclar(base, base, datos()).coches).toEqual([]);
  });
  it('borrado en internet pero cambiado aquí: se conserva', () => {
    expect(modelos(mezclar(base, datos([coche('1', 'B')]), datos()))).toEqual(['1:B']);
  });
  it('borrado aquí y sin tocar en internet: se borra', () => {
    expect(mezclar(base, datos(), base).coches).toEqual([]);
  });
  it('borrado aquí pero cambiado en internet: se conserva', () => {
    expect(modelos(mezclar(base, datos(), datos([coche('1', 'C')])))).toEqual(['1:C']);
  });
  it('borrado en los dos: se borra', () => {
    expect(mezclar(base, datos(), datos()).coches).toEqual([]);
  });
});

describe('reglas entre listas', () => {
  it('cerrado en un equipo y cambiado en otro: se queda en cerrados', () => {
    const base = datos([coche('1')]);
    const r = mezclar(base, datos([coche('1', 'B')]), datos([], [coche('1')]));
    expect(r.coches).toEqual([]);
    expect(r.cerrados?.map((c) => c.id)).toEqual(['1']);
  });
  it('reabrir un coche se respeta', () => {
    const base = datos([], [coche('1')]);
    const r = mezclar(base, datos([coche('1')]), base);
    expect(r.coches).toHaveLength(1);
    expect(r.cerrados).toEqual([]);
  });
  it('los talleres se mezclan igual', () => {
    const base = datos([], [], [taller('t'), taller('v')]);
    const r = mezclar(base, datos([], [], [taller('t', 'NUEVO'), taller('v')]), datos([], [], [taller('t'), taller('w')]));
    expect(r.talleres.map((t) => t.nombre)).toEqual(['NUEVO', 'w']);
  });
  it('un taller borrado en un equipo vuelve si en otro se le ha apuntado un coche', () => {
    const base = datos();
    const r = mezclar(base, datos([], [], []), datos([coche('1')]));
    expect(r.coches).toHaveLength(1);
    expect(r.talleres.map((t) => t.id)).toEqual(['t']);
  });
});

describe('comparar', () => {
  it('no cuenta el orden de las fichas ni el de sus campos', () => {
    const { id, ...resto } = coche('1');
    expect(mismosDatos(datos([coche('1'), coche('2')]), datos([coche('2'), { ...resto, id }]))).toBe(true);
    expect(mismosDatos(datos([coche('1')]), datos([coche('1', 'B')]))).toBe(false);
  });
  it('sabe si no hay nada', () => {
    expect(sinDatos({ talleres: [], coches: [] })).toBe(true);
    expect(sinDatos(datos())).toBe(false);
  });
});

describe('primera unión sin repetidos', () => {
  // Coche con matrícula y otros campos.
  const con = (id: string, matricula: string, resto: Partial<Coche> = {}): Coche => ({ ...coche(id), matricula, ...resto });
  const ids = (lista: Coche[] = []) => lista.map((c) => c.id);

  it('funde talleres con el mismo nombre y reasigna sus coches', () => {
    const local = datos([con('1', 'A1', { tallerId: 'l' })], [con('2', 'B2', { tallerId: 'l' })], [{ id: 'l', nombre: ' Talléres  pérez', telefono: '600' }]);
    const remoto = datos([con('3', 'C3', { tallerId: 'r' })], [], [{ id: 'r', nombre: 'TALLERES PEREZ', telefono: '' }]);
    const r = unirPrimeraVez(local, remoto);
    expect(r.talleres).toEqual([{ id: 'r', nombre: 'TALLERES PEREZ', telefono: '600' }]);
    expect([...r.coches, ...(r.cerrados ?? [])].map((c) => c.tallerId)).toEqual(['r', 'r', 'r']);
  });
  it('teléfono: el que no esté vacío, y si hay dos, el de este equipo', () => {
    const t = (id: string, telefono: string) => datos([], [], [{ id, nombre: 'X', telefono }]);
    expect(unirPrimeraVez(t('l', '1'), t('r', '2')).talleres[0].telefono).toBe('1');
    expect(unirPrimeraVez(t('l', ''), t('r', '2')).talleres[0].telefono).toBe('2');
  });
  it('misma matrícula en la misma colección: queda uno, con lo de aquí y el id de internet', () => {
    const doc = (id: string) => ({ id, tipo: 'otro' as const, nombre: id, mime: '', tamano: 1, fecha: '' });
    const local = datos([con('l', '1234-abc', { modelo: 'LOCAL', siniestros: ['1', '2'], documentos: [doc('a'), doc('b')], observaciones: 'aquí' })]);
    const remoto = datos([con('r', '1234ABC', { modelo: 'REMOTO', estado: 'PENDIENTE', siniestros: ['2', '3'], documentos: [doc('b'), doc('c')], observaciones: 'allí' })]);
    const [c, ...mas] = unirPrimeraVez(local, remoto).coches;
    expect(mas).toEqual([]);
    expect(c).toMatchObject({ id: 'r', modelo: 'LOCAL', estado: 'PENDIENTE', siniestros: ['1', '2', '3'], observaciones: 'aquí / allí' });
    expect(c.documentos?.map((d) => d.id).sort()).toEqual(['a', 'b', 'c']);
  });
  it('observaciones ya contenidas no se repiten', () => {
    const obs = (mias: string, suyas: string) => unirPrimeraVez(datos([con('l', 'A', { observaciones: mias })]), datos([con('r', 'A', { observaciones: suyas })])).coches[0].observaciones;
    expect(obs('llamar mañana', 'llamar')).toBe('llamar mañana');
    expect(obs('llamar', 'llamar mañana')).toBe('llamar mañana');
    expect(obs('', 'x')).toBe('x');
    expect(obs('x', 'x')).toBe('x');
  });
  it('abierto en un lado y cerrado en el otro: gana cerrados', () => {
    const abierto = datos([con('1', 'A', { fechaEntrada: '2026-01-01' })]);
    const cerrado = datos([], [con('2', 'A', { fechaCierre: '2026-02-01' })]);
    for (const r of [unirPrimeraVez(abierto, cerrado), unirPrimeraVez(cerrado, abierto)]) {
      expect(r.coches).toEqual([]);
      expect(r.cerrados).toHaveLength(1);
      expect(r.cerrados?.[0].fechaCierre).toBe('2026-02-01');
    }
  });
  it('un coche que vuelve a entrar después de cerrado no se pierde', () => {
    const r = unirPrimeraVez(datos([con('1', 'A', { fechaEntrada: '2026-03-01' })]), datos([], [con('2', 'A', { fechaCierre: '2026-02-01' })]));
    expect(ids(r.coches)).toEqual(['1']);
    expect(ids(r.cerrados)).toEqual(['2']);
  });
  it('si la matrícula está cerrada en los dos lados y además abierta en uno, el abierto sigue', () => {
    const r = unirPrimeraVez(datos([con('n', 'A')], [con('v', 'A')]), datos([], [con('w', 'A')]));
    expect(ids(r.coches)).toEqual(['n']);
    expect(ids(r.cerrados)).toEqual(['w']);
  });
  it('varios cierres de la misma matrícula se emparejan de uno en uno, por fecha de entrada', () => {
    const local = datos([], [con('a', 'A', { fechaEntrada: '2026-01-01' }), con('b', 'A', { fechaEntrada: '2026-03-01' })]);
    const remoto = datos([], [con('r', 'A', { fechaEntrada: '2026-03-01' })]);
    expect(ids(unirPrimeraVez(local, remoto).cerrados).sort()).toEqual(['a', 'r']);
  });
  it('sin matrícula no se funde nada, y lo de cada lado se conserva', () => {
    const r = unirPrimeraVez(datos([con('1', '')]), datos([con('2', ''), con('3', 'Z')]));
    expect(ids(r.coches)).toEqual(['1', '2', '3']);
  });
  it('repetirla no cambia nada', () => {
    const r = unirPrimeraVez(datos([con('1', 'A', { observaciones: 'x' })]), datos([con('2', 'A', { observaciones: 'y' })]));
    expect(mismosDatos(unirPrimeraVez(r, r), r)).toBe(true);
  });
});
