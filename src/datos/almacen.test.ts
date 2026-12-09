// Pruebas del almacén de datos (con el AsyncStorage falso de jest.setup.js).
import { useAlmacen } from './almacen';

// Cada prueba empieza con el almacén vacío.
beforeEach(() => {
  useAlmacen.setState({ talleres: [], coches: [] });
});

// Datos mínimos de un coche.
const base = { modelo: 'seat ibiza', matricula: '1234 bcd', taxiDiaLibre: '', fechaEntrada: '', fechaCita: '', estado: '', observaciones: '' };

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

describe('reemplazarTodo', () => {
  it('sustituye todos los datos', () => {
    useAlmacen.getState().guardarTaller({ nombre: 'A', telefono: '' });
    useAlmacen.getState().reemplazarTodo({ talleres: [{ id: 'x', nombre: 'X', telefono: '' }], coches: [] });
    expect(useAlmacen.getState().talleres.map((t) => t.id)).toEqual(['x']);
  });
});
