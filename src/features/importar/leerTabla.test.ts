// Pruebas de la lectura de hojas (CSV, XLSX, ODS) y de interpretarTabla.
import { strToU8, zipSync } from 'fflate';

import { elegirHojaYInterpretar, interpretarTabla, leerCsv, leerOds, leerXlsx, limpiarNombreTaller, limpiarTelefono } from './leerTabla';
import { leerXml } from './xml';

// "Hoy" fijo para las pruebas.
const REF = new Date(2026, 11, 9);

describe('leerXml', () => {
  it('lee atributos, entidades y CDATA', () => {
    const raiz = leerXml('<?xml version="1.0"?><a x="1 &amp; 2"><b/><c><![CDATA[<hola>]]></c>t&#233;&lt;</a>');
    const a = raiz.h[0] as { a: Record<string, string>; h: unknown[] };
    expect(a.a.x).toBe('1 & 2');
    expect(a.h).toHaveLength(3);
    expect(a.h[2]).toBe('té<');
  });
});

describe('leerCsv', () => {
  it('detecta ; , y tabulador', () => {
    expect(leerCsv('a;b;c\n1;2;3')).toEqual([['a', 'b', 'c'], ['1', '2', '3']]);
    expect(leerCsv('a,b,c\n1,2,3')).toEqual([['a', 'b', 'c'], ['1', '2', '3']]);
    expect(leerCsv('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('lee comillas, comillas dobles y saltos dentro de comillas, y quita el BOM', () => {
    expect(leerCsv('﻿"a;1";"dice ""hola""";"línea1\nlínea2"\r\nx;y;z\r\n')).toEqual([['a;1', 'dice "hola"', 'línea1\nlínea2'], ['x', 'y', 'z']]);
  });
  it('quita las celdas vacías del final', () => {
    expect(leerCsv('a,,\n,,')).toEqual([['a'], []]);
  });
});

// Construye un .xlsx pequeño: dos hojas, texto compartido con formato, texto en línea y números.
function crearXlsx(): Uint8Array {
  const celdas = (fila: number, valores: [string, string][]) => `<row r="${fila}">${valores.map(([r, c]) => `<c r="${r}${fila}"${c}`).join('')}</row>`;
  const hoja1 =
    '<worksheet><sheetData>' +
    // Fila 1: A=compartido 0, C=compartido 1 (rico) → la B queda vacía.
    celdas(1, [['A', ' t="s"><v>0</v></c>'], ['C', ' t="s"><v>1</v></c>']]) +
    // Fila 2: texto en línea y número (serie de fecha).
    celdas(2, [['A', ' t="inlineStr"><is><t>R&amp;D</t></is></c>'], ['AB', '><v>46000</v></c>']]) +
    '</sheetData></worksheet>';
  const hoja2 = '<worksheet><sheetData><row r="1"><c r="A1" t="str"><f>1</f><v>fórmula</v></c></row></sheetData></worksheet>';
  return zipSync({
    'xl/workbook.xml': strToU8('<workbook xmlns:r="x"><sheets><sheet name="B" sheetId="2" r:id="rId9"/><sheet name="A" sheetId="1" r:id="rId8"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8('<Relationships><Relationship Id="rId8" Target="worksheets/sheet2.xml"/><Relationship Id="rId9" Target="/xl/worksheets/sheet1.xml"/></Relationships>'),
    'xl/sharedStrings.xml': strToU8('<sst><si><t>MODELO</t></si><si><r><t>MATRI</t></r><r><rPr/><t xml:space="preserve">CULA </t></r><rPh><t>x</t></rPh></si></sst>'),
    'xl/worksheets/sheet1.xml': strToU8(hoja1),
    'xl/worksheets/sheet2.xml': strToU8(hoja2),
  });
}

describe('leerXlsx', () => {
  it('lee hojas en el orden del libro, textos compartidos con formato, en línea y columnas por referencia', () => {
    const hojas = leerXlsx(crearXlsx());
    expect(hojas).toHaveLength(2);
    expect(hojas[0][0]).toEqual(['MODELO', '', 'MATRICULA']);
    expect(hojas[0][1][0]).toBe('R&D');
    expect(hojas[0][1][27]).toBe('46000');
    expect(hojas[1]).toEqual([['fórmula']]);
  });
  it('da un error claro si no es un zip', () => {
    expect(() => leerXlsx(new Uint8Array([1, 2, 3]))).toThrow();
  });
});

// Construye un .ods pequeño con repeticiones, celdas combinadas, fechas y un grupo de cabecera.
function crearOds(): Uint8Array {
  const contenido =
    '<office:document-content><office:body><office:spreadsheet>' +
    '<table:table table:name="H1">' +
    '<table:table-header-rows><table:table-row><table:table-cell><text:p>MODELO</text:p></table:table-cell><table:table-cell><text:p>MATRICULA</text:p></table:table-cell><table:table-cell><text:p>FECHA ENTRADA</text:p></table:table-cell></table:table-row></table:table-header-rows>' +
    '<table:table-row><table:table-cell table:number-columns-spanned="2"><text:p>TALLER <text:span>UNO</text:span><text:s text:c="2"/>X</text:p></table:table-cell><table:covered-table-cell/><table:table-cell table:number-columns-repeated="3"/></table:table-row>' +
    '<table:table-row><table:table-cell><text:p>SEAT IBIZA</text:p></table:table-cell><table:table-cell table:number-columns-repeated="2"/><table:table-cell office:value-type="date" office:date-value="2026-12-04"><text:p>04/12/26</text:p></table:table-cell><table:table-cell table:number-columns-repeated="16000"/></table:table-row>' +
    '<table:table-row table:number-rows-repeated="1048000"><table:table-cell table:number-columns-repeated="16384"/></table:table-row>' +
    '</table:table>' +
    '<table:table table:name="H2"><table:table-row><table:table-cell office:value-type="float" office:value="3.5"><text:p>3,5</text:p></table:table-cell></table:table-row></table:table>' +
    '</office:spreadsheet></office:body></office:document-content>';
  return zipSync({ 'content.xml': strToU8(contenido) });
}

describe('leerOds', () => {
  it('lee filas de grupos, celdas repetidas, combinadas, fechas, espacios y no expande el relleno', () => {
    const hojas = leerOds(crearOds());
    expect(hojas).toHaveLength(2);
    expect(hojas[0][0]).toEqual(['MODELO', 'MATRICULA', 'FECHA ENTRADA']);
    expect(hojas[0][1]).toEqual(['TALLER UNO  X']);
    expect(hojas[0][2]).toEqual(['SEAT IBIZA', '', '', '2026-12-04']);
    // El relleno de más de un millón de filas se queda en una fila vacía.
    expect(hojas[0]).toHaveLength(4);
    expect(hojas[1]).toEqual([['3.5']]);
  });
});

// Hoja agrupada por bandas, como la real.
const AGRUPADA = [
  ['COCHES PARA CERRAR'],
  ['', '', '', '', '', 'TOTAL COCHES:', '3'],
  ['MODELO', 'MATRICULA', 'TAXI DÍA LIBRE', 'FECHA ENTRADA', 'FECHA CITA', 'ESTADO TRAS SEMANA', 'OBSERVACIONES', 'TELÉFONO TALLER'],
  ['brasinca', '', '', '', '', '', '2', '+34 618 81 63 62'],
  ['peugeot 508', '7318 hrm', '', '18-11', 'lunes 14-12', 'pendiente', 'nota', ''],
  ['Mercedes B', '1425LWD', 'jueves', '46000', '', '', '', ''],
  [],
  ['AUTOLEX', '', '', '', '', '', '0', '+34 619 05 94 36'],
  [],
  ['BRASÍNCA', '', '', '', '', '', '0', ''],
  ['OPEL ASTRA', '4138JDM', '', 'xx', '', '', '', ''],
];

describe('interpretarTabla', () => {
  it('lee la hoja agrupada por bandas', () => {
    const r = interpretarTabla(AGRUPADA, REF);
    // Brasinca y BRASÍNCA son el mismo taller.
    expect(r.talleres.map((t) => t.nombre)).toEqual(['BRASINCA', 'AUTOLEX']);
    expect(r.talleres[0].telefono).toBe('+34 618 81 63 62');
    expect(r.coches).toHaveLength(3);
    const peugeot = r.coches[0];
    expect(peugeot).toMatchObject({ modelo: 'PEUGEOT 508', matricula: '7318HRM', fechaEntrada: '2026-11-18', fechaCita: 'LUNES 14-12', estado: 'PENDIENTE', observaciones: 'nota', tallerId: r.talleres[0].id });
    // Serie de Excel 46000 = 2025-12-09 (la serie 46000 es 2025-12-09).
    expect(r.coches[1]).toMatchObject({ modelo: 'MERCEDES B', taxiDiaLibre: 'JUEVES', fechaEntrada: '2025-12-09' });
    // Fecha no entendida: vacía y con aviso.
    expect(r.coches[2].fechaEntrada).toBe('');
    expect(r.avisos).toEqual(['Fecha no entendida en 4138JDM: «xx»']);
  });
  it('lee fechas ISO (de ODS) y la hoja plana con columna TALLER (nuestro CSV)', () => {
    const plana = [
      ['TALLER', 'TELÉFONO TALLER', 'MODELO', 'MATRÍCULA', 'TAXI DÍA LIBRE', 'FECHA ENTRADA', 'FECHA CITA', 'ESTADO TRAS SEMANA', 'OBSERVACIONES'],
      ['BRASINCA', '+34 1', 'SEAT IBIZA', '1234BCD', '', '04-12-2026', '2026-12-14', '', ''],
      ['BRASINCA', '', 'FORD KA', '5555XYZ', '', '2026-11-30', '', '', ''],
      ['AUTOLEX', '+34 2', 'OPEL', '', '', '', '', '', ''],
    ];
    const r = interpretarTabla(plana, REF);
    expect(r.talleres.map((t) => [t.nombre, t.telefono])).toEqual([['BRASINCA', '+34 1'], ['AUTOLEX', '+34 2']]);
    expect(r.coches.map((c) => [c.matricula, c.fechaEntrada, c.fechaCita])).toEqual([
      ['1234BCD', '2026-12-04', '14-12'],
      ['5555XYZ', '2026-11-30', ''],
      ['', '', ''],
    ]);
  });
  it('sin cabecera con MATRICULA no encuentra nada', () => {
    expect(interpretarTabla([['a', 'b']], REF)).toEqual({ talleres: [], coches: [], avisos: [] });
  });
  it('apunta a «SIN TALLER» los coches anteriores a la primera banda', () => {
    const r = interpretarTabla([['MODELO', 'MATRICULA'], ['SEAT', '1111AAA']], REF);
    expect(r.talleres[0].nombre).toBe('SIN TALLER');
    expect(r.avisos).toHaveLength(1);
  });
});

describe('elegirHojaYInterpretar', () => {
  it('se queda con la hoja con más coches', () => {
    const r = elegirHojaYInterpretar([[['MODELO', 'MATRICULA'], ['T'], ['A', '1111AAA']], AGRUPADA], REF);
    expect(r.coches).toHaveLength(3);
  });
  it('avisa si ninguna hoja sirve', () => {
    expect(elegirHojaYInterpretar([[['x']]], REF).avisos[0]).toContain('columna de matrícula');
  });
});

// Listado de encargos de una aseguradora (datos inventados).
const CAB_LISTADO = ['Tipo', 'Nº Encargo', 'Estado', 'Siniestro', 'Objeto', 'Perito', 'Importe', 'F.Visita', 'F.Cierre', 'Taller', 'Flota', 'Tomador'];
const fila = (enc: string, sin: string, placa: string, visita: string, cierre: string, taller: string) => ['TA', enc, 'Recibido', sin, placa, 'perito1', '100.5', visita, cierre, taller, '', 'PERSONA PRIVADA'];

describe('interpretarTabla · listado de encargos', () => {
  const filas = [
    [],
    ['', 'LISTADO DE ENCARGOS A PERITOS'],
    ['Total Encargos:', '5'],
    CAB_LISTADO,
    fila('1', '900001', '1111-AAA', '2026-11-27', '', '(ig) Taller Uno La Villa, Calle Mayor, 48, 08120 - La Villa - Barcelona'),
    fila('2', '900003', '1111-AAA', '2026-11-24', '', '(ig) Taller Uno La Villa, Calle Mayor, 48, 08120 - La Villa - Barcelona'),
    fila('3', '900002', '1111 aaa', '2026-11-30', '', '(ig) Taller Uno La Villa, Calle Mayor, 48, 08120 - La Villa - Barcelona'),
    fila('4', '900004', '2222-BBB', '2026-11-20', '2026-12-01', 'Dos Motor, S.l. ( Talleres Dos ), Calle Larga, 9 Y 11, 28918 - Leganes - Madrid'),
    fila('5', '900005', '3333-CCC', '2026-11-21', '', 'Dos Motor, S.l. ( Talleres Dos ), Calle Larga, 9 Y 11, 28918 - Leganes - Madrid'),
    fila('6', '900006', '4444-DDD', '', '', 'Cuatro Zona Norte S.l, Ceuta 5, 28700 - Madrid - Madrid'),
    fila('7', '900007', '5555-EEE', '2026-11-21', '', 'Seis Autos S.a., Calle Corta 12, 28039 - Madrid - Madrid'),
  ];
  const r = interpretarTabla(filas, REF);
  it('lee Objeto como matrícula, ignora el estado del encargo y los datos personales', () => {
    expect(r.coches.map((c) => c.matricula)).toEqual(['1111AAA', '3333CCC', '4444DDD', '5555EEE']);
    expect(r.coches.every((c) => c.estado === '' && c.modelo === '')).toBe(true);
    expect(JSON.stringify(r)).not.toContain('PERSONA PRIVADA');
  });
  it('limpia el nombre del taller (sin dirección, (ig) ni forma legal)', () => {
    expect(r.talleres.map((t) => t.nombre)).toEqual(['TALLER UNO LA VILLA', 'DOS MOTOR', 'CUATRO ZONA NORTE', 'SEIS AUTOS']);
  });
  it('junta los encargos del mismo coche, con la fecha más antigua y todos sus siniestros en el campo siniestros', () => {
    expect(r.coches[0]).toMatchObject({ fechaEntrada: '2026-11-24', siniestros: ['900001', '900003', '900002'], observaciones: '' });
    expect(r.coches[1]).toMatchObject({ siniestros: ['900005'], observaciones: '' });
    expect(r.agrupados).toBe(2);
  });
  it('omite los encargos con fecha de cierre y lo avisa', () => {
    expect(r.cerrados).toBe(1);
    expect(r.coches.some((c) => c.matricula === '2222BBB')).toBe(false);
    expect(r.avisos.some((a) => a.startsWith('1 encargo ya cerrado'))).toBe(true);
  });
  it('un coche sin fecha de visita queda sin fecha de entrada', () => {
    expect(r.coches[2].fechaEntrada).toBe('');
  });
});

describe('limpiarNombreTaller y limpiarTelefono', () => {
  it('quita dirección, paréntesis iniciales y formas legales solo si parece una dirección', () => {
    expect(limpiarNombreTaller('Sanyus Motor, S.l. ( Talleres Jairo ), Lluvia, 9, 28918 - Leganes - Madrid')).toBe('Sanyus Motor');
    expect(limpiarNombreTaller('Autolex S.a., Calle Matadero 12, 28039 - Madrid - Madrid')).toBe('Autolex');
    expect(limpiarNombreTaller('Talleres Pepe S.L.U., 28001')).toBe('Talleres Pepe');
    expect(limpiarNombreTaller('Taller Sin Dirección')).toBe('Taller Sin Dirección');
  });
  it('conserva el primer teléfono y une el segundo partido por el PDF', () => {
    expect(limpiarTelefono('913552475//6 26526599')).toBe('913552475 / 626526599');
    expect(limpiarTelefono('913552475//x')).toBe('913552475');
    expect(limpiarTelefono(' +34 618 81 63 62 ')).toBe('+34 618 81 63 62');
  });
});

describe('columnas del listado', () => {
  it('«Estado» sin SEMANA no es el estado tras semana, y Tel. Video no es el teléfono', () => {
    const r = interpretarTabla(
      [['Objeto', 'Estado', 'Estado tras semana', 'Teléfono', 'Tel. Video', 'Siniestro', 'Taller'], ['1-AAA', 'Recibido', 'pendiente', '911111111', '622222222', '9', 'Uno']],
      REF,
    );
    expect(r.coches[0]).toMatchObject({ matricula: '1AAA', estado: 'PENDIENTE' });
    expect(r.talleres[0].telefono).toBe('911111111');
  });
  it('una hoja plana con columna «Nº SINIESTRO» (como el CSV de la app) lee varios números separados por « / »', () => {
    const r = interpretarTabla(
      [['Nº SINIESTRO', 'TALLER', 'MODELO', 'MATRÍCULA'], ['26030316 / 26032758', 'Uno', 'Seat Ibiza', '1-AAA'], ['', 'Uno', 'Ford Ka', '2-BBB']],
      REF,
    );
    expect(r.coches.map((c) => c.siniestros)).toEqual([['26030316', '26032758'], []]);
    expect(r.coches[0].modelo).toBe('SEAT IBIZA');
  });
  it('sin columna de matrícula u objeto, dice qué falta', () => {
    expect(elegirHojaYInterpretar([[['Tipo', 'Siniestro']]], REF).avisos[0]).toBe('No encuentro la columna de matrícula (MATRÍCULA u OBJETO)');
  });
});
