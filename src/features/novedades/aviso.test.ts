// Pruebas del aviso de novedades: qué versiones están pendientes y cuándo se abre solo.
import app from '../../../app.json';
import paquete from '../../../package.json';
import { compararVersiones, debeMostrarAviso, esProgramaWindows, novedadesPendientes, VERSION_NOVEDADES } from './aviso';
import { NOTAS } from './notas';

// Versiones de una lista de novedades.
const versiones = (vista: string | null) => novedadesPendientes(vista).map((nota) => nota.version);

test('las versiones se comparan número a número', () => {
  expect(compararVersiones('2.10.0', '2.9.0')).toBeGreaterThan(0);
  expect(compararVersiones('2.5.0', '2.5.1')).toBeLessThan(0);
  expect(compararVersiones('2.9.0', '2.9.0')).toBe(0);
});

test('están pendientes las versiones posteriores a la última vista', () => {
  expect(novedadesPendientes(null)).toEqual(NOTAS);
  expect(versiones('2.4.0')).toEqual(NOTAS.map((nota) => nota.version).filter((version) => version !== '2.4.0'));
  expect(versiones(VERSION_NOVEDADES)).toEqual([]);
  // Si lo guardado no se entiende, se cuentan todas.
  expect(novedadesPendientes('desconocida')).toEqual(NOTAS);
  expect(novedadesPendientes('')).toEqual(NOTAS);
});

test('sale sola en la web y en el programa de Windows si hay algo pendiente', () => {
  // El programa de Windows («app:») también es la plataforma web.
  expect(esProgramaWindows('app:')).toBe(true);
  expect(debeMostrarAviso({ plataforma: 'web', vista: null })).toBe(true);
  expect(debeMostrarAviso({ plataforma: 'web', vista: '2.4.0' })).toBe(true);
});

test('una vez cerrada no vuelve a salir, y en el móvil no sale sola', () => {
  expect(debeMostrarAviso({ plataforma: 'web', vista: VERSION_NOVEDADES })).toBe(false);
  expect(debeMostrarAviso({ plataforma: 'android', vista: null })).toBe(false);
});

test('la versión de la app tiene sus novedades apuntadas en notas.ts', () => {
  expect(NOTAS[0].version).toBe(paquete.version);
  expect(NOTAS[0].version).toBe(app.expo.version);
});

test('las notas van de la más nueva a la más antigua, sin repetidas', () => {
  for (let i = 1; i < NOTAS.length; i++) {
    expect(compararVersiones(NOTAS[i - 1].version, NOTAS[i].version)).toBeGreaterThan(0);
  }
});
