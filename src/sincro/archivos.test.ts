// Pruebas de la sincronización de los archivos (con un «internet» de mentira).
import { sincronizarArchivos, type NubeArchivos } from './archivos';
import { crearAlmacenMemoria } from '@/datos/documentos';
import type { Documento } from '@/datos/tipos';

const AHORA = new Date('2026-12-29T12:00:00Z');
const haceDias = (dias: number) => new Date(AHORA.getTime() - dias * 24 * 60 * 60 * 1000);
const doc = (id: string): Documento => ({ id, tipo: 'otro', nombre: `${id}.pdf`, mime: 'application/pdf', tamano: 1, fecha: AHORA.toISOString() });

// Un equipo (con estos archivos) e internet (con estos, y los días que hace que se subieron).
async function escenario(enEquipo: string[], enInternet: Record<string, number> = {}) {
  const local = crearAlmacenMemoria();
  for (const id of enEquipo) await local.guardar(id, new Blob([id]));
  // Ni borrar ni nada raro: en el equipo solo se puede añadir.
  const borrarLocal = jest.spyOn(local, 'borrar');
  const archivos = new Map(Object.entries(enInternet).map(([id, dias]) => [id, haceDias(dias)]));
  const nube = {
    listar: jest.fn(async () => [...archivos].map(([id, creado]) => ({ id, creado }))),
    subir: jest.fn(async (id: string, _archivo: Blob, _mime: string): Promise<'subido' | 'ya-estaba'> => {
      archivos.set(id, AHORA);
      return 'subido';
    }),
    bajar: jest.fn(async (id: string) => new Blob([id])),
    borrar: jest.fn(async (ids: string[]) => ids.forEach((id) => archivos.delete(id))),
  } satisfies NubeArchivos;
  const pasada = (ids: string[], vigente = () => true) => sincronizarArchivos({ local, nube, documentos: ids.map(doc), vigente, ahora: AHORA });
  return { local, nube, archivos, pasada, borrarLocal };
}

describe('archivos de los documentos', () => {
  it('sube los que faltan en internet y baja los que faltan en el equipo', async () => {
    const { local, nube, pasada, borrarLocal } = await escenario(['a'], { b: 1 });
    expect(await pasada(['a', 'b'])).toEqual({ subidos: 1, bajados: 1, borrados: 0, errores: 0, faltan: 0 });
    expect(nube.subir).toHaveBeenCalledWith('a', expect.anything(), 'application/pdf');
    expect((await local.leer('b'))?.type).toBe('application/pdf');
    expect(borrarLocal).not.toHaveBeenCalled();
  });

  it('no sube ni baja lo que ya está en los dos sitios', async () => {
    const { nube, pasada } = await escenario(['a'], { a: 30 });
    expect(await pasada(['a'])).toEqual({ subidos: 0, bajados: 0, borrados: 0, errores: 0, faltan: 0 });
    expect(nube.subir).not.toHaveBeenCalled();
    expect(nube.bajar).not.toHaveBeenCalled();
    expect(nube.borrar).not.toHaveBeenCalled();
  });

  it('borra de internet solo lo que nadie usa y tiene más de 7 días; del equipo, nada', async () => {
    const { local, archivos, pasada, borrarLocal } = await escenario(['a', 'suelto'], { a: 30, viejo: 8, nuevo: 6 });
    expect((await pasada(['a'])).borrados).toBe(1);
    expect([...archivos.keys()].sort()).toEqual(['a', 'nuevo']);
    expect(await local.listar()).toEqual(['a', 'suelto']);
    expect(borrarLocal).not.toHaveBeenCalled();
  });

  it('no borra lo que se pide conservar', async () => {
    const { local, nube } = await escenario([], { base: 30 });
    await sincronizarArchivos({ local, nube, documentos: [doc('a')], conservar: new Set(['base']), vigente: () => true, ahora: AHORA });
    expect(nube.borrar).not.toHaveBeenCalled();
  });

  it('sin ningún documento no borra nada', async () => {
    const { nube, pasada } = await escenario([], { viejo: 100 });
    expect((await pasada([])).borrados).toBe(0);
    expect(nube.borrar).not.toHaveBeenCalled();
  });

  it('cuenta los que no están en ningún sitio', async () => {
    const { pasada } = await escenario([]);
    expect((await pasada(['perdido'])).faltan).toBe(1);
  });

  it('un fallo al subir no corta los demás', async () => {
    const { nube, archivos, pasada } = await escenario(['a', 'b']);
    nube.subir.mockRejectedValueOnce(new Error('sin red'));
    expect(await pasada(['a', 'b'])).toMatchObject({ subidos: 1, errores: 1 });
    expect([...archivos.keys()]).toEqual(['b']);
  });

  it('«ya-estaba» cuenta como subido', async () => {
    const { nube, pasada } = await escenario(['a']);
    nube.subir.mockResolvedValueOnce('ya-estaba');
    expect(await pasada(['a'])).toMatchObject({ subidos: 1, errores: 0 });
  });

  it('para en cuanto deja de ser la misma cuenta', async () => {
    const { nube, pasada } = await escenario(['a', 'b'], { viejo: 30 });
    let vigente = true;
    nube.subir.mockImplementationOnce(async () => {
      vigente = false;
      return 'subido';
    });
    await pasada(['a', 'b'], () => vigente);
    expect(nube.subir).toHaveBeenCalledTimes(1);
    expect(nube.borrar).not.toHaveBeenCalled();
  });
});
