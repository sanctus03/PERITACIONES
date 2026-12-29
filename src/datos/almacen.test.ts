// Pruebas del almacén de datos (con el AsyncStorage falso de jest.setup.js).
import { migrarAlmacen, useAlmacen } from './almacen';
import { crearAlmacenMemoria, fijarAlmacenBlobs, idsDocumentos } from './documentos';
import type { Documento } from './tipos';

// Cada prueba empieza con el almacén vacío.
beforeEach(() => {
  useAlmacen.setState({ talleres: [], coches: [], cerrados: [] });
});

// Datos mínimos de un coche.
const base = { siniestros: [] as string[], modelo: 'seat ibiza', matricula: '1234 bcd', taxiDiaLibre: '', fechaEntrada: '', fechaCita: '', estado: '', observaciones: '' };

describe('talleres', () => {
  it('no permite dos talleres con el mismo nombre', () => {
    const { guardarTaller } = useAlmacen.getState();
    guardarTaller({ nombre: 'Brasinca', telefono: '' });
    expect(() => guardarTaller({ nombre: 'BRASÍNCA', telefono: '' })).toThrow('Ya hay un taller con ese nombre.');
  });
  it('no borra un taller con coches, y sí uno vacío', () => {
    const s = useAlmacen.getState();
    const t = s.guardarTaller({ nombre: 'A', telefono: '' });
    const vacio = s.guardarTaller({ nombre: 'B', telefono: '' });
    useAlmacen.getState().guardarCoche({ ...base, tallerId: t });
    expect(() => useAlmacen.getState().borrarTaller(t)).toThrow();
    expect(useAlmacen.getState().borrarTaller(vacio).nombre).toBe('B');
    expect(useAlmacen.getState().talleres).toHaveLength(1);
  });
});

describe('coches', () => {
  it('guarda en mayúsculas y limpia la matrícula', () => {
    const t = useAlmacen.getState().guardarTaller({ nombre: 'A', telefono: '' });
    const id = useAlmacen.getState().guardarCoche({ ...base, tallerId: t });
    const c = useAlmacen.getState().coches.find((x) => x.id === id);
    expect(c?.modelo).toBe('SEAT IBIZA');
    expect(c?.matricula).toBe('1234BCD');
  });
  it('cierra y restaura un coche', () => {
    const t = useAlmacen.getState().guardarTaller({ nombre: 'A', telefono: '' });
    const id = useAlmacen.getState().guardarCoche({ ...base, tallerId: t });
    const cerrado = useAlmacen.getState().cerrarCoche(id);
    expect(useAlmacen.getState().coches).toHaveLength(0);
    useAlmacen.getState().restaurarCoche(cerrado!);
    expect(useAlmacen.getState().coches).toHaveLength(1);
  });
});

describe('borrar datos', () => {
  // Dos talleres, uno con dos coches.
  const preparar = () => {
    const s = useAlmacen.getState();
    const a = s.guardarTaller({ nombre: 'A', telefono: '111' });
    const b = s.guardarTaller({ nombre: 'B', telefono: '222' });
    useAlmacen.getState().guardarCoche({ ...base, tallerId: a });
    useAlmacen.getState().guardarCoche({ ...base, matricula: '5555 XYZ', tallerId: a });
    useAlmacen.getState().guardarCoche({ ...base, matricula: '9999 AAA', tallerId: b });
    return { a, b };
  };
  it('borrarTodo vacía y devuelve la foto; restaurarDatos la repone', () => {
    preparar();
    const foto = useAlmacen.getState().borrarTodo();
    expect(foto.talleres).toHaveLength(2);
    expect(foto.coches).toHaveLength(3);
    expect(useAlmacen.getState().talleres).toHaveLength(0);
    expect(useAlmacen.getState().coches).toHaveLength(0);
    useAlmacen.getState().restaurarDatos(foto);
    expect(useAlmacen.getState().talleres).toEqual(foto.talleres);
    expect(useAlmacen.getState().coches).toEqual(foto.coches);
  });
  it('borrarCoches deja talleres y teléfonos', () => {
    preparar();
    const borrados = useAlmacen.getState().borrarCoches();
    expect(borrados).toHaveLength(3);
    expect(useAlmacen.getState().coches).toHaveLength(0);
    expect(useAlmacen.getState().talleres.map((t) => t.telefono)).toEqual(['111', '222']);
  });
  it('borrarTallerConCoches quita el taller y sus coches, y deshacer no duplica', () => {
    const { a } = preparar();
    const { taller, coches } = useAlmacen.getState().borrarTallerConCoches(a);
    expect(taller.id).toBe(a);
    expect(coches).toHaveLength(2);
    expect(useAlmacen.getState().talleres).toHaveLength(1);
    expect(useAlmacen.getState().coches).toHaveLength(1);
    // Mientras tanto se vuelve a poner uno de los coches.
    useAlmacen.getState().restaurarCoche(coches[0]);
    useAlmacen.getState().restaurarTaller(taller);
    coches.forEach((c) => useAlmacen.getState().restaurarCoche(c));
    expect(useAlmacen.getState().talleres).toHaveLength(2);
    expect(useAlmacen.getState().coches).toHaveLength(3);
  });
  it('borrarTallerConCoches falla si el taller no existe', () => {
    expect(() => useAlmacen.getState().borrarTallerConCoches('nada')).toThrow('El taller ya no existe.');
  });
});

describe('reemplazarTodo', () => {
  it('sustituye todos los datos', () => {
    useAlmacen.getState().guardarTaller({ nombre: 'A', telefono: '' });
    useAlmacen.getState().reemplazarTodo({ talleres: [{ id: 'x', nombre: 'X', telefono: '' }], coches: [] });
    expect(useAlmacen.getState().talleres.map((t) => t.id)).toEqual(['x']);
  });
});

describe('importar', () => {
  // Datos de un archivo importado.
  const archivo = {
    talleres: [
      { id: 'x1', nombre: 'brasínca', telefono: '+34 111' },
      { id: 'x2', nombre: 'Autolex', telefono: '' },
    ],
    coches: [
      { id: 'y1', tallerId: 'x1', siniestros: [], modelo: 'Seat Ibiza', matricula: '1234 BCD', taxiDiaLibre: '', fechaEntrada: '', fechaCita: '', estado: '', observaciones: '', creado: '' },
      { id: 'y2', tallerId: 'x1', siniestros: [], modelo: 'Ford Ka', matricula: '5555XYZ', taxiDiaLibre: '', fechaEntrada: '2026-12-04', fechaCita: '', estado: '', observaciones: '', creado: '' },
      { id: 'y3', tallerId: 'x2', siniestros: [], modelo: 'Seat Ibiza', matricula: '1234BCD', taxiDiaLibre: '', fechaEntrada: '', fechaCita: '', estado: '', observaciones: '', creado: '' },
      { id: 'y4', tallerId: 'x1', siniestros: [], modelo: 'Seat Ibiza', matricula: '1234BCD', taxiDiaLibre: '', fechaEntrada: '', fechaCita: '', estado: '', observaciones: '', creado: '' },
    ],
  };
  it('añadir: casa talleres por nombre, rellena teléfono vacío y omite matrículas repetidas (también bajo otro taller)', () => {
    const t = useAlmacen.getState().guardarTaller({ nombre: 'Brasinca', telefono: '' });
    useAlmacen.getState().guardarCoche({ ...base, tallerId: t });
    const r = useAlmacen.getState().importar(archivo, 'añadir');
    // Solo es nuevo el Ford Ka. El Ibiza ya estaba en Brasinca: se omite también el de Autolex (que se queda sin coches, no se crea) y el repetido del archivo.
    expect(r).toEqual({ talleresNuevos: 0, talleresUnidos: 1, telefonosRellenados: 1, cochesAnadidos: 1, cochesOmitidos: 3, idsPorMatricula: expect.any(Object) });
    const { talleres, coches } = useAlmacen.getState();
    expect(talleres.find((x) => x.id === t)?.telefono).toBe('+34 111');
    expect(talleres).toHaveLength(1);
    expect(coches).toHaveLength(2);
    // Todos los coches apuntan a talleres que existen, con textos en mayúsculas.
    expect(coches.every((c) => talleres.some((x) => x.id === c.tallerId))).toBe(true);
    expect(coches.find((c) => c.matricula === '5555XYZ')?.modelo).toBe('FORD KA');
  });
  it('añadir: completa el teléfono existente con los números que le faltan, sin duplicar', () => {
    const t = useAlmacen.getState().guardarTaller({ nombre: 'Brasinca', telefono: '600 000 001' });
    const dato = (telefono: string) => ({
      talleres: [{ id: 'x1', nombre: 'Brasinca', telefono }],
      coches: [{ id: 'y1', tallerId: 'x1', siniestros: [], modelo: '', matricula: '1111AAA', taxiDiaLibre: '', fechaEntrada: '', fechaCita: '', estado: '', observaciones: '', creado: '' }],
    });
    const r = useAlmacen.getState().importar(dato('600000001 / 600000002'), 'añadir');
    expect(r.telefonosRellenados).toBe(1);
    expect(useAlmacen.getState().talleres.find((x) => x.id === t)?.telefono).toBe('600 000 001 / 600000002');
    // Otra vez lo mismo: no cambia ni cuenta.
    const r2 = useAlmacen.getState().importar({ ...dato('600000002 / 600000001'), coches: [{ ...dato('').coches[0], matricula: '2222BBB' }] }, 'añadir');
    expect(r2.telefonosRellenados).toBe(0);
    expect(useAlmacen.getState().talleres.find((x) => x.id === t)?.telefono).toBe('600 000 001 / 600000002');
  });
  it('dice qué coche corresponde a cada matrícula importada (nuevos y los que ya estaban)', () => {
    const t = useAlmacen.getState().guardarTaller({ nombre: 'Brasinca', telefono: '' });
    const previo = useAlmacen.getState().guardarCoche({ ...base, tallerId: t, matricula: '1234-ABC' });
    const coche = (id: string, matricula: string) => ({ ...base, id, tallerId: 'z1', creado: '', matricula });
    const datos = { talleres: [{ id: 'z1', nombre: 'Brasinca', telefono: '' }], coches: [coche('a', '1234 abc'), coche('b', '9999-ZZZ')] };
    const r = useAlmacen.getState().importar(datos, 'añadir');
    const nuevo = useAlmacen.getState().coches.find((c) => c.matricula === '9999ZZZ')!;
    expect(r.idsPorMatricula).toEqual({ '1234ABC': previo, '9999ZZZ': nuevo.id });
    // Al sustituir, los ids son los del archivo.
    expect(useAlmacen.getState().importar(datos, 'sustituir').idsPorMatricula).toEqual({ '1234ABC': 'a', '9999ZZZ': 'b' });
  });
  describe('matrícula única entre talleres', () => {
    const coche = (id: string, tallerId: string, extra = {}) => ({ ...base, id, tallerId, creado: '', ...extra });
    it('misma matrícula bajo un taller de otro nombre: no duplica, no crea taller, rellena y une siniestros', () => {
      const t = useAlmacen.getState().guardarTaller({ nombre: 'Bemacar', telefono: '' });
      const c = useAlmacen.getState().guardarCoche({ ...base, tallerId: t, modelo: '', matricula: '1234-ABC', siniestros: ['10'] });
      const r = useAlmacen.getState().importar(
        { talleres: [{ id: 'z1', nombre: 'Chapas Inventadas', telefono: '600' }], coches: [coche('z2', 'z1', { matricula: '1234 abc', modelo: 'Seat Leon', fechaEntrada: '2026-11-10', siniestros: ['10', '11'] })] },
        'añadir',
      );
      expect(r).toEqual({ talleresNuevos: 0, talleresUnidos: 0, telefonosRellenados: 0, cochesAnadidos: 0, cochesOmitidos: 1, idsPorMatricula: { '1234ABC': c } });
      const { talleres, coches } = useAlmacen.getState();
      expect(talleres).toHaveLength(1);
      expect(coches).toHaveLength(1);
      expect(coches[0]).toMatchObject({ id: c, tallerId: t, modelo: 'SEAT LEON', fechaEntrada: '2026-11-10', siniestros: ['10', '11'] });
    });
    it('un taller del archivo sin coches se sigue creando', () => {
      const t = useAlmacen.getState().guardarTaller({ nombre: 'Bemacar', telefono: '' });
      useAlmacen.getState().guardarCoche({ ...base, tallerId: t, matricula: '1234-ABC' });
      const r = useAlmacen.getState().importar(
        { talleres: [{ id: 'z1', nombre: 'Chapas Inventadas', telefono: '' }, { id: 'z2', nombre: 'Taller Vacío Falso', telefono: '' }], coches: [coche('c1', 'z1', { matricula: '1234ABC' })] },
        'añadir',
      );
      expect(r).toMatchObject({ talleresNuevos: 1, cochesAnadidos: 0, cochesOmitidos: 1 });
      expect(useAlmacen.getState().talleres.map((x) => x.nombre).sort()).toEqual(['BEMACAR', 'TALLER VACÍO FALSO']);
    });
    it('un coche realmente nuevo sí crea su taller', () => {
      const t = useAlmacen.getState().guardarTaller({ nombre: 'Bemacar', telefono: '' });
      useAlmacen.getState().guardarCoche({ ...base, tallerId: t, matricula: '1234-ABC' });
      const r = useAlmacen.getState().importar(
        { talleres: [{ id: 'z1', nombre: 'Chapas Inventadas', telefono: '' }], coches: [coche('c1', 'z1', { matricula: '1234ABC' }), coche('c2', 'z1', { matricula: '9876-ZZZ' })] },
        'añadir',
      );
      expect(r).toEqual({ talleresNuevos: 1, talleresUnidos: 0, telefonosRellenados: 0, cochesAnadidos: 1, cochesOmitidos: 1, idsPorMatricula: expect.any(Object) });
      const { talleres, coches } = useAlmacen.getState();
      const nuevo = talleres.find((x) => x.nombre === 'CHAPAS INVENTADAS');
      expect(nuevo).toBeDefined();
      expect(coches.find((c) => c.matricula === '9876ZZZ')?.tallerId).toBe(nuevo?.id);
      expect(coches.find((c) => c.matricula === '1234ABC')?.tallerId).toBe(t);
    });
  });
  it('añadir: completa el modelo vacío del coche que ya estaba y no pisa uno escrito', () => {
    const t = useAlmacen.getState().guardarTaller({ nombre: 'Brasinca', telefono: '' });
    const a = useAlmacen.getState().guardarCoche({ ...base, tallerId: t, modelo: '', matricula: '1111AAA' });
    const b = useAlmacen.getState().guardarCoche({ ...base, tallerId: t, modelo: 'FORD KA', matricula: '2222BBB' });
    const mk = (id: string, matricula: string) => ({ id, tallerId: 'x1', siniestros: [], modelo: 'Seat Leon Style', matricula, taxiDiaLibre: '', fechaEntrada: '', fechaCita: '', estado: '', observaciones: '', creado: '' });
    useAlmacen.getState().importar({ talleres: [{ id: 'x1', nombre: 'Brasinca', telefono: '' }], coches: [mk('y1', '1111AAA'), mk('y2', '2222BBB')] }, 'añadir');
    const { coches } = useAlmacen.getState();
    expect(coches.find((c) => c.id === a)?.modelo).toBe('SEAT LEON STYLE');
    expect(coches.find((c) => c.id === b)?.modelo).toBe('FORD KA');
  });
  it('añadir no pisa un teléfono que ya había: añade el del archivo detrás', () => {
    useAlmacen.getState().guardarTaller({ nombre: 'Brasinca', telefono: '+34 999' });
    const r = useAlmacen.getState().importar(archivo, 'añadir');
    expect(r.telefonosRellenados).toBe(1);
    expect(useAlmacen.getState().talleres.find((x) => x.nombre === 'BRASINCA')?.telefono).toBe('+34 999 / +34 111');
  });
  it('añadir: une talleres con las mismas palabras y completa fecha y observaciones del coche que ya estaba', () => {
    const t = useAlmacen.getState().guardarTaller({ nombre: 'Monte Rally (Pepe)', telefono: '' });
    useAlmacen.getState().guardarCoche({ ...base, tallerId: t, matricula: '4499LLN', siniestros: [' 1 ', '2', '1'] });
    const r = useAlmacen.getState().importar(
      {
        talleres: [{ id: 'z1', nombre: 'Talleres Monte Rally', telefono: '611' }],
        coches: [{ ...base, id: 'z2', tallerId: 'z1', matricula: '4499-LLN', fechaEntrada: '2026-11-10', siniestros: ['2', '3'], observaciones: 'nota', creado: '' }],
      },
      'añadir',
    );
    expect(r).toEqual({ talleresNuevos: 0, talleresUnidos: 1, telefonosRellenados: 1, cochesAnadidos: 0, cochesOmitidos: 1, idsPorMatricula: expect.any(Object) });
    const { talleres, coches } = useAlmacen.getState();
    expect(talleres).toHaveLength(1);
    expect(coches).toHaveLength(1);
    expect(coches[0]).toMatchObject({ fechaEntrada: '2026-11-10', observaciones: 'nota', siniestros: ['1', '2', '3'] });
  });
  it('sustituir: deja solo lo importado', () => {
    useAlmacen.getState().guardarTaller({ nombre: 'Viejo', telefono: '' });
    const r = useAlmacen.getState().importar(archivo, 'sustituir');
    expect(r).toEqual({ talleresNuevos: 2, talleresUnidos: 0, telefonosRellenados: 0, cochesAnadidos: 4, cochesOmitidos: 0, idsPorMatricula: { '1234BCD': 'y4', '5555XYZ': 'y2' } });
    expect(useAlmacen.getState().talleres.map((x) => x.id)).toEqual(['x1', 'x2']);
    expect(useAlmacen.getState().coches).toHaveLength(4);
  });
});

describe('siniestros en el almacén', () => {
  it('guardarCoche limpia la lista (sin espacios, vacíos ni repetidos)', () => {
    const t = useAlmacen.getState().guardarTaller({ nombre: 'A', telefono: '' });
    const id = useAlmacen.getState().guardarCoche({ ...base, tallerId: t, siniestros: [' 26030316 ', '', '26030316', '26032758'] });
    expect(useAlmacen.getState().coches.find((c) => c.id === id)?.siniestros).toEqual(['26030316', '26032758']);
  });
});

describe('migración del almacén (versión 1 → 2)', () => {
  const viejo = (observaciones: string) => ({
    talleres: [{ id: 't', nombre: 'A', telefono: '' }],
    coches: [{ id: 'c', tallerId: 't', modelo: 'X', matricula: '1', taxiDiaLibre: '', fechaEntrada: '', fechaCita: '', estado: '', observaciones, creado: '' }],
  });
  it('mueve «Siniestros: a, b» de las observaciones al campo', () => {
    const r = migrarAlmacen(viejo('revisar · Siniestros: 900001, 900002'), 1);
    expect(r.coches[0].siniestros).toEqual(['900001', '900002']);
    expect(r.coches[0].observaciones).toBe('revisar');
  });
  it('deja las observaciones tal cual si no hay siniestros, con la lista vacía', () => {
    const r = migrarAlmacen(viejo('llamar el lunes'), 1);
    expect(r.coches[0].siniestros).toEqual([]);
    expect(r.coches[0].observaciones).toBe('llamar el lunes');
    expect(r.talleres).toHaveLength(1);
  });
  it('no repite la migración con datos que ya son de la versión 2', () => {
    const datos = viejo('Siniestro: 5');
    const nuevo = { ...datos, coches: [{ ...datos.coches[0], siniestros: ['1'] }] };
    expect(migrarAlmacen(nuevo, 2).coches[0]).toMatchObject({ siniestros: ['1'], observaciones: 'Siniestro: 5' });
  });
  it('no se rompe con datos vacíos', () => {
    expect(migrarAlmacen(undefined, 1)).toEqual({ talleres: [], coches: [], cerrados: [] });
  });
});

describe('marca «conf. cierre» y observaciones rápidas', () => {
  // Un taller y un coche de ejemplo.
  const crear = () => {
    const t = useAlmacen.getState().guardarTaller({ nombre: 'A', telefono: '' });
    const id = useAlmacen.getState().guardarCoche({ ...base, tallerId: t, observaciones: 'inicial' });
    return { t, id };
  };
  const coche = (id: string) => useAlmacen.getState().coches.find((c) => c.id === id);
  it('alternarPendienteTaller marca y desmarca, y devuelve la marca nueva', () => {
    const { id } = crear();
    expect(coche(id)?.pendienteTaller).toBeFalsy();
    expect(useAlmacen.getState().alternarPendienteTaller(id)).toBe(true);
    expect(coche(id)?.pendienteTaller).toBe(true);
    expect(useAlmacen.getState().alternarPendienteTaller(id)).toBe(false);
    expect(coche(id)?.pendienteTaller).toBe(false);
    expect(useAlmacen.getState().alternarPendienteTaller('no-existe')).toBeUndefined();
  });
  it('guardarObservaciones cambia solo las observaciones y devuelve las anteriores', () => {
    const { id } = crear();
    const antes = coche(id);
    expect(useAlmacen.getState().guardarObservaciones(id, '  llamar al taller  ')).toBe('inicial');
    expect(coche(id)).toEqual({ ...antes, observaciones: 'llamar al taller' });
    expect(useAlmacen.getState().guardarObservaciones('no-existe', 'x')).toBeUndefined();
  });
  it('editar el coche desde el formulario conserva la marca', () => {
    const { t, id } = crear();
    useAlmacen.getState().alternarPendienteTaller(id);
    useAlmacen.getState().guardarCoche({ ...base, tallerId: t, estado: 'ok' }, id);
    expect(coche(id)?.pendienteTaller).toBe(true);
    expect(coche(id)?.estado).toBe('OK');
  });
  it('importar «añadir» mantiene la marca del coche que ya estaba y no marca los nuevos', () => {
    const { t, id } = crear();
    useAlmacen.getState().alternarPendienteTaller(id);
    const archivo = {
      talleres: [{ id: 'x', nombre: 'A', telefono: '' }],
      coches: [
        { ...base, id: 'k1', tallerId: 'x', creado: '', fechaEntrada: '2026-12-01' },
        { ...base, id: 'k2', tallerId: 'x', creado: '', matricula: '9999 zzz' },
      ],
    };
    useAlmacen.getState().importar(archivo, 'añadir');
    expect(coche(id)?.pendienteTaller).toBe(true);
    expect(coche(id)?.fechaEntrada).toBe('2026-12-01');
    const nuevo = useAlmacen.getState().coches.find((c) => c.matricula === '9999ZZZ');
    expect(nuevo?.pendienteTaller).toBeFalsy();
    expect(t).toBeTruthy();
  });
});

describe('migración del almacén (versión 2 → 3)', () => {
  const datos2 = {
    talleres: [{ id: 't', nombre: 'A', telefono: '' }],
    coches: [{ id: 'c', tallerId: 't', siniestros: ['5'], modelo: 'X', matricula: '1', taxiDiaLibre: '', fechaEntrada: '', fechaCita: '', estado: '', observaciones: 'nota', creado: '' }],
  };
  it('deja los coches sin marcar y sin tocar nada más', () => {
    const r = migrarAlmacen(datos2, 2);
    expect(r.coches[0]).toEqual({ ...datos2.coches[0], pendienteTaller: false });
    expect(r.talleres).toEqual(datos2.talleres);
  });
  it('desde la versión 3 conserva la marca', () => {
    const marcado = { ...datos2, coches: [{ ...datos2.coches[0], pendienteTaller: true }] };
    expect(migrarAlmacen(marcado, 3).coches[0].pendienteTaller).toBe(true);
  });
});

const documento: Documento = { id: 'd1', tipo: 'peritacion', nombre: 'peritacion.pdf', mime: 'application/pdf', tamano: 10, fecha: '2026-12-10T09:00:00.000Z' };

describe('documentos adjuntos', () => {
  const nuevoCoche = () => {
    const t = useAlmacen.getState().guardarTaller({ nombre: 'A', telefono: '' });
    return useAlmacen.getState().guardarCoche({ ...base, tallerId: t }) as string;
  };
  const docs = (id: string) => useAlmacen.getState().coches.find((c) => c.id === id)?.documentos;

  it('la migración 3 → 4 no añade documentos y no toca nada más', () => {
    const viejo = { talleres: [{ id: 't', nombre: 'A', telefono: '' }], coches: [{ id: 'c', tallerId: 't', siniestros: ['1'], modelo: 'X', matricula: '1', taxiDiaLibre: '', fechaEntrada: '', fechaCita: '', estado: '', observaciones: 'n', creado: '', pendienteTaller: true }] };
    const nuevo = migrarAlmacen(viejo, 3);
    expect(nuevo.coches[0].documentos).toBeUndefined();
    expect(nuevo.coches[0]).toEqual(viejo.coches[0]);
    // Con formato 4 se conservan.
    expect(migrarAlmacen({ ...viejo, coches: [{ ...viejo.coches[0], documentos: [documento] }] }, 4).coches[0].documentos).toEqual([documento]);
  });
  it('añade, quita y restaura documentos', () => {
    const id = nuevoCoche();
    expect(useAlmacen.getState().anadirDocumento(id, documento)).toBe(true);
    expect(docs(id)).toEqual([documento]);
    expect(useAlmacen.getState().borrarDocumento(id, 'd1')).toEqual(documento);
    expect(docs(id)).toBeUndefined();
    useAlmacen.getState().restaurarDocumento(id, documento);
    expect(docs(id)).toEqual([documento]);
    expect(useAlmacen.getState().anadirDocumento('nada', documento)).toBe(false);
  });
  it('editar el coche conserva sus documentos', () => {
    const id = nuevoCoche();
    useAlmacen.getState().anadirDocumento(id, documento);
    const c = useAlmacen.getState().coches[0];
    useAlmacen.getState().guardarCoche({ ...base, tallerId: c.tallerId, modelo: 'otro' }, id);
    expect(docs(id)).toEqual([documento]);
  });
  it('importar «añadir» sobre un coche existente conserva sus documentos', () => {
    const id = nuevoCoche();
    useAlmacen.getState().anadirDocumento(id, documento);
    const t = useAlmacen.getState().talleres[0];
    useAlmacen.getState().importar({ talleres: [t], coches: [{ id: 'x', creado: '', ...base, tallerId: t.id, observaciones: 'nueva' }] }, 'añadir');
    expect(docs(id)).toEqual([documento]);
    expect(useAlmacen.getState().coches[0].observaciones).toBe('nueva');
  });
});

describe('carpeta «Cerrados»', () => {
  // Un taller y dos coches (datos inventados).
  const crear = () => {
    const t = useAlmacen.getState().guardarTaller({ nombre: 'Taller Prueba', telefono: '' });
    const a = useAlmacen.getState().guardarCoche({ ...base, tallerId: t, matricula: '1111 AAA' });
    const b = useAlmacen.getState().guardarCoche({ ...base, tallerId: t, matricula: '2222 BBB' });
    return { t, a, b };
  };
  const doc: Documento = { id: 'dc1', tipo: 'peritacion', nombre: 'peri.pdf', mime: 'application/pdf', tamano: 3, fecha: '2026-12-10T09:00:00.000Z' };
  afterEach(() => {
    fijarAlmacenBlobs(null);
    jest.useRealTimers();
  });

  it('la migración a la versión 6 crea la lista vacía y conserva la que ya hay', () => {
    const viejo = { talleres: [{ id: 't', nombre: 'A', telefono: '' }], coches: [] };
    expect(migrarAlmacen(viejo, 5).cerrados).toEqual([]);
    expect(migrarAlmacen({ ...viejo, cerrados: [{ id: 'x', fechaCierre: '2026-01-02' }] }, 6).cerrados).toEqual([{ id: 'x', fechaCierre: '2026-01-02' }]);
    expect(migrarAlmacen({ ...viejo, cerrados: 'raro' }, 6).cerrados).toEqual([]);
  });
  it('cerrar pasa el coche a Cerrados con su fecha, y deshacer lo devuelve a la lista', () => {
    const { a } = crear();
    const cerrado = useAlmacen.getState().cerrarCoche(a)!;
    expect(useAlmacen.getState().coches.map((c) => c.id)).not.toContain(a);
    const guardado = useAlmacen.getState().cerrados[0];
    expect(guardado).toMatchObject({ id: a, matricula: '1111AAA' });
    expect(guardado.fechaCierre).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(cerrado.fechaCierre).toBeUndefined();
    useAlmacen.getState().restaurarCoche(cerrado);
    expect(useAlmacen.getState().cerrados).toHaveLength(0);
    expect(useAlmacen.getState().coches.find((c) => c.id === a)?.fechaCierre).toBeUndefined();
  });
  it('cerrar con motivo lo apunta; sin motivo no queda ninguno', () => {
    const { a, b } = crear();
    // Lo devuelto es el coche tal como estaba (para deshacer): sin motivo.
    expect(useAlmacen.getState().cerrarCoche(a, 'devuelto')).not.toHaveProperty('motivoCierre');
    useAlmacen.getState().cerrarCoche(b);
    const [normal, devuelto] = useAlmacen.getState().cerrados;
    expect(devuelto.motivoCierre).toBe('devuelto');
    expect(normal).not.toHaveProperty('motivoCierre');
  });
  it('deshacer y reabrir quitan el motivo del cierre', () => {
    const { a, b } = crear();
    const antes = useAlmacen.getState().cerrarCoche(a, 'infructuosa')!;
    useAlmacen.getState().restaurarCoche(antes);
    useAlmacen.getState().cerrarCoche(b, 'devuelto');
    const cerrado = useAlmacen.getState().reabrirCoche(b)!;
    // El cerrado que devuelve reabrir conserva el motivo, para que deshacer lo reponga.
    expect(cerrado.motivoCierre).toBe('devuelto');
    for (const coche of useAlmacen.getState().coches) expect(coche).not.toHaveProperty('motivoCierre');
    useAlmacen.getState().restaurarCerrados([cerrado]);
    expect(useAlmacen.getState().cerrados[0].motivoCierre).toBe('devuelto');
  });
  it('el último cerrado va primero', () => {
    const { a, b } = crear();
    useAlmacen.getState().cerrarCoche(a);
    useAlmacen.getState().cerrarCoche(b);
    expect(useAlmacen.getState().cerrados.map((c) => c.id)).toEqual([b, a]);
  });
  it('reabrir lo devuelve a la lista sin fecha de cierre, y se puede deshacer', () => {
    const { a, t } = crear();
    useAlmacen.getState().cerrarCoche(a);
    const reabierto = useAlmacen.getState().reabrirCoche(a)!;
    expect(reabierto.fechaCierre).toBeDefined();
    expect(useAlmacen.getState().cerrados).toHaveLength(0);
    const vuelto = useAlmacen.getState().coches.find((c) => c.id === a)!;
    expect(vuelto).toMatchObject({ tallerId: t, matricula: '1111AAA' });
    expect(vuelto.fechaCierre).toBeUndefined();
    useAlmacen.getState().restaurarCerrados([reabierto]);
    expect(useAlmacen.getState().coches.some((c) => c.id === a)).toBe(false);
    expect(useAlmacen.getState().cerrados.map((c) => c.id)).toEqual([a]);
    expect(useAlmacen.getState().reabrirCoche('nada')).toBeUndefined();
  });
  it('borrarCerrado quita el coche y se deshace; vaciarCerrados igual', () => {
    const { a, b } = crear();
    useAlmacen.getState().cerrarCoche(a);
    useAlmacen.getState().cerrarCoche(b);
    const borrado = useAlmacen.getState().borrarCerrado(a)!;
    expect(useAlmacen.getState().cerrados.map((c) => c.id)).toEqual([b]);
    useAlmacen.getState().restaurarCerrados([borrado]);
    expect(useAlmacen.getState().cerrados).toHaveLength(2);
    const todos = useAlmacen.getState().vaciarCerrados();
    expect(todos).toHaveLength(2);
    expect(useAlmacen.getState().cerrados).toHaveLength(0);
    useAlmacen.getState().restaurarCerrados(todos);
    expect(useAlmacen.getState().cerrados).toHaveLength(2);
    expect(useAlmacen.getState().borrarCerrado('nada')).toBeUndefined();
  });
  it('los documentos siguen en el coche cerrado y los ids cuentan para la limpieza', () => {
    const { a, b } = crear();
    useAlmacen.getState().anadirDocumento(a, doc);
    useAlmacen.getState().cerrarCoche(a);
    const { coches, cerrados } = useAlmacen.getState();
    expect(cerrados[0].documentos).toEqual([doc]);
    expect(idsDocumentos(coches).has('dc1')).toBe(false);
    expect(idsDocumentos([...coches, ...cerrados]).has('dc1')).toBe(true);
    expect(coches.map((c) => c.id)).toEqual([b]);
  });
  it('al borrar un cerrado su archivo se borra pasado un rato, y al deshacer no', async () => {
    jest.useFakeTimers();
    const memoria = crearAlmacenMemoria();
    fijarAlmacenBlobs(memoria);
    await memoria.guardar('dc1', new Blob(['x']));
    await memoria.guardar('dc2', new Blob(['y']));
    const { a, b } = crear();
    useAlmacen.getState().anadirDocumento(a, doc);
    useAlmacen.getState().anadirDocumento(b, { ...doc, id: 'dc2' });
    useAlmacen.getState().cerrarCoche(a);
    useAlmacen.getState().cerrarCoche(b);
    useAlmacen.getState().borrarCerrado(a);
    const borrado = useAlmacen.getState().borrarCerrado(b)!;
    useAlmacen.getState().restaurarCerrados([borrado]);
    await jest.advanceTimersByTimeAsync(31000);
    expect(await memoria.leer('dc1')).toBeUndefined();
    expect(await memoria.leer('dc2')).toBeDefined();
  });
  it('borrarTodo incluye y vacía Cerrados, y restaurarDatos los repone; borrarCoches los deja', () => {
    const { a } = crear();
    useAlmacen.getState().cerrarCoche(a);
    useAlmacen.getState().borrarCoches();
    expect(useAlmacen.getState().cerrados).toHaveLength(1);
    const foto = useAlmacen.getState().borrarTodo();
    expect(foto.cerrados).toHaveLength(1);
    expect(useAlmacen.getState().cerrados).toHaveLength(0);
    useAlmacen.getState().restaurarDatos(foto);
    expect(useAlmacen.getState().cerrados).toHaveLength(1);
  });
  it('reemplazarTodo toma los cerrados de la copia (o ninguno si no trae)', () => {
    const { a } = crear();
    useAlmacen.getState().cerrarCoche(a);
    const { talleres, coches, cerrados } = useAlmacen.getState();
    useAlmacen.getState().reemplazarTodo({ talleres, coches });
    expect(useAlmacen.getState().cerrados).toHaveLength(0);
    useAlmacen.getState().reemplazarTodo({ talleres, coches, cerrados });
    expect(useAlmacen.getState().cerrados).toHaveLength(1);
  });
  it('importar «añadir» no se bloquea por la matrícula de un coche cerrado', () => {
    const { a, t } = crear();
    useAlmacen.getState().cerrarCoche(a);
    const r = useAlmacen.getState().importar(
      { talleres: [{ id: 'z', nombre: 'Taller Prueba', telefono: '' }], coches: [{ id: 'n', creado: '', ...base, tallerId: 'z', matricula: '1111-AAA' }] },
      'añadir',
    );
    expect(r).toMatchObject({ cochesAnadidos: 1, cochesOmitidos: 0 });
    expect(useAlmacen.getState().coches.some((c) => c.matricula === '1111AAA' && c.tallerId === t)).toBe(true);
    expect(useAlmacen.getState().cerrados).toHaveLength(1);
  });
  it('importar «sustituir» conserva Cerrados si el archivo no trae los suyos', () => {
    const { a } = crear();
    useAlmacen.getState().cerrarCoche(a);
    useAlmacen.getState().importar({ talleres: [], coches: [] }, 'sustituir');
    expect(useAlmacen.getState().cerrados).toHaveLength(1);
  });
});
