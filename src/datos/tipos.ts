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
  pendienteTaller?: boolean; // true = «se puede cerrar, a la espera de confirmación del taller» (marca desde la lista). Ausente = no.
}

// Todos los datos de la app juntos (lo que se guarda y lo que va en una copia).
export interface Datos {
  talleres: Taller[]; // Lista de talleres.
  coches: Coche[]; // Lista de coches.
}

// Días libres posibles de un taxi, en el orden de la semana.
export const DIAS_SEMANA = ['LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES', 'SÁBADO', 'DOMINGO'] as const;
