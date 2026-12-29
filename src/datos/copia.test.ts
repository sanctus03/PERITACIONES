// Pruebas de la copia de seguridad y el CSV.
import { crearCopia, crearCsv, crearCsvCerrados, crearCsvTalleres, leerCopia, leerCopiaCompleta } from './copia';
import { aplicarArchivosCopia, crearAlmacenMemoria, fijarAlmacenBlobs, reunirArchivos } from './documentos';
import type { Datos } from './tipos';

// Datos de ejemplo.
const datos: Datos = {
  talleres: [{ id: 't1', nombre: 'BRASINCA', telefono: '+34 618 81 63 62' }],
  coches: [
    { id: 'c1', tallerId: 't1', siniestros: ['26030316', '26032758'], modelo: 'PEUGEOT 508', matricula: '7318HRM', taxiDiaLibre: 'LUNES', fechaEntrada: '2026-12-04', fechaCita: 'LUNES 14-12', estado: 'OK', observaciones: 'dice "hola"; ok', creado: '2026-12-04T10:00:00.000Z' },
  ],
};

describe('copia de seguridad', () => {
  it('guarda y recupera lo mismo', () => {
    expect(leerCopia(crearCopia(datos, new Date(2026, 11, 9)))).toEqual(datos);
  });
  it('lee copias antiguas sin el campo y saca los siniestros de las observaciones', () => {
    const { siniestros: _quitado, ...antiguo } = datos.coches[0];
    const vieja = JSON.stringify({ app: 'coches-para-cerrar', formato: 1, talleres: datos.talleres, coches: [{ ...antiguo, observaciones: 'nota · Siniestros: 11, 22' }] });
    const c = leerCopia(vieja).coches[0];
    expect(c.siniestros).toEqual(['11', '22']);
    expect(c.observaciones).toBe('nota');
  });
  it('limpia la lista de siniestros (solo textos, máximo 50 de 40 caracteres)', () => {
    const muchos = Array.from({ length: 60 }, (_, i) => String(1000 + i));
    const rara = JSON.stringify({ app: 'coches-para-cerrar', formato: 1, talleres: datos.talleres, coches: [{ ...datos.coches[0], siniestros: [...muchos, 5, null, 'x'.repeat(100)] }] });
    const s = leerCopia(rara).coches[0].siniestros;
    expect(s).toHaveLength(50);
    expect(s.every((x) => typeof x === 'string' && x.length <= 40)).toBe(true);
    const larga = JSON.stringify({ app: 'coches-para-cerrar', formato: 1, talleres: datos.talleres, coches: [{ ...datos.coches[0], siniestros: ['x'.repeat(100)] }] });
    expect(leerCopia(larga).coches[0].siniestros).toEqual(['x'.repeat(40)]);
  });
  it('rechaza JSON de otra cosa', () => {
    expect(() => leerCopia('{"hola":1}')).toThrow();
    expect(() => leerCopia('no es json')).toThrow();
  });
  it('descarta coches cuyo taller falta', () => {
    const rota = { ...datos, coches: [...datos.coches, { ...datos.coches[0], id: 'c2', tallerId: 'nada' }] };
    expect(leerCopia(crearCopia(rota)).coches.map((c) => c.id)).toEqual(['c1']);
  });
});

describe('marca «conf. cierre» en la copia', () => {
  it('se guarda y se recupera', () => {
    const marcados: Datos = { ...datos, coches: [{ ...datos.coches[0], pendienteTaller: true }] };
    expect(leerCopia(crearCopia(marcados)).coches[0].pendienteTaller).toBe(true);
  });
  it('una copia antigua sin el campo se lee sin marca', () => {
    const vieja = JSON.stringify({ app: 'coches-para-cerrar', formato: 1, talleres: datos.talleres, coches: datos.coches });
    expect(leerCopia(vieja).coches[0].pendienteTaller).toBeUndefined();
  });
  it('un valor que no es true se ignora', () => {
    const rara = JSON.stringify({ app: 'coches-para-cerrar', formato: 1, talleres: datos.talleres, coches: [{ ...datos.coches[0], pendienteTaller: 'sí' }] });
    expect(leerCopia(rara).coches[0].pendienteTaller).toBeUndefined();
  });
});

describe('crearCsv', () => {
  it('añade la columna CONF. CIERRE (SÍ si está marcado, vacía si no)', () => {
    const marcados: Datos = { ...datos, coches: [datos.coches[0], { ...datos.coches[0], id: 'c2', pendienteTaller: true }] };
    const filas = crearCsv(marcados).split('\r\n');
    expect(filas[0].endsWith('"CONF. CIERRE";"DOCUMENTOS";"EXCEDENCIA TALLER"')).toBe(true);
    expect(filas[1].endsWith(';"";"";""')).toBe(true);
    expect(filas[2].endsWith(';"SÍ";"";""')).toBe(true);
  });
  it('lleva BOM, cabecera y separador ";"', () => {
    const csv = crearCsv(datos);
    expect(csv.startsWith('﻿"Nº SINIESTRO";"TALLER";"TELÉFONO TALLER"')).toBe(true);
    const filas = csv.split('\r\n');
    expect(filas).toHaveLength(2);
    expect(filas[1]).toContain('"26030316 / 26032758";"BRASINCA";"+34 618 81 63 62";"PEUGEOT 508";"7318HRM"');
    expect(filas[1]).toContain('"04-12-2026"');
    expect(filas[1]).toContain('"dice ""hola""; ok"');
  });
});

describe('crearCsvTalleres', () => {
  // Día de referencia: 2026-12-16. Fechas de entrada: hace 8 días (semana), hace 2 meses (mes), hace 1 día (sin aviso).
  const ref = new Date(2026, 11, 16);
  const coche = { id: 'x', tallerId: 't1', siniestros: [], modelo: 'SEAT LEON', matricula: '1111ABC', taxiDiaLibre: '', fechaEntrada: '2026-12-15', fechaCita: '', estado: '', observaciones: '', creado: '2026-12-01T10:00:00.000Z' };
  const tal: Datos = {
    talleres: [
      { id: 't1', nombre: 'Zeta', telefono: '600 111 222' },
      { id: 't2', nombre: 'álamo', telefono: '' },
      { id: 't3', nombre: 'Bravo', telefono: '700', excedencia: true },
      { id: 't4', nombre: 'Vacío', telefono: '' },
    ],
    coches: [
      { ...coche, id: 'a1', fechaEntrada: '2026-12-08' },
      { ...coche, id: 'a2', fechaEntrada: '2026-10-01', pendienteTaller: true },
      { ...coche, id: 'a3' },
      { ...coche, id: 'b1', tallerId: 't2', fechaEntrada: '2026-12-01' },
      { ...coche, id: 'c1', tallerId: 't3', fechaEntrada: '2026-10-01', pendienteTaller: true },
    ],
  };
  const filas = crearCsvTalleres(tal, ref).split('\r\n');

  it('lleva BOM y cabecera', () => {
    expect(filas[0]).toBe('﻿"TALLER";"TELÉFONO";"EXCEDENCIA";"Nº COCHES";"+1 SEMANA";"+14 DÍAS";"+1 MES";"CONF. CIERRE"');
  });
  it('ordena A–Z sin fijarse en acentos y mete los talleres sin coches', () => {
    expect(filas.slice(1, 5).map((f) => f.split(';')[0])).toEqual(['"álamo"', '"Bravo"', '"Vacío"', '"Zeta"']);
    expect(filas[3]).toBe('"Vacío";"";"";"0";"0";"0";"0";"0"');
  });
  it('cuenta coches y avisos, y la excedencia no da avisos (pero sí coches y conf. cierre)', () => {
    expect(filas[1]).toBe('"álamo";"";"";"1";"0";"1";"0";"0"');
    expect(filas[2]).toBe('"Bravo";"700";"SÍ";"1";"0";"0";"0";"1"');
    expect(filas[4]).toBe('"Zeta";"600 111 222";"";"3";"1";"0";"1";"1"');
  });
  it('termina con la fila TOTAL con las sumas', () => {
    expect(filas).toHaveLength(6);
    expect(filas[5]).toBe('"TOTAL";"";"";"5";"1";"1";"1";"2"');
  });
});

// Documento de ejemplo (datos inventados).
const doc = { id: 'd1', tipo: 'rehuse' as const, nombre: 'rehuse.pdf', mime: 'application/pdf', tamano: 5, fecha: '2026-12-10T09:00:00.000Z', siniestro: '26030316' };
const conDocs: Datos = { ...datos, coches: [{ ...datos.coches[0], documentos: [doc, { ...doc, id: 'd2', tipo: 'peritacion', nombre: 'perito.jpg', mime: 'image/jpeg', siniestro: undefined }] }] };

describe('documentos en la copia', () => {
  afterEach(() => fijarAlmacenBlobs(null));

  it('guarda y recupera los datos de los documentos', () => {
    const leido = leerCopia(crearCopia(conDocs));
    expect(leido.coches[0].documentos?.map((d) => d.id)).toEqual(['d1', 'd2']);
    expect(leido.coches[0].documentos?.[0]).toEqual(doc);
  });
  it('una copia antigua sin documentos se lee igual', () => {
    expect(leerCopia(crearCopia(datos)).coches[0].documentos).toBeUndefined();
    expect(leerCopiaCompleta(crearCopia(datos)).archivos).toEqual({});
  });
  it('ida y vuelta con archivos: se escriben de nuevo en el almacén', async () => {
    const origen = crearAlmacenMemoria();
    fijarAlmacenBlobs(origen);
    await origen.guardar('d1', new Blob(['hola!'], { type: 'application/pdf' }));
    await origen.guardar('d2', new Blob(['foto'], { type: 'image/jpeg' }));
    const reunido = await reunirArchivos(conDocs.coches);
    expect(reunido).toMatchObject({ total: 2, incluidos: 2, omitidosPorTamano: false });
    const texto = crearCopia(conDocs, new Date(), reunido.archivos);
    expect(JSON.parse(texto).app).toBe('coches-para-cerrar');
    // Otro dispositivo, vacío.
    const destino = crearAlmacenMemoria();
    fijarAlmacenBlobs(destino);
    const { datos: leido, archivos } = leerCopiaCompleta(texto);
    const { datos: final, perdidos } = await aplicarArchivosCopia(leido, archivos);
    expect(perdidos).toBe(0);
    expect(final.coches[0].documentos).toHaveLength(2);
    expect(await (await destino.leer('d1'))!.text()).toBe('hola!');
  });
  it('sin archivos en la copia, quita los documentos que no se pueden abrir', async () => {
    fijarAlmacenBlobs(crearAlmacenMemoria());
    const { datos: final, perdidos } = await aplicarArchivosCopia(conDocs, {});
    expect(perdidos).toBe(2);
    expect(final.coches[0].documentos).toBeUndefined();
  });
  it('si pasan de 50 MB, no se incluye ningún archivo', async () => {
    fijarAlmacenBlobs(crearAlmacenMemoria());
    const grande: Datos = { ...datos, coches: [{ ...datos.coches[0], documentos: [{ ...doc, tamano: 51 * 1024 * 1024 }] }] };
    expect(await reunirArchivos(grande.coches)).toMatchObject({ incluidos: 0, omitidosPorTamano: true });
  });
  it('el CSV nombra los tipos de documento', () => {
    expect(crearCsv(conDocs).split('\r\n')[1].endsWith(';"Rehúse, Peritación";""')).toBe(true);
  });
});

describe('cerrados en la copia y el CSV', () => {
  const cerrado = { ...datos.coches[0], id: 'k1', matricula: '9999ZZZ', modelo: 'SEAT LEON', fechaCierre: '2026-12-15', documentos: [{ id: 'dk1', tipo: 'peritacion' as const, nombre: 'p.pdf', mime: 'application/pdf', tamano: 2, fecha: '2026-12-10T09:00:00.000Z' }] };
  const con: Datos = { ...datos, cerrados: [cerrado] };

  it('ida y vuelta de los cerrados con su fecha de cierre y la marca de la app', () => {
    const texto = crearCopia(con);
    expect(JSON.parse(texto).app).toBe('coches-para-cerrar');
    expect(leerCopia(texto).cerrados).toEqual([cerrado]);
  });
  it('una copia antigua sin cerrados se lee sin ellos', () => {
    const vieja = JSON.stringify({ app: 'coches-para-cerrar', formato: 1, talleres: datos.talleres, coches: datos.coches });
    expect(leerCopia(vieja).cerrados).toBeUndefined();
  });
  it('descarta cerrados repetidos con un coche de la lista o con taller que falta', () => {
    const rara = JSON.stringify({ app: 'coches-para-cerrar', formato: 1, talleres: datos.talleres, coches: datos.coches, cerrados: [{ ...cerrado, id: 'c1' }, { ...cerrado, id: 'k2', tallerId: 'nada' }, { ...cerrado, fechaCierre: 'no' }] });
    const leido = leerCopia(rara).cerrados!;
    expect(leido.map((c) => c.id)).toEqual(['k1']);
    // Fecha no válida: se le pone la de hoy (la copia no trae día).
    expect(leido[0].fechaCierre).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it('los archivos de los documentos de cerrados viajan en la copia', async () => {
    const origen = crearAlmacenMemoria();
    fijarAlmacenBlobs(origen);
    await origen.guardar('dk1', new Blob(['peri'], { type: 'application/pdf' }));
    const reunido = await reunirArchivos([...con.coches, ...con.cerrados!]);
    expect(reunido).toMatchObject({ total: 1, incluidos: 1 });
    const { datos: leido, archivos } = leerCopiaCompleta(crearCopia(con, new Date(), reunido.archivos));
    expect(Object.keys(archivos)).toEqual(['dk1']);
    fijarAlmacenBlobs(crearAlmacenMemoria());
    const { datos: final, perdidos } = await aplicarArchivosCopia(leido, archivos);
    expect(perdidos).toBe(0);
    expect(final.cerrados?.[0].documentos).toHaveLength(1);
    fijarAlmacenBlobs(null);
  });
  it('ida y vuelta del motivo de cierre (devuelto y visita infructuosa)', () => {
    const motivos: Datos = { ...datos, cerrados: [{ ...cerrado, motivoCierre: 'devuelto' }, { ...cerrado, id: 'k2', documentos: [], motivoCierre: 'infructuosa' }] };
    expect(leerCopia(crearCopia(motivos)).cerrados?.map((c) => c.motivoCierre)).toEqual(['devuelto', 'infructuosa']);
  });
  it('ignora un motivo que no existe, y el de un coche de la lista', () => {
    const rara = JSON.stringify({ app: 'coches-para-cerrar', formato: 1, talleres: datos.talleres, coches: [{ ...datos.coches[0], motivoCierre: 'devuelto' }], cerrados: [{ ...cerrado, motivoCierre: 'otra cosa' }] });
    const leido = leerCopia(rara);
    expect(leido.coches[0]).not.toHaveProperty('motivoCierre');
    expect(leido.cerrados![0]).not.toHaveProperty('motivoCierre');
  });
  it('el CSV de Cerrados lleva MOTIVO CIERRE (vacío en un cierre normal)', () => {
    const motivos: Datos = { ...datos, cerrados: [{ ...cerrado, motivoCierre: 'devuelto' }, { ...cerrado, id: 'k2', motivoCierre: 'infructuosa' }, { ...cerrado, id: 'k3' }] };
    const filas = crearCsvCerrados(motivos).split('\r\n');
    expect(filas[0].endsWith(';"FECHA CIERRE";"MOTIVO CIERRE"')).toBe(true);
    expect(filas[1].endsWith(';"15-12-2026";"Devuelto"')).toBe(true);
    expect(filas[2].endsWith(';"15-12-2026";"Visita infructuosa"')).toBe(true);
    expect(filas[3].endsWith(';"15-12-2026";""')).toBe(true);
    expect(crearCsv(motivos)).not.toContain('MOTIVO CIERRE');
  });
  it('crearCsv solo lleva los coches de la lista; crearCsvCerrados lleva FECHA CIERRE', () => {
    expect(crearCsv(con)).not.toContain('9999ZZZ');
    const filas = crearCsvCerrados(con).split('\r\n');
    expect(filas[0].endsWith('"FECHA CIERRE";"MOTIVO CIERRE"')).toBe(true);
    expect(filas).toHaveLength(2);
    expect(filas[1]).toContain('"9999ZZZ"');
    expect(filas[1].endsWith('"15-12-2026";""')).toBe(true);
  });
});
