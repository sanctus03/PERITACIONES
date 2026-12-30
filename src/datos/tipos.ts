// =============================================================================
// TIPOS DE DATOS
// -----------------------------------------------------------------------------
// Los dos tipos de datos de la app, los mismos que tenía la hoja
// "COCHES PARA CERRAR":
//   - Taller: la banda azul de la hoja (nombre y teléfono).
//   - Coche: cada fila de la hoja (modelo, matrícula, taxi día libre, fecha de
//     entrada, fecha de cita, estado tras semana y observaciones).
// =============================================================================

// Un taller con el que se trabaja.
export interface Taller {
  id: string; // Identificador único (no cambia aunque se cambie el nombre).
  nombre: string; // Nombre del taller, en mayúsculas (por ejemplo "BRASINCA").
  telefono: string; // Teléfono tal y como se escribió (por ejemplo "+34 618 81 63 62").
  excedencia?: boolean; // En excedencia: sus coches no cuentan los días ni dan aviso de 1 semana / 14 días / 1 mes / sin fecha (solo si es true).
}

// Un documento adjunto al expediente de un coche (carátula, rehúse de daños, peritación u otro).
// Aquí solo van los datos del documento; los bytes del archivo viven aparte, en IndexedDB
// (ver documentos.ts), porque el almacenamiento de datos tiene un límite de unos 5 MB.
export type TipoDocumento = 'caratula' | 'rehuse' | 'peritacion' | 'otro';
export interface Documento {
  id: string; // Identificador único (es también la clave del archivo en IndexedDB).
  tipo: TipoDocumento; // Qué es: carátula, rehúse de daños, peritación u otro.
  nombre: string; // Nombre del archivo tal como se adjuntó.
  mime: string; // Tipo del archivo ("application/pdf", "image/jpeg"...), o vacío si no se sabe.
  tamano: number; // Tamaño en bytes.
  fecha: string; // Momento en que se adjuntó (ISO).
  siniestro?: string; // Si el coche tiene varios siniestros, a cuál pertenece (opcional).
}

// Por qué se mandó un coche a «Cerrados», cuando no fue un cierre normal:
//   - 'devuelto': el coche se devolvió («Devolver»).
//   - 'infructuosa': se fue a verlo y la visita no sirvió («Visita infructuosa»).
export const MOTIVOS_CIERRE = ['devuelto', 'infructuosa'] as const;
export type MotivoCierre = (typeof MOTIVOS_CIERRE)[number];

// Texto que se enseña de un motivo de cierre (vacío si es un cierre normal, sin motivo).
export function textoMotivoCierre(motivo?: MotivoCierre): string {
  return motivo === 'devuelto' ? 'Devuelto' : motivo === 'infructuosa' ? 'Visita infructuosa' : '';
}

// Una pieza dañada del peritaje (para la valoración de daños; ver peritaje.ts).
// Sin precios ni horas de pintura.
export const PINTURAS = ['leve', 'media', 'fuerte'] as const;
export type PinturaPieza = (typeof PINTURAS)[number];
export interface PiezaPeritaje {
  id: string; // Identificador único.
  pieza: string; // Nombre de la pieza, en mayúsculas (por ejemplo "PARABRISAS").
  zona?: string; // Zona del coche (por ejemplo "Lateral Izquierdo").
  horas?: number; // Horas de reparación (admite decimales).
  pintura?: PinturaPieza; // Pintura: leve, media o fuerte.
}

// Un coche pendiente de cerrar.
export interface Coche {
  id: string; // Identificador único.
  tallerId: string; // Taller donde está el coche.
  siniestros: string[]; // Números de siniestro tal como se escribieron (varios si el coche tiene más de uno), sin repetidos.
  modelo: string; // Marca y modelo (por ejemplo "PEUGEOT 508").
  matricula: string; // Matrícula sin espacios ni guiones (por ejemplo "7318HRM").
  taxiDiaLibre: string; // Día libre del taxi ("LUNES"...), o vacío si no es taxi.
  fechaEntrada: string; // Fecha de entrada en formato AAAA-MM-DD, o vacío si no se sabe.
  fechaCita: string; // Texto libre, como en la hoja ("LUNES 14-12", "PEND. ACEPTAR FRANQUICIA"...).
  estado: string; // "Estado tras semana": texto libre.
  observaciones: string; // Notas libres.
  creado: string; // Momento en que se apuntó (ISO), para saber el orden real de alta.
  documentos?: Documento[]; // Documentos adjuntos (rehúse, peritación...). Ausente = ninguno.
  fechaCierre?: string; // Solo en los coches de «Cerrados»: día en que se cerró (AAAA-MM-DD). En los recuperados de una copia antigua, el día de esa copia (se puede cambiar a mano).
  motivoCierre?: MotivoCierre; // Solo en «Cerrados»: por qué se cerró (devuelto o visita infructuosa). Ausente = cerrado normal.
  nombreTaller?: string; // Solo en cerrados recuperados cuyo taller ya no existe (tallerId vacío): su nombre, para seguir mostrándolo.
  franquicia?: number | 'sin'; // Importe de la franquicia en €, o 'sin'. Ausente = no se sabe.
  franquiciaAceptada?: boolean; // true = franquicia aceptada (marcada a mano o leída de la carátula).
  franquiciaNoAplica?: boolean; // true = la carátula dice que no se aplica la franquicia (no hay que cobrarla).
  franquiciaCoberturaLunas?: true; // true = aceptada porque es un siniestro de lunas cubierto (va siempre con «aceptada»).
  peritaje?: PiezaPeritaje[]; // Piezas dañadas para la valoración. Ausente = ninguna.
  pendienteTaller?: boolean; // true = «se puede cerrar, a la espera de confirmación del taller» (marca desde la lista). Ausente = no.
}

// Todos los datos de la app juntos (lo que se guarda y lo que va en una copia).
export interface Datos {
  talleres: Taller[]; // Lista de talleres.
  coches: Coche[]; // Lista de coches.
  cerrados?: Coche[]; // Coches cerrados (la carpeta «Cerrados»). Ausente = ninguno.
}

// Días libres posibles de un taxi, en el orden de la semana.
export const DIAS_SEMANA = ['LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES', 'SÁBADO', 'DOMINGO'] as const;
