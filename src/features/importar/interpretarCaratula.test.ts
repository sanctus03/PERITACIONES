// Pruebas de la lectura de carátulas de peritación (texto inventado, con la misma forma que el PDF real).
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

// Carátula de taxi inventada: «Uso» en la Póliza.
function caratulaTaxi(uso: string, extra: string[] = [], contrario: string[] = [], modelo = 'TOYOTA COROLLA 1.8 HYBRID (05/2020)'): string[] {
  return [
    'EXPEDIENTE: 44444444',
    'Vehículo a Peritar: 5555-KLM(VA)',
    'Taller: Taller Taxi S.L.',
    '                                   Póliza',
    `Uso: ${uso}          Bastidor: ABC123`,
    `Vehículo: ${modelo}`,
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
  it('Uso TAXI: prefijo TAXI y el día libre queda vacío (sin licencia ni aviso)', () => {
    const r = interpretarCaratulas(caratulaTaxi('TAXI', ['Observaciones: Licencia: 15887']), REF);
    expect(r.coches[0].modelo).toBe('TAXI TOYOTA COROLLA');
    expect(r.coches[0].taxiDiaLibre).toBe('');
    expect(r.coches[0].observaciones).toBe('');
    expect(r.avisos).toEqual([]);
  });
  it('Servicio Público cuenta como taxi', () => {
    const r = interpretarCaratulas(caratulaTaxi('SERVICIO PÚBLICO', ['Nº Licencia 12340']), REF);
    expect(r.coches[0].modelo).toBe('TAXI TOYOTA COROLLA');
    expect(r.coches[0].taxiDiaLibre).toBe('');
  });
  it('VTC no es taxi', () => {
    const r = interpretarCaratulas(caratulaTaxi('ALQUILER CON CONDUCTOR VTC', ['Lic. 12345']), REF);
    expect(r.coches[0].modelo).toBe('TOYOTA COROLLA');
  });
  it('un TAXI en el Vehículo Contrario no cuenta', () => {
    const r = interpretarCaratulas(caratulaTaxi('PARTICULAR', [], ['Uso: TAXI', 'Licencia: 12345']), REF);
    expect(r.coches[0].modelo).toBe('TOYOTA COROLLA');
    expect(r.coches[0].taxiDiaLibre).toBe('');
  });
  it('no duplica el prefijo si el modelo ya empieza por TAXI', () => {
    const r = interpretarCaratulas(caratulaTaxi('TAXI', [], [], 'TAXI TOYOTA COROLLA 1.8'), REF);
    expect(r.coches[0].modelo).toBe('TAXI TOYOTA COROLLA');
  });
});

describe('texto libre que menciona al vehículo contrario', () => {
  // Póliza tras una descripción del siniestro con la frase en medio.
  function caratulaConRelato(relato: string, uso: string): string[] {
    return [
      'EXPEDIENTE: 66666666',
      'Fecha para peritar: 27/11/2026',
      'Vehículo a Peritar: 1234-ABC(VA)',
      'Taller: Taller Relato S.L.',
      relato,
      '                                   Póliza',
      'Matrícula: 1234-ABC',
      `Uso: ${uso}`,
      'Vehículo: SKODA OCTAVIA COMBI STYLE 1.5TGI 130 CV (05/2021)',
      '                        Vehículo Contrario 9999-ZZZ',
      'Vehículo: OTRO COCHE',
    ];
  }
  const RELATOS = [
    'Versión del Accidente: El vehículo contrario sale marcha atrás y golpea al asegurado.',
    'COLISION TRASERA POR PARTE DEL VEHICULO CONTRARIO.',
    'Versión: cuando el vehículo contrario en una maniobra invade el carril.',
  ];
  it.each(RELATOS)('no corta la Póliza: %s', (relato) => {
    const taxi = interpretarCaratulas(caratulaConRelato(relato, 'TAXI_CONDUCIDO_PROPIETARIO'), REF);
    expect(taxi.coches[0].modelo).toBe('TAXI SKODA OCTAVIA COMBI STYLE');
    const particular = interpretarCaratulas(caratulaConRelato(relato, 'PARTICULAR'), REF);
    expect(particular.coches[0].modelo).toBe('SKODA OCTAVIA COMBI STYLE');
  });
  it('la cabecera real sigue ignorando el «Vehículo:» que le sigue', () => {
    const r = interpretarCaratulas(
      ['EXPEDIENTE: 77777777', 'Vehículo a Peritar: 1234-ABC(VA)', 'Vehículo: SEAT IBIZA 1.0', ' Vehículo Contrario 9999-ZZZ', 'Vehículo: OTRO COCHE'],
      REF,
    );
    expect(r.coches[0].modelo).toBe('SEAT IBIZA');
  });
});

// Teléfonos del bloque del taller (números inventados).
describe('teléfonos del taller', () => {
  // Carátula mínima con un bloque de taller variable y el asegurado en la Póliza.
  const caratula = (bloque: string[]) => [
    'EXPEDIENTE: 44444444',
    'Vehículo a Peritar: 1234-ABC',
    'Taller: Taller Prueba Telefonos S.L (Calidad XYZ)',
    'Dirección: Calle Falsa 3 28700 Ciudad',
    'Reyes MADRID',
    ...bloque,
    'Precio Hora(€): 35.95 Descuento sobre el total(%): 12',
    '                                   Póliza',
    'Nombre del Asegurado: PERSONA INVENTADA                      Teléfono:645000009',
  ];
  const telefono = (lineas: string[]) => interpretarCaratulas(lineas, REF).talleres[0].telefono;

  it('coge Teléfono y Tef. VideoPerit en la misma línea', () => {
    expect(telefono(caratula(['Teléfono: 600000001 Tef. VideoPerit: 600000002']))).toBe('600000001 / 600000002');
  });
  it('el mismo número dos veces es uno solo', () => {
    expect(telefono(caratula(['Teléfono: 600000001 Tef. VideoPerit: 600000001']))).toBe('600000001');
  });
  it('Teléfono vacío, números en la línea siguiente y VideoPerit después', () => {
    expect(telefono(caratula(['Teléfono:', '600000001//600000002', 'Tef. VideoPerit: 600000003']))).toBe('600000001 / 600000002 / 600000003');
  });
  it('acepta «Telf. videoperit» y números con espacios', () => {
    expect(telefono(caratula(['TELÉFONO: 600 000 001 telf. videoperit: 600000002']))).toBe('600 000 001 / 600000002');
  });
  it('nunca toma el del asegurado ni el precio hora', () => {
    const t = telefono(caratula(['Teléfono: 600000001']));
    expect(t).toBe('600000001');
    expect(t).not.toContain('645000009');
  });
  it('sigue cogiendo el de la línea de Dirección', () => {
    expect(telefono(caratula(['Dirección: Calle 1           Teléfono: 600000001          Tef. VideoPerit: 600000002']))).toBe('600000001 / 600000002');
  });
});

describe('páginas de cada carátula', () => {
  // Una página con estas líneas.
  const pagina = (textos: string[]): PaginaPdf => textos.map((texto, i) => ({ y: 800 - i * 10, trozos: [{ texto: texto.trim(), x: 10, ancho: 400 }] }));
  const paginasDe = (paginas: PaginaPdf[]) => interpretarPaginasPdf(paginas, REF).paginasCaratula;

  it('una carátula por página, con su matrícula y su siniestro', () => {
    expect(paginasDe([pagina(CARATULA_1), pagina(CARATULA_2), pagina(CARATULA_3)])).toEqual([
      { matricula: '1234ABC', siniestro: '11111111', paginas: [0] },
      { matricula: 'M1234AB', siniestro: '33333333', paginas: [1] },
      { matricula: '1234ABC', siniestro: '44444444', paginas: [2] },
    ]);
  });
  it('una carátula puede ocupar varias páginas (y una hoja que repite el expediente es suya)', () => {
    const fichas = paginasDe([pagina(CARATULA_1), pagina(['Fotos del siniestro']), pagina(['EXPEDIENTE: 11111111', 'Anexo']), pagina(CARATULA_2)]);
    const primera = [...new Set(fichas!.filter((f) => f.siniestro === '11111111').flatMap((f) => f.paginas))].sort();
    expect(primera).toEqual([0, 1, 2]);
    expect(fichas!.find((f) => f.siniestro === '33333333')?.paginas).toEqual([3]);
  });
  it('una página con trozos de dos carátulas es de las dos', () => {
    expect(paginasDe([pagina([...CARATULA_1, ...CARATULA_2])])?.map((f) => f.paginas)).toEqual([[0], [0]]);
  });
  it('el encabezado sobre «EXPEDIENTE:» no mete la página en la carátula anterior', () => {
    const fichas = paginasDe([pagina(CARATULA_1), pagina(['ASEGURADORA INVENTADA', ...CARATULA_2])]);
    expect(fichas?.map((f) => f.paginas)).toEqual([[0], [1]]);
  });
  it('sin saber las páginas no se devuelven', () => {
    expect(interpretarCaratulas(CARATULA_1, REF).paginasCaratula).toBeUndefined();
  });
});
