// =============================================================================
// FRANQUICIA Y PIEZAS DE UN PDF ADJUNTADO A UN COCHE
// -----------------------------------------------------------------------------
// Un PDF de carátulas puede traer muchos siniestros de muchos coches: solo se
// miran las carátulas DE ESTE coche (por número de siniestro y, si no, por
// matrícula). Si el PDF no es una carátula, se lee entero.
// =============================================================================

import { limpiarMatricula } from '@/datos/calculos';
import { juntarLecturas, leerFranquicia, type LecturaFranquicia } from '@/datos/franquicia';
import { piezasDeCaratula, type PiezaLeida } from '@/datos/peritaje';
import type { Coche } from '@/datos/tipos';
import { esCaratula, leerFichas } from './interpretarCaratula';

// Las carátulas de este coche dentro de un PDF de carátulas: por número de siniestro y, si no, por matrícula.
function fichasDelCoche(lineas: string[], coche: Pick<Coche, 'matricula' | 'siniestros'>) {
  const fichas = leerFichas(lineas);
  const porSiniestro = fichas.filter((f) => coche.siniestros.includes(f.expediente));
  if (porSiniestro.length) return porSiniestro;
  const matricula = limpiarMatricula(coche.matricula);
  return fichas.filter((f) => !!matricula && limpiarMatricula(f.matriculaPeritar || f.matriculaPoliza) === matricula);
}

// null = son carátulas, pero de otros coches.
export function franquiciaDeLineas(lineas: string[], coche: Pick<Coche, 'matricula' | 'siniestros'>): LecturaFranquicia | null {
  if (!esCaratula(lineas)) return leerFranquicia(lineas.join('\n'));
  const suyas = fichasDelCoche(lineas, coche);
  if (!suyas.length) return null;
  return suyas.map((f) => leerFranquicia(f.lineas.join('\n'))).reduce(juntarLecturas);
}

// Las piezas dañadas que traen las carátulas de este coche (ninguna si el PDF no es una carátula o es de otros).
export function piezasDeLineas(lineas: string[], coche: Pick<Coche, 'matricula' | 'siniestros'>): PiezaLeida[] {
  if (!esCaratula(lineas)) return [];
  return fichasDelCoche(lineas, coche).flatMap((f) => piezasDeCaratula(f.lineas));
}
