// Pruebas de cuándo se abre solo el aviso de novedades.
import { debeMostrarAviso, esProgramaWindows, VERSION_NOVEDADES } from './aviso';

// Alguien que entra en la web publicada y todavía no ha visto el aviso.
const web = { plataforma: 'web', protocolo: 'https:', vista: null };

test('en la web sale la primera vez y con una versión vista más antigua', () => {
  expect(debeMostrarAviso(web)).toBe(true);
  expect(debeMostrarAviso({ ...web, vista: '2.3.0' })).toBe(true);
});

test('una vez cerrado no vuelve a salir', () => {
  expect(debeMostrarAviso({ ...web, vista: VERSION_NOVEDADES })).toBe(false);
});

test('no sale solo en el programa de Windows ni en el móvil', () => {
  expect(esProgramaWindows('app:')).toBe(true);
  expect(debeMostrarAviso({ ...web, protocolo: 'app:' })).toBe(false);
  expect(debeMostrarAviso({ ...web, plataforma: 'android', protocolo: '' })).toBe(false);
});
