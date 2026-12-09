// Pruebas de la copia de seguridad y el CSV.
import { crearCopia, crearCsv, leerCopia } from './copia';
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

describe('crearCsv', () => {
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
