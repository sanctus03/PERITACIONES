// =============================================================================
// FRANQUICIA DE UN PDF ADJUNTADO A UN COCHE
// -----------------------------------------------------------------------------
// Un PDF de carátulas puede traer muchos siniestros de muchos coches: solo se
// miran las carátulas DE ESTE coche (por número de siniestro y, si no, por
// matrícula). Si el PDF no es una carátula, se lee entero.
// =============================================================================

import { limpiarMatricula } from '@/datos/calculos';
import { juntarLecturas, leerFranquicia, type LecturaFranquicia } from '@/datos/franquicia';
import type { Coche } from '@/datos/tipos';
import { esCaratula, leerFichas } from './interpretarCaratula';

// null = son carátulas, pero de otros coches.
export function franquiciaDeLineas(lineas: string[], coche: Pick<Coche, 'matricula' | 'siniestros'>): LecturaFranquicia | null {
  if (!esCaratula(lineas)) return leerFranquicia(lineas.join('\n'));
  const fichas = leerFichas(lineas);
  const porSiniestro = fichas.filter((f) => coche.siniestros.includes(f.expediente));
  const matricula = limpiarMatricula(coche.matricula);
  const suyas = porSiniestro.length
    ? porSiniestro
    : fichas.filter((f) => !!matricula && limpiarMatricula(f.matriculaPeritar || f.matriculaPoliza) === matricula);
  if (!suyas.length) return null;
  return suyas.map((f) => leerFranquicia(f.lineas.join('\n'))).reduce(juntarLecturas);
}
