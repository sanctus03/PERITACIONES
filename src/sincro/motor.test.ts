// Pruebas de una pasada de sincronización (con un «internet» de mentira) y de los errores.
import { esSinConexion, textoError } from './errores';
import { sincronizarUna, type Fila, type Marca, type Remoto } from './motor';
import type { Datos } from '@/datos/tipos';

const con = (...nombres: string[]): Datos => ({ talleres: nombres.map((n) => ({ id: n, nombre: n, telefono: '' })), coches: [], cerrados: [] });
const nombres = (d: Datos) => d.talleres.map((t) => t.id).sort();

// Un equipo con sus datos y una fila en internet.
function escenario(local: Datos, fila: Fila | null) {
  const mundo = { local, fila, subidas: 0 };
  const remoto: Remoto = {
    leer: async () => mundo.fila,
    insertar: async (contenido) => {
      if (mundo.fila) return false;
      mundo.fila = { contenido, version: 1 };
      mundo.subidas++;
      return true;
    },
    actualizar: async (contenido, version) => {
      if (mundo.fila?.version !== version) return false;
      mundo.fila = { contenido, version: version + 1 };
      mundo.subidas++;
      return true;
    },
  };
  const opciones = { remoto, marca: null as Marca | null, leerLocal: () => mundo.local, aplicarLocal: (d: Datos) => void (mundo.local = d), vigente: () => true };
  return { mundo, remoto, opciones };
}

describe('una pasada', () => {
  it('sin fila en internet sube lo del equipo, aunque hubiera una base', async () => {
    const { mundo, opciones } = escenario(con('a'), null);
    const r = await sincronizarUna({ ...opciones, marca: { version: 7, base: con('a') } });
    expect(r).toMatchObject({ tipo: 'ok', marca: { version: 1 } });
    expect(nombres(mundo.local)).toEqual(['a']);
    expect(nombres(mundo.fila!.contenido)).toEqual(['a']);
  });
  it('primera vez con datos en los dos lados: pregunta y no toca nada', async () => {
    const { mundo, opciones } = escenario(con('a'), { contenido: con('b'), version: 3 });
    expect(await sincronizarUna(opciones)).toEqual({ tipo: 'preguntar' });
    expect(mundo.subidas).toBe(0);
    expect(nombres(mundo.local)).toEqual(['a']);
  });
  it('«usar los de internet» sustituye lo del equipo sin subir', async () => {
    const { mundo, opciones } = escenario(con('a'), { contenido: con('b'), version: 3 });
    await sincronizarUna({ ...opciones, decision: 'internet' });
    expect(nombres(mundo.local)).toEqual(['b']);
    expect(mundo.subidas).toBe(0);
  });
  it('«juntar» suma los dos y sube', async () => {
    const { mundo, opciones } = escenario(con('a'), { contenido: con('b'), version: 3 });
    const r = await sincronizarUna({ ...opciones, decision: 'juntar' });
    expect(r).toMatchObject({ tipo: 'ok', marca: { version: 4 } });
    expect(nombres(mundo.local)).toEqual(['a', 'b']);
    expect(nombres(mundo.fila!.contenido)).toEqual(['a', 'b']);
  });
  it('con un solo lado con datos no pregunta', async () => {
    const { mundo, opciones } = escenario(con(), { contenido: con('b'), version: 3 });
    await sincronizarUna(opciones);
    expect(nombres(mundo.local)).toEqual(['b']);
  });
  it('si otro sube entre medias, vuelve a leer y no pierde nada', async () => {
    const { mundo, remoto, opciones } = escenario(con('a', 'b'), { contenido: con('a'), version: 1 });
    const actualizar = remoto.actualizar;
    remoto.actualizar = async (contenido, version) => {
      remoto.actualizar = actualizar;
      mundo.fila = { contenido: con('a', 'c'), version: 2 };
      return actualizar(contenido, version);
    };
    await sincronizarUna({ ...opciones, marca: { version: 1, base: con('a') } });
    expect(nombres(mundo.local)).toEqual(['a', 'b', 'c']);
    expect(mundo.fila!.version).toBe(3);
  });
  it('conserva lo escrito mientras se subía', async () => {
    const { mundo, remoto, opciones } = escenario(con('a', 'b'), { contenido: con('a', 'r'), version: 2 });
    const actualizar = remoto.actualizar;
    remoto.actualizar = async (contenido, version) => {
      mundo.local = con('a', 'b', 'nuevo');
      return actualizar(contenido, version);
    };
    await sincronizarUna({ ...opciones, marca: { version: 1, base: con('a') } });
    expect(nombres(mundo.local)).toEqual(['a', 'b', 'nuevo', 'r']);
    expect(nombres(mundo.fila!.contenido)).toEqual(['a', 'b', 'r']);
  });
  it('se rinde a los tres intentos sin tocar el equipo', async () => {
    const { mundo, remoto, opciones } = escenario(con('a', 'b'), { contenido: con('a'), version: 1 });
    remoto.actualizar = async () => false;
    await expect(sincronizarUna({ ...opciones, marca: { version: 1, base: con('a') } })).rejects.toThrow('Otro equipo');
    expect(nombres(mundo.local)).toEqual(['a', 'b']);
  });
});

describe('copia antes de la primera vez', () => {
  // Apunta en qué momento se hizo la copia y con qué datos.
  const conCopia = (local: Datos, fila: Fila | null) => {
    const e = escenario(local, fila);
    const copias: { datos: string[]; subidas: number }[] = [];
    const copiaPrevia = async (d: Datos) => void copias.push({ datos: nombres(d), subidas: e.mundo.subidas });
    return { ...e, copias, opciones: { ...e.opciones, copiaPrevia } };
  };
  it('se hace antes de subir o aplicar', async () => {
    for (const fila of [null, { contenido: con(), version: 1 }]) {
      const { opciones, copias } = conCopia(con('a'), fila);
      await sincronizarUna(opciones);
      expect(copias).toEqual([{ datos: ['a'], subidas: 0 }]);
    }
  });
  it('no se hace mientras se pregunta, ni sin datos, ni si ya hay base', async () => {
    const pregunta = conCopia(con('a'), { contenido: con('b'), version: 1 });
    await sincronizarUna(pregunta.opciones);
    const vacio = conCopia(con(), { contenido: con('b'), version: 1 });
    await sincronizarUna(vacio.opciones);
    const conBase = conCopia(con('a'), { contenido: con('a'), version: 1 });
    await sincronizarUna({ ...conBase.opciones, marca: { version: 1, base: con('a') } });
    expect([...pregunta.copias, ...vacio.copias, ...conBase.copias]).toEqual([]);
  });
  it('si la copia falla, no se sube ni se cambia nada', async () => {
    const { mundo, opciones } = escenario(con('a'), { contenido: con('b'), version: 1 });
    const copiaPrevia = async () => {
      throw new Error('sin espacio');
    };
    await expect(sincronizarUna({ ...opciones, decision: 'internet', copiaPrevia })).rejects.toThrow('sin espacio');
    expect(nombres(mundo.local)).toEqual(['a']);
    expect(mundo.subidas).toBe(0);
  });
});

describe('errores', () => {
  it('traduce los errores habituales', () => {
    expect(textoError({ message: 'Invalid login credentials' })).toContain('Correo o contraseña incorrectos');
    expect(textoError({ message: 'Email not confirmed' })).toContain('confirmar el correo');
    expect(textoError({ message: 'User already registered' })).toBe('Ya hay una cuenta con ese correo: pulsa Entrar.');
    expect(esSinConexion({ message: 'TypeError: Failed to fetch' })).toBe(true);
    expect(esSinConexion({ message: 'Invalid login credentials' })).toBe(false);
  });
});
