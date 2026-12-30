// Pruebas de las carátulas en el expediente (datos inventados).
import { useAlmacen } from '@/datos/almacen';
import { crearAlmacenMemoria, fijarAlmacenBlobs } from '@/datos/documentos';
import { caratulasSustituidas, guardarCaratulas, planificarCaratulas, rellenarDesdeCaratula, type CamposCaratula } from './caratulasDocumento';
import { interpretarCaratulas } from './interpretarCaratula';

const FICHAS = [
  { matricula: '1234ABC', siniestro: '111', paginas: [0] },
  { matricula: '1234ABC', siniestro: '222', paginas: [1] },
  { matricula: '1234ABC', siniestro: '111', paginas: [2, 0] },
  { matricula: '9999ZZZ', siniestro: '333', paginas: [3] },
];

describe('planificarCaratulas', () => {
  it('junta las páginas por coche y siniestro, con su nombre, y salta los coches no importados', () => {
    expect(planificarCaratulas(FICHAS, { '1234ABC': 'c1' })).toEqual([
      { cocheId: 'c1', matricula: '1234ABC', siniestro: '111', nombre: 'Carátula 111.pdf', paginas: [0, 2] },
      { cocheId: 'c1', matricula: '1234ABC', siniestro: '222', nombre: 'Carátula 222.pdf', paginas: [1] },
    ]);
  });
  it('sin siniestro, el nombre lleva la matrícula', () => {
    expect(planificarCaratulas([{ matricula: '1234ABC', siniestro: '', paginas: [0] }], { '1234ABC': 'c1' })[0].nombre).toBe('Carátula 1234ABC.pdf');
  });
});

describe('caratulasSustituidas', () => {
  const doc = (id: string, tipo: 'caratula' | 'otro', siniestro?: string) => ({ id, tipo, siniestro, nombre: 'Carátula 1234ABC.pdf', mime: '', tamano: 1, fecha: '' });
  const documentos = [doc('a', 'caratula', '111'), doc('b', 'caratula', '222'), doc('c', 'otro', '111'), doc('d', 'caratula')];
  it('solo las carátulas del mismo siniestro', () => {
    expect(caratulasSustituidas(documentos, { siniestro: '111', nombre: '' }).map((d) => d.id)).toEqual(['a']);
    expect(caratulasSustituidas(documentos, { siniestro: '', nombre: 'Carátula 1234ABC.pdf' }).map((d) => d.id)).toEqual(['d']);
  });
});

describe('guardarCaratulas', () => {
  const blobs = crearAlmacenMemoria();
  let id = '';
  beforeEach(() => {
    fijarAlmacenBlobs(blobs);
    useAlmacen.setState({ talleres: [{ id: 't', nombre: 'TALLER INVENTADO', telefono: '' }], coches: [], cerrados: [] });
    id = useAlmacen.getState().guardarCoche({ tallerId: 't', siniestros: [], modelo: '', matricula: '1234ABC', taxiDiaLibre: '', fechaEntrada: '', fechaCita: '', estado: '', observaciones: '' });
  });
  afterAll(() => fijarAlmacenBlobs(null));
  const documentos = () => useAlmacen.getState().coches[0].documentos ?? [];
  const plan = () => planificarCaratulas(FICHAS, { '1234ABC': id });
  const recortar = async (_pdf: Uint8Array, paginas: number[]) => new Uint8Array(paginas);

  it('guarda las páginas de cada siniestro y al repetir sustituye sin duplicar', async () => {
    expect(await guardarCaratulas(new Uint8Array(10), plan(), recortar)).toEqual({ guardadas: 1, fallidas: 0 });
    expect(documentos().map((d) => [d.tipo, d.siniestro, d.tamano])).toEqual([['caratula', '111', 2], ['caratula', '222', 1]]);
    const antes = documentos().map((d) => d.id);
    await guardarCaratulas(new Uint8Array(10), plan(), recortar);
    expect(documentos()).toHaveLength(2);
    expect(documentos().map((d) => d.id)).not.toEqual(antes);
  });
  it('si no se puede recortar, guarda el PDF entero', async () => {
    await guardarCaratulas(new Uint8Array(10), plan(), async () => Promise.reject(new Error('cifrado')));
    expect(documentos().map((d) => d.tamano)).toEqual([10, 10]);
  });
});

describe('rellenarDesdeCaratula', () => {
  const leido = interpretarCaratulas(['EXPEDIENTE: 111', 'Fecha para peritar: 02/11/2026', 'Vehículo a Peritar: 1234-ABC', 'Taller: Taller Inventado S.L', 'Vehículo: SEAT LEON 1.6'], new Date(2026, 11, 9));
  const talleres = [{ id: 't', nombre: 'TALLER INVENTADO' }];
  const vacios: CamposCaratula = { matricula: '', modelo: '', siniestros: '', fecha: '01-12', tallerId: '', buscaTaller: '' };

  it('rellena lo vacío (la fecha puesta sola cuenta como vacía)', () => {
    const r = rellenarDesdeCaratula(vacios, leido, talleres, '01-12');
    expect(r.cambios).toEqual({ matricula: '1234ABC', modelo: 'SEAT LEON', siniestros: '111', fecha: '02-11', tallerId: 't' });
  });
  it('no pisa lo escrito', () => {
    const r = rellenarDesdeCaratula({ matricula: '1234 abc', modelo: 'IBIZA', siniestros: '5', fecha: '03-12', tallerId: 'x', buscaTaller: '' }, leido, talleres, '01-12');
    expect(r.cambios).toEqual({});
  });
  it('pone las piezas en el peritaje solo si está vacío', () => {
    const conDanos = interpretarCaratulas(['EXPEDIENTE: 111', 'Vehículo a Peritar: 1234-ABC', 'Daños declarados: CAPO (Delantera)', 'Vehículo: SEAT LEON 1.6'], new Date(2026, 11, 9));
    const r = rellenarDesdeCaratula(vacios, conDanos, talleres, '01-12');
    expect(r.cambios.peritaje?.map((p) => p.pieza)).toEqual(['CAPO']);
    expect(r.texto).toContain(' y 1 pieza al peritaje');
    expect(rellenarDesdeCaratula({ ...vacios, peritaje: [{ id: 'p', pieza: 'FARO' }] }, conDanos, talleres, '01-12').cambios.peritaje).toBeUndefined();
  });
  it('con otra matrícula no rellena nada', () => {
    expect(rellenarDesdeCaratula({ ...vacios, matricula: '9999ZZZ' }, leido, talleres, '01-12').cambios).toEqual({});
  });
});
