// Pruebas de los cálculos (fechas, avisos, orden y búsqueda). Siempre con fecha de referencia explícita.
import {
  agruparPorTaller,
  avisoCoche,
  calcularTotales,
  diasDesdeBase,
  diasDesdeEntrada,
  fechaBase,
  leerFechaCita,
  textoDiasBase,
  emparejarTaller,
  extraerSiniestrosDeObservaciones,
  filtrarPorAviso,
  leerFechaEscrita,
  leerSiniestros,
  limpiarMatricula,
  normalizar,
  ordenarCoches,
  leerOrdenGuardado,
  leerVistaGuardada,
  ORDEN_INICIAL,
  textoDiasExactos,
  unirSiniestros,
  cocheCoincide,
  cochesConAviso,
  agruparPorDias,
  ordenarCerrados,
  palabrasDeTaller,
} from './calculos';
import type { Coche, Taller } from './tipos';

// Referencia fija: 9 de diciembre de 2026.
const REF = new Date(2026, 11, 9);

// Crea un coche de prueba.
function coche(id: string, tallerId: string, extra: Partial<Coche> = {}): Coche {
  return { id, tallerId, siniestros: [], modelo: 'SEAT IBIZA', matricula: '1111AAA', taxiDiaLibre: '', fechaEntrada: '', fechaCita: '', estado: '', observaciones: '', creado: '', ...extra };
}

const talleres: Taller[] = [
  { id: 'b', nombre: 'ÁLAMO', telefono: '600 111 222' },
  { id: 'a', nombre: 'BRASINCA', telefono: '' },
  { id: 'c', nombre: 'ZETA', telefono: '' },
];

describe('texto', () => {
  it('normalizar quita acentos y pasa a mayúsculas', () => {
    expect(normalizar('  álamo ñu ')).toBe('ALAMO NU');
    expect(normalizar(null)).toBe('');
  });
  it('limpiarMatricula quita espacios y guiones', () => {
    expect(limpiarMatricula('7318 hrm')).toBe('7318HRM');
    expect(limpiarMatricula('1234-bcd')).toBe('1234BCD');
  });
});

describe('leerFechaEscrita', () => {
  it('entiende el año según la referencia', () => {
    expect(leerFechaEscrita('04-12', REF)).toBe('2026-12-04');
    expect(leerFechaEscrita('15-01', REF)).toBe('2026-01-15');
    expect(leerFechaEscrita('20-02', new Date(2026, 0, 10))).toBe('2026-02-20');
  });
  it('rechaza lo imposible y acepta vacío', () => {
    expect(leerFechaEscrita('31-02', REF)).toBeNull();
    expect(leerFechaEscrita('', REF)).toBe('');
    expect(leerFechaEscrita('abc', REF)).toBeNull();
  });
});

describe('avisos', () => {
  it('cuenta los días desde la entrada', () => {
    expect(diasDesdeEntrada({ fechaEntrada: '2026-12-04' }, REF)).toBe(5);
    expect(diasDesdeEntrada({ fechaEntrada: '' }, REF)).toBeNull();
  });
  it('respeta los límites de semana y mes', () => {
    expect(avisoCoche({ fechaEntrada: '2026-12-03' }, REF)).toBeNull(); // 6 días.
    expect(avisoCoche({ fechaEntrada: '2026-12-02' }, REF)).toBe('semana'); // 7 días.
    expect(avisoCoche({ fechaEntrada: '2026-11-09' }, REF)).toBe('mes'); // Un mes exacto.
    expect(avisoCoche({ fechaEntrada: '2026-11-10' }, REF)).toBe('quincena'); // 29 días: aún no llega al mes.
    expect(avisoCoche({ fechaEntrada: '' }, REF)).toBe('sin-fecha');
  });
});

describe('ordenarCoches', () => {
  // Talleres: ÁLAMO (b), BRASINCA (a, en excedencia), ZETA (c).
  const tal: Taller[] = [talleres[0], { ...talleres[1], excedencia: true }, talleres[2]];
  const ids = (l: Coche[]) => l.map((c) => c.id);
  const lista = [
    coche('1', 'a', { fechaEntrada: '2026-12-05', modelo: 'Óscar B', matricula: '2222BBB', siniestros: ['300'], taxiDiaLibre: 'LUNES' }),
    coche('2', 'b', { fechaEntrada: '', modelo: 'Ñu', matricula: '', siniestros: [], pendienteTaller: true }),
    coche('3', 'b', { fechaEntrada: '2026-12-01', modelo: 'Abeja', matricula: '1111AAA', siniestros: ['25-10'], fechaCita: 'LUNES 04-12' }),
    coche('4', 'c', { fechaEntrada: '2026-11-20', modelo: 'ñandú', matricula: '3333CCC', siniestros: ['100'], fechaCita: 'PENDIENTE' }),
  ];
  it('por taller A–Z sin acentos, desempatando por entrada (sin fecha al final)', () => {
    expect(ids(ordenarCoches(lista, tal, 'taller', 'asc', REF))).toEqual(['3', '2', '1', '4']);
    // Descendente invierte los talleres, pero dentro de cada uno sigue por entrada.
    expect(ids(ordenarCoches(lista, tal, 'taller', 'desc', REF))).toEqual(['4', '1', '3', '2']);
  });
  it('por modelo sin acentos (Ñ después de la N, Ó con la O)', () => {
    expect(ids(ordenarCoches(lista, tal, 'modelo', 'asc', REF))).toEqual(['3', '4', '2', '1']);
    expect(ids(ordenarCoches(lista, tal, 'modelo', 'desc', REF))).toEqual(['1', '2', '4', '3']);
  });
  it('por matrícula: la vacía va siempre al final', () => {
    expect(ids(ordenarCoches(lista, tal, 'matricula', 'asc', REF))).toEqual(['3', '1', '4', '2']);
    expect(ids(ordenarCoches(lista, tal, 'matricula', 'desc', REF))).toEqual(['4', '1', '3', '2']);
  });
  it('por entrada: sin fecha al final en los dos sentidos', () => {
    expect(ids(ordenarCoches(lista, tal, 'entrada', 'asc', REF))).toEqual(['4', '3', '1', '2']);
    expect(ids(ordenarCoches(lista, tal, 'entrada', 'desc', REF))).toEqual(['1', '3', '4', '2']);
  });
  it('por cita: lee la fecha escrita y deja al final las que no tienen fecha legible', () => {
    expect(ids(ordenarCoches(lista, tal, 'cita', 'asc', REF))).toEqual(['3', '2', '1', '4']);
    expect(ids(ordenarCoches(lista, tal, 'cita', 'desc', REF))).toEqual(['3', '2', '1', '4']);
  });
  it('por siniestro: número del primer siniestro, sin siniestro al final', () => {
    expect(ids(ordenarCoches(lista, tal, 'siniestro', 'asc', REF))).toEqual(['4', '1', '3', '2']);
    expect(ids(ordenarCoches(lista, tal, 'siniestro', 'desc', REF))).toEqual(['3', '1', '4', '2']);
  });
  it('por taxi día libre: vacíos al final', () => {
    expect(ids(ordenarCoches(lista, tal, 'taxi', 'asc', REF))[0]).toBe('1');
    expect(ids(ordenarCoches(lista, tal, 'taxi', 'desc', REF))[0]).toBe('1');
  });
  it('por aviso: días contados; la excedencia y los sin fecha al final', () => {
    // 3: cita 04-12 (5 días); 4: entrada 20-11 (19 días); 1 está en excedencia (taller a); 2 sin fecha.
    expect(ids(ordenarCoches(lista, tal, 'aviso', 'asc', REF))).toEqual(['3', '4', '2', '1']);
    expect(ids(ordenarCoches(lista, tal, 'aviso', 'desc', REF))).toEqual(['4', '3', '2', '1']);
  });
  it('por marca: los marcados primero', () => {
    expect(ids(ordenarCoches(lista, tal, 'marca', 'asc', REF))[0]).toBe('2');
  });
  it('no cambia la lista original', () => {
    const copia = ids(lista);
    ordenarCoches(lista, tal, 'modelo', 'desc', REF);
    expect(ids(lista)).toEqual(copia);
  });
});

describe('agruparPorTaller', () => {
  const lista = [
    coche('1', 'a', { fechaEntrada: '2026-12-05', modelo: 'B' }),
    coche('2', 'a', { fechaEntrada: '', modelo: 'A' }),
    coche('3', 'a', { fechaEntrada: '2026-12-01', modelo: 'C' }),
    coche('4', 'b', { matricula: '7318HRM' }),
    coche('5', 'zz', { fechaEntrada: '2026-12-02' }), // Taller que ya no existe.
  ];
  it('ordena talleres A-Z sin acentos y coches por entrada, sin fecha al final', () => {
    const grupos = agruparPorTaller(talleres, lista, '', false);
    expect(grupos.map((g) => g.taller.nombre)).toEqual(['ÁLAMO', 'BRASINCA', '(SIN TALLER)']);
    expect(grupos[1].coches.map((c) => c.id)).toEqual(['3', '1', '2']);
    expect(grupos[2].coches.map((c) => c.id)).toEqual(['5']);
  });
  it('muestra los talleres vacíos si se pide', () => {
    expect(agruparPorTaller(talleres, lista, '', true).map((g) => g.taller.id)).toEqual(['b', 'a', 'c', '']);
    expect(agruparPorTaller(talleres, lista, '', false).map((g) => g.taller.id)).not.toContain('c');
  });
  it('busca por matrícula y por nombre de taller', () => {
    expect(agruparPorTaller(talleres, lista, '7318 hrm', false).map((g) => g.taller.id)).toEqual(['b']);
    const porNombre = agruparPorTaller(talleres, lista, 'zeta', true);
    expect(porNombre.map((g) => g.taller.id)).toEqual(['c']);
  });
  it('la excedencia no cambia la agrupación ni el orden', () => {
    const tal = talleres.map((t) => (t.id === 'a' ? { ...t, excedencia: true } : t));
    const grupos = agruparPorTaller(tal, lista, '', false);
    expect(grupos.map((g) => g.taller.id)).toEqual(['b', 'a', '']);
    expect(grupos[1].taller.excedencia).toBe(true);
    expect(grupos[1].coches.map((c) => c.id)).toEqual(['3', '1', '2']);
  });
});

describe('leerVistaGuardada', () => {
  it('«taller» abre Por taller; lo demás, la tabla de coches', () => {
    expect(leerVistaGuardada('{"vista":"taller","ocultarVacios":true}')).toEqual({ vista: 'taller', ocultarVacios: true });
    expect(leerVistaGuardada('{"vista":"fecha"}')).toEqual({ vista: 'coches', ocultarVacios: false });
    expect(leerVistaGuardada('{"vista":"coches","orden":{"columna":"modelo","sentido":"desc"}}')).toEqual({ vista: 'coches', ocultarVacios: false });
    expect(leerVistaGuardada(null)).toEqual({ vista: 'coches', ocultarVacios: false });
    expect(leerVistaGuardada('no es json')).toEqual({ vista: 'coches', ocultarVacios: false });
  });
});

describe('leerOrdenGuardado', () => {
  it('migra las vistas antiguas y no falla con datos raros', () => {
    expect(leerOrdenGuardado(null)).toEqual(ORDEN_INICIAL);
    expect(leerOrdenGuardado('{"vista":"taller","ocultarVacios":true}')).toEqual(ORDEN_INICIAL);
    expect(leerOrdenGuardado('{"vista":"fecha"}')).toEqual({ columna: 'entrada', sentido: 'asc' });
    expect(leerOrdenGuardado('no es json')).toEqual(ORDEN_INICIAL);
    expect(leerOrdenGuardado('{"orden":{"columna":"modelo","sentido":"desc"}}')).toEqual({ columna: 'modelo', sentido: 'desc' });
    expect(leerOrdenGuardado('{"orden":{"columna":"zzz","sentido":"desc"}}')).toEqual(ORDEN_INICIAL);
  });
});

// Coches de prueba con un aviso de cada tipo (referencia: 9-12-2026).
const VARIOS: Coche[] = [
  coche('a', 't1', { fechaEntrada: '2026-12-08' }), // Sin aviso.
  coche('b', 't1', { fechaEntrada: '2026-12-01' }), // 8 días: semana.
  coche('c', 't2', { fechaEntrada: '2026-11-05' }), // Más de un mes.
  coche('d', 't2', { fechaEntrada: '2026-12-02' }), // 7 días: semana.
  coche('e', 't3', { fechaEntrada: '' }), // Sin fecha.
];

describe('calcularTotales', () => {
  it('cuenta coches, avisos y talleres con coches', () => {
    expect(calcularTotales(VARIOS, REF)).toEqual({ coches: 5, semana: 2, quincena: 0, mes: 1, sinFecha: 1, esperaTaller: 0, talleres: 3 });
  });
  it('sin coches todo es cero', () => {
    expect(calcularTotales([], REF)).toEqual({ coches: 0, semana: 0, quincena: 0, mes: 0, sinFecha: 0, esperaTaller: 0, talleres: 0 });
  });
});

describe('filtro «taller» (espera confirmación)', () => {
  it('deja solo los marcados y los cuenta en los totales', () => {
    const marcados = VARIOS.map((c, i) => (i === 0 || i === 2 ? { ...c, pendienteTaller: true } : c));
    expect(filtrarPorAviso(marcados, 'taller', REF).map((c) => c.id)).toEqual([marcados[0].id, marcados[2].id]);
    expect(calcularTotales(marcados, REF).esperaTaller).toBe(2);
  });
});

describe('filtrarPorAviso', () => {
  it('sin filtro devuelve todos', () => {
    expect(filtrarPorAviso(VARIOS, null, REF)).toHaveLength(5);
  });
  it('semana deja solo los de 1 semana', () => {
    expect(filtrarPorAviso(VARIOS, 'semana', REF).map((c) => c.id)).toEqual(['b', 'd']);
  });
  it('mes deja solo los de 1 mes', () => {
    expect(filtrarPorAviso(VARIOS, 'mes', REF).map((c) => c.id)).toEqual(['c']);
  });
  it('se combina con la búsqueda', () => {
    const talleres: Taller[] = [{ id: 't1', nombre: 'TALLER UNO', telefono: '' }, { id: 't2', nombre: 'TALLER DOS', telefono: '' }];
    const filtrados = filtrarPorAviso(VARIOS, 'semana', REF);
    expect(filtrados.filter((c) => cocheCoincide(c, talleres.find((t) => t.id === c.tallerId), 'DOS')).map((c) => c.id)).toEqual(['d']);
  });
});

describe('aviso a los 14 días', () => {
  // Referencia: 9-12-2026.
  const lista = [
    coche('6', 't1', { fechaEntrada: '2026-12-03' }),
    coche('7', 't1', { fechaEntrada: '2026-12-02' }),
    coche('13', 't1', { fechaEntrada: '2026-11-26' }),
    coche('14', 't1', { fechaEntrada: '2026-11-25' }),
    coche('casi-mes', 't1', { fechaEntrada: '2026-11-10' }),
    coche('mes', 't1', { fechaEntrada: '2026-11-09' }),
    coche('cita', 't1', { fechaEntrada: '2026-10-01', fechaCita: '25-11' }),
  ];

  it('respeta los límites de 6, 7, 13 y 14 días y de 1 mes, también desde la cita', () => {
    expect(lista.map((c) => avisoCoche(c, REF))).toEqual([null, 'semana', 'semana', 'quincena', 'quincena', 'mes', 'quincena']);
  });
  it('en excedencia no hay aviso', () => {
    expect(avisoCoche(lista[3], REF, true)).toBeNull();
    expect(calcularTotales(lista, REF, new Set(['t1'])).quincena).toBe(0);
  });
  it('totales y filtro: cada tramo cuenta solo lo suyo', () => {
    expect(calcularTotales(lista, REF)).toMatchObject({ semana: 2, quincena: 3, mes: 1 });
    expect(filtrarPorAviso(lista, 'quincena', REF).map((c) => c.id)).toEqual(['14', 'casi-mes', 'cita']);
    expect(filtrarPorAviso(lista, 'semana', REF).map((c) => c.id)).toEqual(['7', '13']);
  });
});

describe('cochesConAviso', () => {
  // Referencia: 9-12-2026.
  const conExcedencia: Taller[] = [...talleres, { id: 'x', nombre: 'PARADO', telefono: '', excedencia: true }];
  const lista = [
    coche('semana', 'a', { fechaEntrada: '2026-11-30' }),
    coche('q14', 'a', { fechaEntrada: '2026-11-25' }),
    coche('q20', 'b', { fechaEntrada: '2026-11-19' }),
    coche('m40', 'a', { fechaEntrada: '2026-10-30' }),
    coche('m90', 'c', { fechaEntrada: '2026-09-10' }),
    coche('cita-futura', 'a', { fechaEntrada: '2026-10-01', fechaCita: '20-12' }),
    coche('cita-pasada', 'a', { fechaEntrada: '2026-10-01', fechaCita: '23-11' }),
    coche('excedencia', 'x', { fechaEntrada: '2026-09-01' }),
    coche('sin-fecha', 'a'),
    coche('marcado', 'a', { fechaEntrada: '2026-11-24', pendienteTaller: true }),
  ];

  it('reparte en los tres niveles, cada coche en uno solo, de más a menos días y desde la cita si la hay', () => {
    const { mes, quincena, semana } = cochesConAviso(lista, conExcedencia, REF);
    expect(mes.map((c) => c.id)).toEqual(['m90', 'm40']);
    expect(quincena.map((c) => c.id)).toEqual(['q20', 'cita-pasada', 'marcado', 'q14']);
    expect(semana.map((c) => c.id)).toEqual(['semana']);
  });
  it('respeta los límites de 6, 7, 13 y 14 días y de 1 mes', () => {
    const limites = [
      coche('6', 'a', { fechaEntrada: '2026-12-03' }),
      coche('7', 'a', { fechaEntrada: '2026-12-02' }),
      coche('13', 'a', { fechaEntrada: '2026-11-26' }),
      coche('14', 'a', { fechaEntrada: '2026-11-25' }),
      coche('casi-mes', 'a', { fechaEntrada: '2026-11-10' }),
      coche('mes', 'a', { fechaEntrada: '2026-11-09' }),
    ];
    const { mes, quincena, semana } = cochesConAviso(limites, conExcedencia, REF);
    expect(mes.map((c) => c.id)).toEqual(['mes']);
    expect(quincena.map((c) => c.id)).toEqual(['casi-mes', '14']);
    expect(semana.map((c) => c.id)).toEqual(['13', '7']);
    // El número del selector es la suma de los tres niveles.
    const totales = calcularTotales(limites, REF);
    expect(totales.mes + totales.quincena + totales.semana).toBe(mes.length + quincena.length + semana.length);
  });
  it('sin coches, las tres listas vacías', () => {
    expect(cochesConAviso([], conExcedencia, REF)).toEqual({ mes: [], quincena: [], semana: [] });
  });
});

describe('agruparPorDias', () => {
  // Referencia: 9-12-2026.
  const lista = [
    coche('8a', 'a', { fechaEntrada: '2026-12-01' }),
    coche('23', 'a', { fechaEntrada: '2026-11-16' }),
    coche('8b', 'b', { fechaEntrada: '2026-12-01' }),
    coche('8cita', 'a', { fechaEntrada: '2026-10-01', fechaCita: '01-12' }),
    coche('cita-futura', 'a', { fechaEntrada: '2026-10-01', fechaCita: '20-12' }),
    coche('excedencia', 'x', { fechaEntrada: '2026-09-01' }),
    coche('sin-fecha', 'a'),
  ];

  it('separa por número exacto de días, de más a menos, sin excedencia, citas futuras ni sin fecha', () => {
    const grupos = agruparPorDias(lista, REF, new Set(['x']));
    expect(grupos.map((g) => [g.dias, g.coches.map((c) => c.id)])).toEqual([
      [23, ['23']],
      [8, ['8a', '8b', '8cita']],
    ]);
  });
  it('sin coches, sin grupos', () => {
    expect(agruparPorDias([], REF)).toEqual([]);
  });
});

describe('palabrasDeTaller y emparejarTaller', () => {
  // Talleres de ejemplo (nombres de negocios inventados o genéricos).
  const existentes = ['TORREJÓN ZONA NORTE (MIGUEL)', 'CAR CONDAL LA LLAGOSTA', 'CONFORT CAR', 'CABARMOVIL (EMILIO)', 'MONTE RALLY', 'FRANCISCO GONZALEZ', 'SANYUS (MARIANO)', 'MECA AUTO', 'AUTOLEX', 'REGORDOÑO (JOSAN)'].map(
    (nombre, i) => ({ id: `t${i}`, nombre }),
  );
  const nombreDe = (id: string | undefined) => existentes.find((t) => t.id === id)?.nombre;

  it('quita acentos, paréntesis, signos, formas legales y palabras genéricas', () => {
    expect(palabrasDeTaller('Talleres Regordoño, S.L. (Josan)')).toEqual(['REGORDONO']);
    expect(palabrasDeTaller('(ig) Car Condal de la Llagosta S.A.')).toEqual(['CAR', 'CONDAL', 'LLAGOSTA']);
  });
  it('casa los nombres del listado con los talleres que ya había', () => {
    expect(nombreDe(emparejarTaller('Talleres Monte Rally', existentes))).toBe('MONTE RALLY');
    expect(nombreDe(emparejarTaller('Talleres Regordoño', existentes))).toBe('REGORDOÑO (JOSAN)');
    expect(nombreDe(emparejarTaller('TORREJÓN ZONA NORTE', existentes))).toBe('TORREJÓN ZONA NORTE (MIGUEL)');
    expect(nombreDe(emparejarTaller('Talleres Francisco Gonzalez', existentes))).toBe('FRANCISCO GONZALEZ');
    expect(nombreDe(emparejarTaller('Meca Auto', existentes))).toBe('MECA AUTO');
    expect(emparejarTaller('Taller Rafael Fernández', [{ id: 'r', nombre: 'TALLER RAFAEL FERNÁNDEZ (IVAN DEL PESO)' }])).toBe('r');
  });
  it('el orden de las palabras da igual', () => {
    expect(nombreDe(emparejarTaller('Rally Monte', existentes))).toBe('MONTE RALLY');
  });
  it('no mezcla talleres distintos', () => {
    // Comparten solo «CAR» o «GONZÁLEZ»: no basta.
    expect(emparejarTaller('Chapa y Pintura Hermanos González', existentes)).toBeUndefined();
    expect(emparejarTaller('Talleres Brasinca', existentes)).toBeUndefined();
    expect(emparejarTaller('', existentes)).toBeUndefined();
    // Palabras de más (o de menos): es otro taller.
    expect(emparejarTaller('Confort Car Tyres Automotive', existentes)).toBeUndefined();
    expect(emparejarTaller('Sanyus Motor', existentes)).toBeUndefined();
    expect(emparejarTaller('Autolex Hermanos', existentes)).toBeUndefined();
    expect(emparejarTaller('Francisco', existentes)).toBeUndefined();
    // Misma primera palabra, pero distinto el resto.
    expect(emparejarTaller('Automocion Perez', [{ id: 'a', nombre: 'AUTOMOCION QUALITAUTO' }])).toBeUndefined();
    expect(emparejarTaller('Car Plus', [{ id: 'a', nombre: 'Car Express' }])).toBeUndefined();
  });
  it('con empate entre dos talleres no elige ninguno', () => {
    const dos = [
      { id: 'a', nombre: 'Sanyus' },
      { id: 'b', nombre: 'SANYUS (Mariano)' },
    ];
    expect(emparejarTaller('Talleres Sanyus', dos)).toBeUndefined();
    // Solo uno tiene las mismas palabras: ese.
    expect(emparejarTaller('Sanyus Norte', [...dos, { id: 'c', nombre: 'Sanyus Norte' }])).toBe('c');
  });
});

describe('siniestros', () => {
  it('leerSiniestros separa por comas, espacios, "/" y líneas, sin repetidos y en orden', () => {
    expect(leerSiniestros('26030316, 26032758')).toEqual(['26030316', '26032758']);
    expect(leerSiniestros(' 1 /2;3\n4  ,  1 ')).toEqual(['1', '2', '3', '4']);
    expect(leerSiniestros('  ')).toEqual([]);
  });
  it('unirSiniestros suma listas sin repetir', () => {
    expect(unirSiniestros(['1', '2'], ['2', '3'])).toEqual(['1', '2', '3']);
  });
  it('extraerSiniestrosDeObservaciones saca el fragmento del importador y su separador', () => {
    expect(extraerSiniestrosDeObservaciones('Siniestros: 1, 2, 3')).toEqual({ siniestros: ['1', '2', '3'], observaciones: '' });
    expect(extraerSiniestrosDeObservaciones('nota · Siniestro: 9')).toEqual({ siniestros: ['9'], observaciones: 'nota' });
    expect(extraerSiniestrosDeObservaciones('nota · Siniestros: 1, 2 · Encargo: 7')).toEqual({ siniestros: ['1', '2'], observaciones: 'nota · Encargo: 7' });
    expect(extraerSiniestrosDeObservaciones('Siniestro: 5 · nota')).toEqual({ siniestros: ['5'], observaciones: 'nota' });
    expect(extraerSiniestrosDeObservaciones('primera\nSiniestros: 1, 2\nsegunda')).toEqual({ siniestros: ['1', '2'], observaciones: 'primera\nsegunda' });
  });
  it('extraerSiniestrosDeObservaciones no toca las observaciones sin siniestros', () => {
    expect(extraerSiniestrosDeObservaciones('  llamar el lunes · ok ')).toEqual({ siniestros: [], observaciones: '  llamar el lunes · ok ' });
  });
  it('el buscador encuentra por número de siniestro', () => {
    const c = coche('1', 'a', { siniestros: ['26030316', '26032758'] });
    expect(cocheCoincide(c, undefined, '26032758')).toBe(true);
    expect(cocheCoincide(c, undefined, '999')).toBe(false);
  });
  it('textoDiasExactos', () => {
    expect(textoDiasExactos(null)).toBe('Sin fecha');
    expect(textoDiasExactos(0)).toBe('hoy');
    expect(textoDiasExactos(1)).toBe('1 día');
    expect(textoDiasExactos(12)).toBe('12 días');
  });
});

describe('leerFechaCita', () => {
  it('lee los formatos de la hoja con la entrada como referencia del año', () => {
    const e = '2026-11-20';
    expect(leerFechaCita('LUNES 30-11', e)).toBe('2026-11-30');
    expect(leerFechaCita('LUNES 14-12', e)).toBe('2026-12-14');
    expect(leerFechaCita('01-12', e)).toBe('2026-12-01');
    expect(leerFechaCita('04-12', e)).toBe('2026-12-04');
    expect(leerFechaCita('VIERNES 04-12', e)).toBe('2026-12-04');
    expect(leerFechaCita('15/12', e)).toBe('2026-12-15');
    expect(leerFechaCita('15.12', e)).toBe('2026-12-15');
  });
  it('elige el año (anterior, actual o siguiente) más cercano a la entrada', () => {
    expect(leerFechaCita('14-11', '2026-11-18')).toBe('2026-11-14');
    expect(leerFechaCita('05-01', '2026-12-20')).toBe('2027-01-05');
    expect(leerFechaCita('28-12', '2027-01-03')).toBe('2026-12-28');
    expect(leerFechaCita('19-12', '2026-12-20')).toBe('2026-12-19');
  });
  it('lee año escrito y fechas ISO', () => {
    expect(leerFechaCita('LUNES 04-12-26', '2026-11-20')).toBe('2026-12-04');
    expect(leerFechaCita('04/12/2027')).toBe('2027-12-04');
    expect(leerFechaCita('cita 2026-12-04 mañana')).toBe('2026-12-04');
  });
  it('sin entrada elige el año más cercano a la referencia', () => {
    expect(leerFechaCita('04-12', '', REF)).toBe('2026-12-04');
    expect(leerFechaCita('05-01', '', REF)).toBe('2027-01-05');
    expect(leerFechaCita('20-10', '', new Date(2026, 0, 10))).toBe('2025-10-20');
  });
  it('los textos sin fecha dan null', () => {
    for (const t of ['PEND. ACEPTAR FRANQUICIA', 'MEDIADOS DICIEMBRE', 'EN REPARACIÓN', 'DIAS LIBRES TAXI', '', '2 h', 'LLAMAR 600 111 222', '31-02', '40-12', '12-13', '1234-56']) {
      expect(leerFechaCita(t, '2026-11-20', REF)).toBeNull();
    }
  });
});

describe('fecha base (cita o entrada)', () => {
  it('usa la cita si se entiende y si no la entrada', () => {
    expect(fechaBase({ fechaEntrada: '2026-10-30', fechaCita: 'LUNES 04-12' }, REF)).toEqual({ fecha: '2026-12-04', origen: 'cita' });
    expect(fechaBase({ fechaEntrada: '2026-10-30', fechaCita: 'EN REPARACIÓN' }, REF)).toEqual({ fecha: '2026-10-30', origen: 'entrada' });
    expect(fechaBase({ fechaEntrada: '', fechaCita: 'EN REPARACIÓN' }, REF)).toEqual({ fecha: null, origen: 'entrada' });
  });
  it('cuenta los días desde la cita', () => {
    expect(diasDesdeBase({ fechaEntrada: '2026-10-30', fechaCita: '06-12' }, REF)).toBe(3);
    expect(diasDesdeBase({ fechaEntrada: '2026-10-30', fechaCita: '12-12' }, REF)).toBe(-3);
  });
  it('los textos de días indican el origen', () => {
    expect(textoDiasBase(12, 'cita')).toBe('12 días desde cita');
    expect(textoDiasBase(-3, 'cita')).toBe('cita en 3 días');
    expect(textoDiasBase(-1, 'cita')).toBe('cita mañana');
    expect(textoDiasBase(0, 'cita')).toBe('cita hoy');
    expect(textoDiasBase(5, 'entrada')).toBe('hace 5 días');
    expect(textoDiasExactos(12, 'cita')).toBe('12 días · cita');
    expect(textoDiasExactos(-3, 'cita')).toBe('cita en 3 días');
    expect(textoDiasExactos(12)).toBe('12 días');
  });
  it('el aviso se mide desde la cita', () => {
    const entrada = '2026-10-30'; // Más de un mes antes.
    expect(avisoCoche({ fechaEntrada: entrada }, REF)).toBe('mes');
    expect(avisoCoche({ fechaEntrada: entrada, fechaCita: '06-12' }, REF)).toBeNull(); // Cita hace 3 días.
    expect(avisoCoche({ fechaEntrada: entrada, fechaCita: '01-12' }, REF)).toBe('semana'); // Hace 8 días.
    expect(avisoCoche({ fechaEntrada: entrada, fechaCita: '09-11' }, REF)).toBe('mes'); // Hace un mes.
    expect(avisoCoche({ fechaEntrada: entrada, fechaCita: '14-12' }, REF)).toBeNull(); // Cita futura.
  });
  it('si la cita no se entiende, vale la entrada; sin ninguna fecha, «sin-fecha»', () => {
    expect(avisoCoche({ fechaEntrada: '2026-12-01', fechaCita: 'MEDIADOS DICIEMBRE' }, REF)).toBe('semana');
    expect(avisoCoche({ fechaEntrada: '', fechaCita: 'PEND. ACEPTAR FRANQUICIA' }, REF)).toBe('sin-fecha');
    expect(avisoCoche({ fechaEntrada: '', fechaCita: '04-12' }, REF)).toBeNull(); // La cita sirve aunque no haya entrada.
  });
  it('totales y filtro usan la cita', () => {
    const lista = [
      coche('a', 't1', { fechaEntrada: '2026-10-01', fechaCita: '07-12' }), // Antes mes; ahora 2 días: nada.
      coche('b', 't1', { fechaEntrada: '2026-11-25', fechaCita: '01-12' }), // Ahora semana.
      coche('c', 't1', { fechaEntrada: '2026-10-01', fechaCita: 'EN REPARACIÓN' }), // Entrada: mes.
      coche('d', 't1', { fechaEntrada: '2026-10-01', fechaCita: '20-12' }), // Cita futura: nada.
    ];
    expect(calcularTotales(lista, REF)).toMatchObject({ semana: 1, mes: 1, sinFecha: 0 });
    expect(filtrarPorAviso(lista, 'semana', REF).map((c) => c.id)).toEqual(['b']);
    expect(filtrarPorAviso(lista, 'mes', REF).map((c) => c.id)).toEqual(['c']);
  });
});

describe('ordenarCerrados', () => {
  const t = { id: 't1', nombre: 'TALLER PRUEBA', telefono: '' };
  const c = (id: string, matricula: string, fechaCierre?: string) => ({ id, tallerId: 't1', siniestros: [], modelo: 'SEAT', matricula, taxiDiaLibre: '', fechaEntrada: '', fechaCita: '', estado: '', observaciones: '', creado: '', ...(fechaCierre ? { fechaCierre } : null) });
  it('del cerrado más reciente al más antiguo, y aplica la búsqueda', () => {
    const lista = [c('a', '1111AAA', '2026-12-01'), c('b', '2222BBB', '2026-12-10'), c('c', '3333CCC')];
    expect(ordenarCerrados(lista, [t], '').map((x) => x.id)).toEqual(['b', 'a', 'c']);
    expect(ordenarCerrados(lista, [t], '2222').map((x) => x.id)).toEqual(['b']);
  });
});
