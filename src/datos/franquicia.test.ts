// Pruebas de la franquicia. Los textos son INVENTADOS, con el formato de las carátulas.
import { useAlmacen } from './almacen';
import { aplicarLectura, leerFranquicia, textoFranquicia } from './franquicia';
import { crearCopia, leerCopia } from './copia';
import { franquiciaDeLineas } from '@/features/importar/franquiciaPdf';
import { interpretarCaratulas } from '@/features/importar/interpretarCaratula';

const cobertura = 'Póliza:111111   Cobertura: Todo riesgo con franquicia (300 EUR)   Cafic:A';

describe('leerFranquicia', () => {
  it('lee el importe de la cobertura', () => {
    expect(leerFranquicia(`${cobertura}\nFranquicias: Daños materiales: 300€`)).toEqual({ franquicia: 300, aceptada: false, noAplica: false });
  });

  it('lee la cobertura partida en dos líneas', () => {
    expect(leerFranquicia('Póliza:1   Cobertura: Todo riesgo con   Situación:Abierto   Cafic:C\nfranquicia (180 EUR)').franquicia).toBe(180);
  });

  it('usa la línea «Franquicias:» y entiende los miles', () => {
    expect(leerFranquicia('Franquicias: Daños materiales: 1.200€').franquicia).toBe(1200);
  });

  it('sin franquicia', () => {
    expect(leerFranquicia('Cobertura: Todo riesgo sin franquicia   Cafic:D\nFranquicias:').franquicia).toBe('sin');
  });

  it('sin datos no inventa nada', () => {
    expect(leerFranquicia('Cobertura: Terceros ampliado\nFranquicias:\nANA dice: ampliación daños')).toEqual({ aceptada: false, noAplica: false });
  });

  it('«reclamación aceptada» es franquicia aceptada, firme quien firme (santiago, 23-12)', () => {
    expect(leerFranquicia('Cobertura: Terceros\nFranquicias:\nXYZ dice: reclamación aceptada. peritar con compromiso')).toEqual({ aceptada: true, noAplica: false });
    expect(leerFranquicia('ABC 283 Aceptamos reclamación de franquicia').aceptada).toBe(true);
  });

  it.each(['FQ ACEPTADA', 'Franquicia aceptada', 'ACEPTA FRANQUICIA', 'aceptada la franquicia', 'El asegurado acepta la franquícia', 'FQ\nACEPTADA'])('aceptada: %s', (frase) => {
    expect(leerFranquicia(`Observaciones: PEPE dice: ${frase}`).aceptada).toBe(true);
  });

  it.each([
    'PEND. ACEPTAR FRANQUICIA',
    'Pendiente de aceptar la reclamación de franquicia',
    'pendiente de que sea aceptada la franquicia',
    'NO ACEPTA FRANQUICIA',
    'Confirmar si acepta franquicia',
    '¿Franquicia aceptada?',
    'Peritar franquicia con compromiso',
  ])('no aceptada: %s', (frase) => {
    expect(leerFranquicia(`PEPE dice: ${frase}`).aceptada).toBe(false);
  });

  it('«reclamación aceptada … no aplicar franquicia»: aceptada y además no se aplica', () => {
    expect(leerFranquicia('PEPE dice: Reclamación aceptada 01/01/26. Peritar. No aplicar franquicia.')).toEqual({ aceptada: true, noAplica: true });
  });
});

describe('aplicarLectura', () => {
  it('nunca desmarca una aceptada', () => {
    const r = aplicarLectura({ franquicia: 300, franquiciaAceptada: true }, { franquicia: 300, aceptada: false, noAplica: false });
    expect(r).toEqual({ coche: { franquicia: 300, franquiciaAceptada: true }, cambiado: false });
  });

  it('cambia el importe y avisa', () => {
    const r = aplicarLectura({ franquicia: 120 as const }, { franquicia: 300, aceptada: true, noAplica: false });
    expect(r.cambiado).toBe(true);
    expect(textoFranquicia(r.coche)).toBe('300 € aceptada');
  });
});

describe('carátulas', () => {
  const caratula = (expediente: string, matricula: string, fq: string, observacion: string) => [
    `EXPEDIENTE: ${expediente}`,
    `Vehículo a Peritar: ${matricula}`,
    'Taller: TALLER INVENTADO',
    `Observaciones: PEPE dice: ${observacion}`,
    `Póliza:1   Cobertura: Todo riesgo ${fq}`,
  ];
  const lineas = [...caratula('111', '1111-BBB', 'con franquicia (300 EUR)', 'FQ ACEPTADA'), ...caratula('222', '2222-CCC', 'sin franquicia', 'Km 10')];

  it('al importar, cada coche lleva la suya', () => {
    const { coches } = interpretarCaratulas(lineas, new Date(2026, 11, 1));
    expect(coches.map(textoFranquicia)).toEqual(['300 € aceptada', 'sin franquicia']);
  });

  it('al adjuntar, solo cuentan las carátulas del coche', () => {
    expect(franquiciaDeLineas(lineas, { matricula: '2222CCC', siniestros: [] })?.franquicia).toBe('sin');
    expect(franquiciaDeLineas(lineas, { matricula: '', siniestros: ['111'] })?.aceptada).toBe(true);
    expect(franquiciaDeLineas(lineas, { matricula: '9999ZZZ', siniestros: [] })).toBeNull();
  });

  it('importar sobre un coche que ya estaba la completa, y la copia la conserva', () => {
    const leido = interpretarCaratulas(lineas, new Date(2026, 11, 1));
    useAlmacen.setState({ talleres: [], coches: [], cerrados: [] });
    useAlmacen.getState().importar({ talleres: leido.talleres, coches: leido.coches.map(({ franquicia: _f, franquiciaAceptada: _a, ...c }) => c) }, 'añadir');
    const r = useAlmacen.getState().importar({ talleres: leido.talleres, coches: leido.coches }, 'añadir');
    expect(r.franquiciasActualizadas).toBe(2);
    const { talleres, coches } = useAlmacen.getState();
    expect(leerCopia(crearCopia({ talleres, coches })).coches.map(textoFranquicia)).toEqual(['300 € aceptada', 'sin franquicia']);
  });

  it('el botón «FQ» alterna y se puede deshacer', () => {
    const id = useAlmacen.getState().coches[0].id;
    const antes = useAlmacen.getState().alternarFranquicia(id)!;
    expect(useAlmacen.getState().coches[0].franquiciaAceptada).toBeUndefined();
    useAlmacen.getState().ponerFranquicia(id, antes);
    expect(useAlmacen.getState().coches[0].franquiciaAceptada).toBe(true);
  });
});
