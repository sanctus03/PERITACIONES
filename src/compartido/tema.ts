// =============================================================================
// TEMA VISUAL (MODO CLARO Y MODO OSCURO)
// -----------------------------------------------------------------------------
// Colores, espacios y tamaños de letra de toda la app. Hay dos paletas con los
// mismos nombres (clara y oscura) y la app usa la del sistema del dispositivo.
// Estilo sobrio, tipo Ajustes del iPhone: fondo gris claro, tarjetas blancas,
// un solo color de marca (azul) y naranja/rojo anaranjado/rojo solo para los avisos.
//
// Cómo se usa: const { colores } = useTema();
// =============================================================================

// useColorScheme dice si el dispositivo está en modo claro u oscuro.
import { useColorScheme } from 'react-native';

// Lista de colores de la app.
export interface Colores {
  fondo: string; // Fondo de la pantalla.
  tarjeta: string; // Fondo de las listas y ventanas.
  banda: string; // Fondo de la banda de cada taller (como la banda azul de la hoja).
  texto: string; // Texto principal.
  textoSecundario: string; // Etiquetas y textos de ayuda.
  separador: string; // Líneas finas entre filas.
  relleno: string; // Fondo de campos y botones secundarios.
  primario: string; // Color de la marca: botones, pestaña activa, enlaces.
  sobrePrimario: string; // Texto encima del color de la marca.
  aviso: string; // Naranja: pasada 1 semana.
  avisoSuave: string; // Fondo del aviso naranja.
  quincena: string; // Naranja rojizo: 14 días o más.
  quincenaSuave: string; // Fondo del aviso de 14 días.
  grave: string; // Rojo: pasado 1 mes, sin fecha, borrar.
  graveSuave: string; // Fondo del aviso rojo.
  cierre: string; // Amarillo (texto, icono y borde): coche marcado «conf. cierre».
  cierreSuave: string; // Fondo amarillo de la fila marcada.
  cierreRelleno: string; // Amarillo intenso: relleno del botón marcado.
  sobreCierre: string; // Texto e icono oscuros encima del relleno amarillo.
  velo: string; // Fondo oscurecido detrás de las ventanas.
}

// Paleta clara.
const CLARO: Colores = {
  fondo: '#F2F2F7',
  tarjeta: '#FFFFFF',
  banda: '#E4F0FB',
  texto: '#0F1B2D',
  textoSecundario: '#5E6B7D',
  separador: '#E2E6EC',
  relleno: '#EEF1F5',
  primario: '#1667C9',
  sobrePrimario: '#FFFFFF',
  aviso: '#B95500',
  avisoSuave: '#FFF0E0',
  quincena: '#D84315',
  quincenaSuave: '#FDEBE4',
  grave: '#C62828',
  graveSuave: '#FDE8E8',
  cierre: '#8A6D00',
  cierreSuave: '#FFF6C2',
  cierreRelleno: '#F5C400',
  sobreCierre: '#1F1700',
  velo: 'rgba(10, 20, 35, 0.45)',
};

// Paleta oscura.
const OSCURO: Colores = {
  fondo: '#000000',
  tarjeta: '#1C1C1E',
  banda: '#16304D',
  texto: '#F2F5F9',
  textoSecundario: '#9AA6B6',
  separador: '#2C2F36',
  relleno: '#2A2D33',
  primario: '#4DA3FF',
  sobrePrimario: '#06172B',
  aviso: '#FFA24D',
  avisoSuave: '#3A2410',
  quincena: '#FF8A50',
  quincenaSuave: '#3D1E12',
  grave: '#FF6B6B',
  graveSuave: '#3D1717',
  cierre: '#FFD84D',
  cierreSuave: '#3A3110',
  cierreRelleno: '#FFD84D',
  sobreCierre: '#1F1700',
  velo: 'rgba(0, 0, 0, 0.6)',
};

// Verde de «franquicia aceptada» (se lee con texto blanco en claro y en oscuro).
export const VERDE_FQ = '#1F7A45';

// Espacios estándar (múltiplos de 4).
export const ESPACIO = { xs: 4, s: 8, m: 12, l: 16, xl: 24 } as const;
// Radio de las esquinas.
export const RADIO = { s: 8, m: 12, l: 16 } as const;
// Ancho a partir del cual la lista se ve como tabla (ordenador). Por debajo las columnas no caben y sale la ficha.
export const ANCHO_TABLA = 1100;

// Devuelve los colores del modo actual.
export function useTema(): { colores: Colores; oscuro: boolean } {
  // Modo del sistema.
  const modo = useColorScheme();
  // ¿Oscuro?
  const oscuro = modo === 'dark';
  // Paleta correspondiente.
  return { colores: oscuro ? OSCURO : CLARO, oscuro };
}
