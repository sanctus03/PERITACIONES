// Pruebas de la nota rápida y de la guarda de los atajos (el fallo del expediente que se abría solo).
import { crearGuardaAtajos } from '@/compartido/atajos';
import { apuntarNota, empezarNota, escribirNota, filaBloqueada, terminarNota } from './notaEnEdicion';

describe('nota en edición', () => {
  it('mientras se escribe, y justo después, un clic en la fila no abre el coche', () => {
    empezarNota('c1', '');
    expect(filaBloqueada(1000)).toBe(true);
    escribirNota('hola');
    expect(terminarNota('c1', true, 1000)).toBe('hola');
    expect(filaBloqueada(1100)).toBe(true);
    expect(filaBloqueada(2000)).toBe(false);
  });

  it('solo guarda lo que se ha cambiado aquí (no pisa lo de internet)', () => {
    empezarNota('c1', 'antes');
    expect(terminarNota('c1', true)).toBeNull();
    empezarNota('c1', 'antes');
    escribirNota('después');
    expect(apuntarNota('c1')).toBe('después');
    expect(terminarNota('c1', true)).toBeNull();
  });
});

describe('atajos de una tecla', () => {
  it('no saltan al acabar de salir de un campo ni mientras se sigue tecleando', () => {
    const guarda = crearGuardaAtajos(1500);
    guarda.salioDeCampo(1000);
    expect(guarda.tecla(1200)).toBe(false);
    // Cada tecla reinicia la espera.
    expect(guarda.tecla(2600)).toBe(false);
    expect(guarda.tecla(4200)).toBe(true);
  });
});
