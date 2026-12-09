// Pruebas de la lectura de carátulas de peritación (texto inventado, con la misma forma que el PDF real).
import { diaLibreTaxiPorLicencia } from '@/datos/calculos';
import { esCaratula, interpretarCaratulas, textoDeLinea } from './interpretarCaratula';
import { interpretarPaginasPdf, type PaginaPdf } from './interpretarPdf';

// Referencia fija.
const REF = new Date(2026, 11, 9);

// Carátula 1: matrícula en «Vehículo a Peritar» con «(VA)», y un vehículo contrario que se ignora.
const CARATULA_1 = [
  '                        EXPEDIENTE: 11111111',
  '            Fecha para peritar: 27/11/2026 (VIDEOPERITABLE)',
  '                  Peritación',
  'Encargo: 222222222      Compromiso: Con compromiso      Vehículo a Peritar: 1234-ABC(VA)',
  'Perito: PERSONA INVENTADA UNO',
  'Taller: Taller Ejemplo Norte S.L (Calidad XYZ)',
  'Dirección: Calle Falsa 1 28000 Ciudad           Teléfono: 600111222          Tef. VideoPerit: 600111222',
  'F. siniestro: 21/10/2026      F. recepción: 23/10/2026      F. Cierre:',
  '                                   Póliza',
  'Matrícula: 1234-ABC',
  'Nombre del Asegurado: PERSONA INVENTADA DOS                      Teléfono:699888777',
  'Vehículo: SEAT LEON STYLE 1.6 TDI 115 S/S 5p (11/2016) 116cv',
  '                        Vehículo Contrario 9999-ZZZ',
  'Matrícula: 9999-ZZZ           Modelo:                  Color:',
  'Daños Vehículo:   DESCONOCIDOS (Varios Carrocería)',
];

// Carátula 2: matrícula solo en la Póliza, antigua con provincia.
const CARATULA_2 = [
  'EXPEDIENTE: 33333333',
  'F. recepción: 05/11/2026',
  'Peritación',
  'Taller: Otro Taller de Prueba S.A.',
  'Dirección: Calle Inventada 2           Teléfono: 611 222 333',
  'Matrícula: M-1234-AB',
  'Vehículo: FORD FOCUS TITANIUM 1.5 (03/2019)',
  'Vehículo Contrario 8888-YYY',
  'Matrícula: 8888-YYY',
];

// Carátula 3: el mismo coche que la 1 (otro siniestro, fecha más antigua).
const CARATULA_3 = [
  'EXPEDIENTE: 44444444',
  'Fecha para peritar: 02/11/2026',
  'Vehículo a Peritar: 1234-ABC(VA)',
  'Taller: Taller Ejemplo Norte S.L (Calidad XYZ)',
];

describe('interpretarCaratulas', () => {
  it('lee siniestro, matrícula, modelo, fecha, taller y su teléfono', () => {
    const r = interpretarCaratulas(CARATULA_1, REF);
    expect(r.caratulas).toBe(1);
    expect(r.talleres).toHaveLength(1);
    expect(r.talleres[0]).toMatchObject({ nombre: 'TALLER EJEMPLO NORTE', telefono: '600111222' });
    expect(r.coches).toHaveLength(1);
    expect(r.coches[0]).toMatchObject({ siniestros: ['11111111'], matricula: '1234ABC', modelo: 'SEAT LEON STYLE', fechaEntrada: '2026-11-27', observaciones: '', tallerId: r.talleres[0].id });
  });
  it('ignora el teléfono del asegurado y el vehículo contrario', () => {
    const r = interpretarCaratulas(CARATULA_1, REF);
    expect(r.talleres[0].telefono).not.toBe('699888777');
    expect(r.coches.map((c) => c.matricula)).not.toContain('9999ZZZ');
  });
  it('usa la matrícula de la Póliza y la fecha de recepción si faltan las otras', () => {
    const r = interpretarCaratulas(CARATULA_2, REF);
    expect(r.coches[0]).toMatchObject({ matricula: 'M1234AB', modelo: 'FORD FOCUS TITANIUM', fechaEntrada: '2026-11-05' });
    expect(r.talleres[0]).toMatchObject({ nombre: 'OTRO TALLER DE PRUEBA', telefono: '611 222 333' });
  });
  it('separa varias carátulas y junta el mismo coche (siniestros y fecha más antigua)', () => {
    const r = interpretarCaratulas([...CARATULA_1, ...CARATULA_2, ...CARATULA_3], REF);
    expect(r.caratulas).toBe(3);
    expect(r.coches).toHaveLength(2);
    expect(r.talleres).toHaveLength(2);
    const primero = r.coches.find((c) => c.matricula === '1234ABC')!;
    expect(primero.siniestros).toEqual(['11111111', '44444444']);
    expect(primero.fechaEntrada).toBe('2026-11-02');
    expect(r.coches.find((c) => c.matricula === 'M1234AB')?.siniestros).toEqual(['33333333']);
  });
  it('avisa de una carátula sin matrícula (aunque haya vehículo contrario)', () => {
    const r = interpretarCaratulas(['EXPEDIENTE: 55555555', 'Peritación', 'Taller: Taller X', 'Vehículo Contrario 7777-XXX', 'Matrícula: 7777-XXX'], REF);
    expect(r.coches).toHaveLength(0);
    expect(r.avisos).toEqual(['Carátula sin matrícula (expediente 55555555)']);
  });
});

describe('detección y PDF', () => {
  it('reconoce el formato y no confunde otras tablas', () => {
    expect(esCaratula(CARATULA_1)).toBe(true);
    expect(esCaratula(['MODELO MATRICULA', 'SEAT 1234ABC'])).toBe(false);
  });
  it('textoDeLinea marca con huecos las columnas separadas', () => {
    expect(textoDeLinea([{ texto: 'Taller:', x: 10, ancho: 30 }, { texto: 'Uno', x: 44, ancho: 20 }, { texto: 'Teléfono: 600', x: 200, ancho: 60 }])).toBe('Taller: Uno   Teléfono: 600');
  });
  it('interpretarPaginasPdf usa las carátulas antes que la tabla', () => {
    const pagina: PaginaPdf = CARATULA_1.map((texto, i) => ({ y: 800 - i * 10, trozos: [{ texto: texto.trim(), x: 10, ancho: 400 }] }));
    const r = interpretarPaginasPdf([pagina], REF);
    expect(r.caratulas).toBe(1);
    expect(r.coches[0].matricula).toBe('1234ABC');
  });
});

// Carátula de taxi inventada: «Uso» en la Póliza y la licencia en las observaciones.
function caratulaTaxi(uso: string, extra: string[] = [], contrario: string[] = []): string[] {
  return [
    'EXPEDIENTE: 44444444',
    'Vehículo a Peritar: 5555-KLM(VA)',
    'Taller: Taller Taxi S.L.',
    '                                   Póliza',
    `Uso: ${uso}          Bastidor: ABC123`,
    'Vehículo: TOYOTA COROLLA 1.8 HYBRID (05/2020)',
    ...extra,
    '                        Vehículo Contrario 9999-ZZZ',
    'Matrícula: 9999-ZZZ',
    ...contrario,
  ];
}

describe('taxi en la carátula', () => {
  it('Uso PARTICULAR no es taxi', () => {
    const r = interpretarCaratulas(caratulaTaxi('PARTICULAR', ['Licencia: 15887']), REF);
    expect(r.coches[0].modelo).toBe('TOYOTA COROLLA');
    expect(r.coches[0].taxiDiaLibre).toBe('');
  });
  it('Uso TAXI con licencia 15887: prefijo TAXI y LUNES', () => {
    const r = interpretarCaratulas(caratulaTaxi('TAXI', ['Observaciones: Licencia: 15887']), REF);
    expect(r.coches[0].modelo).toBe('TAXI TOYOTA COROLLA');
    expect(r.coches[0].taxiDiaLibre).toBe('LUNES');
    expect(r.coches[0].observaciones).toBe('Licencia 15887');
  });
  it('licencia acabada en 0 → MARTES; Servicio Público cuenta', () => {
    const r = interpretarCaratulas(caratulaTaxi('SERVICIO PÚBLICO', ['Nº Licencia 12340']), REF);
    expect(r.coches[0].taxiDiaLibre).toBe('MARTES');
  });
  it('VTC no es taxi', () => {
    const r = interpretarCaratulas(caratulaTaxi('ALQUILER CON CONDUCTOR VTC', ['Lic. 12345']), REF);
    expect(r.coches[0].modelo).toBe('TOYOTA COROLLA');
  });
  it('taxi sin licencia: aviso y día libre vacío', () => {
    const r = interpretarCaratulas(caratulaTaxi('AUTOTAXI'), REF);
    expect(r.coches[0].modelo).toBe('TAXI TOYOTA COROLLA');
    expect(r.coches[0].taxiDiaLibre).toBe('');
    expect(r.avisos).toContain('Taxi sin nº de licencia (expediente 44444444): pon el día libre a mano');
  });
  it('un TAXI en el Vehículo Contrario no cuenta', () => {
    const r = interpretarCaratulas(caratulaTaxi('PARTICULAR', [], ['Uso: TAXI', 'Licencia: 12345']), REF);
    expect(r.coches[0].modelo).toBe('TOYOTA COROLLA');
    expect(r.coches[0].taxiDiaLibre).toBe('');
  });
  it('diaLibreTaxiPorLicencia: todas las cifras', () => {
    const esperado = ['MARTES', 'MIÉRCOLES', 'MIÉRCOLES', 'JUEVES', 'JUEVES', 'VIERNES', 'VIERNES', 'LUNES', 'LUNES', 'MARTES'];
    esperado.forEach((dia, d) => expect(diaLibreTaxiPorLicencia(`1234${d}`)).toBe(dia));
    expect(diaLibreTaxiPorLicencia('sin cifras')).toBe('');
  });
});
