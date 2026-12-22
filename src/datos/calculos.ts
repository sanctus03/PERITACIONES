// =============================================================================
// CÁLCULOS (SIN PANTALLAS)
// -----------------------------------------------------------------------------
// Funciones puras que usan las pantallas: ordenar talleres y coches igual que
// en la hoja (A–Z sin tener en cuenta los acentos), contar los días desde la
// cita (o la entrada), los avisos de la hoja ("pasada 1 semana", "+14 días" y "pasado 1 mes"), el
// buscador y la lectura de fechas escritas a mano ("04-12").
// Al ser funciones puras se prueban fácilmente (calculos.test.ts).
// =============================================================================

// Tipos de datos.
import type { Coche, Taller } from './tipos';

// -----------------------------------------------------------------------------
// Texto
// -----------------------------------------------------------------------------

// Pasa un texto a mayúsculas, sin acentos y sin espacios sobrantes (para comparar y buscar).
export function normalizar(texto: string | undefined | null): string {
  // Quitamos los acentos separando la letra de su tilde y borrando la tilde.
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .trim();
}

// Compara dos textos en orden alfabético español, sin tener en cuenta acentos ni mayúsculas.
export function compararTexto(a: string, b: string): number {
  // localeCompare con 'es' ordena la Ñ en su sitio.
  return normalizar(a).localeCompare(normalizar(b), 'es');
}

// Limpia una matrícula: mayúsculas, sin espacios ni guiones ("7318 hrm" → "7318HRM").
export function limpiarMatricula(texto: string): string {
  // Normalizamos y quitamos todo lo que no sea letra o número.
  return normalizar(texto).replace(/[^A-Z0-9]/g, '');
}

// -----------------------------------------------------------------------------
// Números de siniestro
// -----------------------------------------------------------------------------

// Convierte lo escrito en el formulario en la lista de siniestros: se separan por comas, punto y coma,
// espacios, "/" o saltos de línea; se guardan tal como se escribieron, sin repetidos y en el mismo orden.
export function leerSiniestros(texto: string): string[] {
  // Partimos por cualquier separador y quitamos los trozos vacíos.
  const trozos = texto.split(/[\s,;/]+/).filter(Boolean);
  // Sin repetidos (manteniendo el orden).
  return [...new Set(trozos)];
}

// Une varias listas de siniestros en una, sin repetidos y en orden.
export function unirSiniestros(...listas: string[][]): string[] {
  // Aplanamos y quitamos los repetidos.
  return [...new Set(listas.flat())];
}

// Muestra los siniestros en una línea para el formulario: "26030316, 26032758".
export function textoSiniestros(siniestros: string[]): string {
  // Separados por coma y espacio.
  return siniestros.join(', ');
}

// Las versiones antiguas guardaban los siniestros dentro de las observaciones («Siniestros: 1, 2, 3»).
// Esta función los saca de ahí: devuelve los números y las observaciones sin ese fragmento (ni su separador).
export function extraerSiniestrosDeObservaciones(observaciones: string): { siniestros: string[]; observaciones: string } {
  // Números encontrados.
  const siniestros: string[] = [];
  // Quitamos cada fragmento «Siniestro: …» / «Siniestros: …» (llega hasta el siguiente « · » o el fin de línea).
  let resto = observaciones.replace(/Siniestros?:[ \t]*([^·\n]*)/gi, (_, numeros: string) => {
    siniestros.push(...leerSiniestros(numeros));
    return '';
  });
  // Si no había ninguno, no tocamos nada.
  if (siniestros.length === 0 && resto === observaciones) return { siniestros: [], observaciones };
  // Limpiamos los separadores que han quedado sueltos y las líneas en blanco.
  resto = resto
    .replace(/(?:[ \t]*·[ \t]*){2,}/g, ' · ')
    .replace(/[ \t]*·[ \t]*$/gm, '')
    .replace(/^[ \t]*·[ \t]*/gm, '')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{2,}/g, '\n')
    .trim();
  // Resultado.
  return { siniestros: unirSiniestros(siniestros), observaciones: resto };
}

// -----------------------------------------------------------------------------
// Fechas (siempre en hora local, nunca en UTC)
// -----------------------------------------------------------------------------

// Convierte "AAAA-MM-DD" en una fecha local a medianoche (o null si no es válida).
export function leerFechaIso(texto: string): Date | null {
  // Comprobamos el formato.
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  // Si no encaja, no hay fecha.
  if (!partes) return null;
  // Creamos la fecha local.
  const fecha = new Date(Number(partes[1]), Number(partes[2]) - 1, Number(partes[3]));
  // Comprobamos que el día existe (por ejemplo, que no sea 31-02).
  if (fecha.getMonth() !== Number(partes[2]) - 1) return null;
  // Fecha válida.
  return fecha;
}

// Convierte una fecha en "AAAA-MM-DD" (hora local).
export function fechaIso(fecha: Date): string {
  // Año, mes y día con ceros delante.
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
}

// Fecha de hoy a medianoche (hora local).
export function hoy(): Date {
  // Fecha y hora actuales.
  const ahora = new Date();
  // Quitamos la hora.
  return new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
}

// Muestra una fecha "AAAA-MM-DD" como en la hoja: "04-12" (o "04-12-2025" si es de otro año).
export function fechaCorta(iso: string, referencia: Date = hoy()): string {
  // Leemos la fecha.
  const fecha = leerFechaIso(iso);
  // Sin fecha, nada.
  if (!fecha) return '';
  // Día y mes.
  const diaMes = `${String(fecha.getDate()).padStart(2, '0')}-${String(fecha.getMonth() + 1).padStart(2, '0')}`;
  // Si es de otro año, lo añadimos.
  return fecha.getFullYear() === referencia.getFullYear() ? diaMes : `${diaMes}-${fecha.getFullYear()}`;
}

// Lee una fecha escrita a mano: "4-12", "04/12", "04-12-26", "04-12-2026" o "2026-12-04".
// Sin año, se toma el de hoy; si así quedaría a más de 2 meses en el futuro, se entiende el año anterior
// (en diciembre, "15-01" es de este enero... salvo que estemos en enero: entonces sí es de este año).
// Devuelve "AAAA-MM-DD", "" si el texto está vacío, o null si no se entiende.
export function leerFechaEscrita(texto: string, referencia: Date = hoy()): string | null {
  // Quitamos espacios.
  const limpio = texto.trim();
  // Vacío: sin fecha (es válido).
  if (!limpio) return '';
  // Formato ISO directo.
  if (/^\d{4}-\d{2}-\d{2}$/.test(limpio)) return leerFechaIso(limpio) ? limpio : null;
  // Día, mes y año opcional separados por guion, barra o punto.
  const partes = /^(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{2}|\d{4}))?$/.exec(limpio);
  // Si no encaja, no se entiende.
  if (!partes) return null;
  // Día y mes.
  const dia = Number(partes[1]);
  const mes = Number(partes[2]);
  // Año: el escrito (con 2 cifras se entiende 20xx) o el deducido.
  let anio = partes[3] ? Number(partes[3].length === 2 ? `20${partes[3]}` : partes[3]) : referencia.getFullYear();
  // Fecha local.
  let fecha = new Date(anio, mes - 1, dia);
  // Día o mes imposibles.
  if (mes < 1 || mes > 12 || fecha.getMonth() !== mes - 1 || fecha.getDate() !== dia) return null;
  // Sin año escrito y demasiado en el futuro: es del año anterior.
  if (!partes[3] && (fecha.getTime() - referencia.getTime()) / 864e5 > 62) {
    // Restamos un año.
    anio -= 1;
    fecha = new Date(anio, mes - 1, dia);
  }
  // Devolvemos en formato ISO.
  return fechaIso(fecha);
}

// Días que han pasado desde la fecha de entrada (null si no tiene fecha).
export function diasDesdeEntrada(coche: Pick<Coche, 'fechaEntrada'>, referencia: Date = hoy()): number | null {
  // Leemos la fecha.
  const fecha = leerFechaIso(coche.fechaEntrada);
  // Sin fecha, no hay días.
  if (!fecha) return null;
  // Diferencia en días (redondeada por los cambios de hora).
  return Math.round((referencia.getTime() - fecha.getTime()) / 864e5);
}

// Lo mínimo que hace falta de un coche para contar el tiempo: su entrada y, si la hay, su cita.
export type CocheConFechas = Pick<Coche, 'fechaEntrada'> & Partial<Pick<Coche, 'fechaCita'>>;

// De dónde se cuenta el tiempo: de la cita (si se entiende una fecha en ella) o de la entrada.
export type OrigenFecha = 'cita' | 'entrada';

// Busca una fecha dentro del texto libre de la cita («LUNES 30-11», «15/12», «04-12-26», «2026-12-04»...) y la
// devuelve en "AAAA-MM-DD", o null si no hay ninguna («PEND. ACEPTAR FRANQUICIA», «MEDIADOS DICIEMBRE»...).
// Hace falta el patrón día-mes con separador (-, / o .), día 1-31 y mes 1-12, sin cifras pegadas: así no se
// confunden con fechas los teléfonos ni cosas como «2 h».
// Sin año escrito: entre el año anterior, el de la entrada y el siguiente, el que deje la fecha más cerca de la
// entrada («05-01» con entrada el 20-12 es de enero del año que viene; «28-12» con entrada el 03-01 es de
// diciembre del año anterior). Sin fecha de entrada, el año que deje la fecha más cerca de la referencia.
export function leerFechaCita(texto: string, fechaEntrada: string = '', referencia: Date = hoy()): string | null {
  // Texto sin espacios sobrantes.
  const limpio = (texto ?? '').trim();
  if (!limpio) return null;
  // Fecha ISO completa dentro del texto.
  const iso = /(?:^|[^\d/.-])(\d{4})-(\d{2})-(\d{2})(?!\d)/.exec(limpio);
  if (iso) {
    const f = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    return f.getMonth() === Number(iso[2]) - 1 && f.getDate() === Number(iso[3]) ? fechaIso(f) : null;
  }
  // Día, mes y año opcional (2 o 4 cifras), sin números ni separadores pegados por los lados.
  const partes = /(?:^|[^\d/.-])(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{4}|\d{2}))?(?!\d|[-/.]\d)/.exec(limpio);
  if (!partes) return null;
  // Día y mes.
  const dia = Number(partes[1]);
  const mes = Number(partes[2]);
  // Día o mes imposibles.
  if (dia < 1 || dia > 31 || mes < 1 || mes > 12) return null;
  // Con año escrito (2 cifras = 20xx).
  if (partes[3]) {
    const f = new Date(Number(partes[3].length === 2 ? `20${partes[3]}` : partes[3]), mes - 1, dia);
    return f.getMonth() === mes - 1 && f.getDate() === dia ? fechaIso(f) : null;
  }
  // Sin año: comprobamos que el día existe en algún año cercano (29-02 solo en bisiestos).
  const entrada = fechaEntrada ? leerFechaIso(fechaEntrada) : null;
  if (entrada) {
    // Año anterior, el de la entrada o el siguiente: el que deje la fecha más cerca de la entrada.
    let mejor: Date | null = null;
    for (const anio of [entrada.getFullYear() - 1, entrada.getFullYear(), entrada.getFullYear() + 1]) {
      const f = new Date(anio, mes - 1, dia);
      if (f.getMonth() !== mes - 1) continue;
      if (!mejor || Math.abs(f.getTime() - entrada.getTime()) < Math.abs(mejor.getTime() - entrada.getTime())) mejor = f;
    }
    return mejor ? fechaIso(mejor) : null;
  }
  // Sin entrada: el año (anterior, actual o siguiente) que deje la fecha más cerca de la referencia.
  let mejor: Date | null = null;
  for (const anio of [referencia.getFullYear() - 1, referencia.getFullYear(), referencia.getFullYear() + 1]) {
    const f = new Date(anio, mes - 1, dia);
    if (f.getMonth() !== mes - 1) continue;
    if (!mejor || Math.abs(f.getTime() - referencia.getTime()) < Math.abs(mejor.getTime() - referencia.getTime())) mejor = f;
  }
  return mejor ? fechaIso(mejor) : null;
}

// Fecha desde la que se cuenta el tiempo: la de la cita si se entiende, y si no la de entrada.
export function fechaBase(coche: CocheConFechas, referencia: Date = hoy()): { fecha: string | null; origen: OrigenFecha } {
  // ¿Hay una fecha legible en la cita?
  const cita = coche.fechaCita ? leerFechaCita(coche.fechaCita, coche.fechaEntrada, referencia) : null;
  if (cita) return { fecha: cita, origen: 'cita' };
  // Si no, la entrada (null si tampoco tiene).
  return { fecha: leerFechaIso(coche.fechaEntrada) ? coche.fechaEntrada : null, origen: 'entrada' };
}

// Días desde la fecha base (cita o entrada). Negativo si la cita aún no ha llegado; null si no hay ninguna fecha.
export function diasDesdeBase(coche: CocheConFechas, referencia: Date = hoy()): number | null {
  // Fecha base.
  const { fecha } = fechaBase(coche, referencia);
  // Sin fecha, no hay días.
  if (!fecha) return null;
  // Mismo cálculo que desde la entrada.
  return diasDesdeEntrada({ fechaEntrada: fecha }, referencia);
}

// Texto corto con los días: "hoy", "hace 1 día", "hace 5 días".
export function textoDias(dias: number | null): string {
  // Sin fecha.
  if (dias === null) return '';
  // Hoy (o una fecha futura por error).
  if (dias <= 0) return 'hoy';
  // Un día.
  if (dias === 1) return 'hace 1 día';
  // Varios días.
  return `hace ${dias} días`;
}

// Igual que textoDias pero sabiendo de dónde se cuenta: "cita en 3 días", "cita mañana", "cita hoy", "12 días desde cita".
export function textoDiasBase(dias: number | null, origen: OrigenFecha): string {
  // Desde la entrada, como siempre.
  if (origen === 'entrada' || dias === null) return textoDias(dias);
  // Cita futura.
  if (dias < 0) return dias === -1 ? 'cita mañana' : `cita en ${-dias} días`;
  // Cita de hoy.
  if (dias === 0) return 'cita hoy';
  // Cita pasada.
  return dias === 1 ? '1 día desde cita' : `${dias} días desde cita`;
}

// Días exactos para la columna «Aviso»: "12 días", "1 día", "hoy" o "Sin fecha"; con cita, "12 días · cita" o "cita en 3 días".
export function textoDiasExactos(dias: number | null, origen: OrigenFecha = 'entrada'): string {
  // Sin fecha de entrada.
  if (dias === null) return 'Sin fecha';
  // Desde la cita.
  if (origen === 'cita') {
    // Cita futura o de hoy.
    if (dias <= 0) return textoDiasBase(dias, 'cita');
    // Cita pasada.
    return `${dias === 1 ? '1 día' : `${dias} días`} · cita`;
  }
  // Hoy (o una fecha futura por error).
  if (dias <= 0) return 'hoy';
  // Un día o varios.
  return dias === 1 ? '1 día' : `${dias} días`;
}

// Aviso de la hoja para un coche (las columnas "AVISO TRAS SEMANA" y "AVISO TRAS UN MES").
export type Aviso = 'sin-fecha' | 'mes' | 'quincena' | 'semana' | null;

// Calcula el aviso contando desde la fecha de la cita (si se entiende) o, si no, desde la entrada:
// sin ninguna fecha, pasado 1 mes (mismo día del mes siguiente), 14 días o más, o pasada 1 semana (7 días o más).
// Son tramos que no se solapan (manda el más grave): semana = 7 a 13 días; quincena = 14 días hasta antes del mes.
// Una cita futura no da aviso. Si el taller del coche está en excedencia, nunca da aviso (null).
export function avisoCoche(coche: CocheConFechas, referencia: Date = hoy(), excedencia = false): Aviso {
  // Taller en excedencia: no se cuenta el tiempo ni hay aviso.
  if (excedencia) return null;
  // Leemos la fecha base.
  const base = fechaBase(coche, referencia).fecha;
  const fecha = base ? leerFechaIso(base) : null;
  // Sin ninguna fecha.
  if (!fecha) return 'sin-fecha';
  // Mismo día del mes siguiente (como EDATE en la hoja; si no existe, el último día de ese mes).
  const unMes = new Date(fecha.getFullYear(), fecha.getMonth() + 1, 1);
  unMes.setDate(Math.min(fecha.getDate(), new Date(unMes.getFullYear(), unMes.getMonth() + 1, 0).getDate()));
  // Pasado un mes.
  if (referencia.getTime() >= unMes.getTime()) return 'mes';
  // Días contados.
  const dias = diasDesdeBase(coche, referencia) ?? 0;
  // 14 días o más (sin llegar al mes).
  if (dias >= 14) return 'quincena';
  // Pasada una semana.
  if (dias >= 7) return 'semana';
  // Sin aviso.
  return null;
}

// Texto de cada aviso.
export const TEXTO_AVISO: Record<Exclude<Aviso, null>, string> = {
  'sin-fecha': 'Sin fecha de entrada',
  mes: 'Pasado 1 mes',
  quincena: '+14 días',
  semana: 'Pasada 1 semana',
};

// -----------------------------------------------------------------------------
// Buscar y ordenar
// -----------------------------------------------------------------------------

// ¿El coche coincide con lo buscado? Busca en todo: siniestros, modelo, matrícula, taller, cita, estado, observaciones...
export function cocheCoincide(coche: Coche, taller: Taller | undefined, busqueda: string): boolean {
  // Lo buscado, normalizado y sin espacios.
  const buscado = normalizar(busqueda).replace(/\s/g, '');
  // Sin búsqueda, todo coincide.
  if (!buscado) return true;
  // Todo el texto del coche junto, sin espacios.
  const texto = normalizar(
    [...(coche.siniestros ?? []), coche.modelo, coche.matricula, coche.taxiDiaLibre, coche.fechaCita, coche.estado, coche.observaciones, taller?.nombre, coche.nombreTaller, taller?.telefono].join(' '),
  ).replace(/\s/g, '');
  // Coincide si contiene lo buscado.
  return texto.includes(buscado);
}

// Un grupo de la vista "Por taller": el taller y sus coches.
export interface GrupoTaller {
  taller: Taller; // El taller.
  coches: Coche[]; // Sus coches (por fecha de entrada).
}

// Orden por fecha de entrada: los más antiguos primero, los que no tienen fecha al final y, a igual fecha, por modelo.
export function compararPorEntrada(a: Coche, b: Coche): number {
  // '9999' manda al final los que no tienen fecha.
  return (a.fechaEntrada || '9999').localeCompare(b.fechaEntrada || '9999') || compararTexto(a.modelo, b.modelo);
}

// Agrupa los coches por taller, como la hoja: talleres A–Z y, dentro, coches por fecha de entrada (orden fijo).
// Con búsqueda, solo salen los talleres con coches que coinciden (o cuyo nombre o teléfono coincide).
// Sin búsqueda, los talleres sin coches salen solo si se pide (mostrarVacios).
export function agruparPorTaller(talleres: Taller[], coches: Coche[], busqueda: string, mostrarVacios: boolean): GrupoTaller[] {
  // Talleres por id, para encontrarlos rápido.
  const porId = new Map(talleres.map((taller) => [taller.id, taller]));
  // Coches de cada taller.
  const grupos = new Map<string, Coche[]>();
  // Repartimos los coches que coinciden con la búsqueda.
  for (const coche of coches) {
    // Si no coincide, lo saltamos.
    if (!cocheCoincide(coche, porId.get(coche.tallerId), busqueda)) continue;
    // Lo añadimos a su taller.
    grupos.set(coche.tallerId, [...(grupos.get(coche.tallerId) ?? []), coche]);
  }
  // ¿Hay búsqueda?
  const hayBusqueda = normalizar(busqueda) !== '';
  // Talleres que se muestran.
  const resultado: GrupoTaller[] = [];
  // Recorremos los talleres en orden alfabético.
  for (const taller of [...talleres].sort((a, b) => compararTexto(a.nombre, b.nombre))) {
    // Sus coches, por fecha de entrada (los que llevan más tiempo arriba; sin fecha, al final).
    const lista = (grupos.get(taller.id) ?? []).sort(compararPorEntrada);
    // ¿Coincide el nombre o el teléfono del taller con lo buscado?
    const nombreCoincide = hayBusqueda && normalizar(`${taller.nombre} ${taller.telefono}`).replace(/\s/g, '').includes(normalizar(busqueda).replace(/\s/g, ''));
    // Decidimos si se muestra.
    if (lista.length > 0 || nombreCoincide || (!hayBusqueda && mostrarVacios)) resultado.push({ taller, coches: lista });
  }
  // Coches cuyo taller ya no existe (no debería pasar, pero así nunca se pierden).
  const huerfanos = [...grupos.entries()].filter(([id]) => !porId.has(id)).flatMap(([, lista]) => lista);
  // Si hay, los ponemos al final en un grupo propio.
  if (huerfanos.length > 0) resultado.push({ taller: { id: '', nombre: '(SIN TALLER)', telefono: '' }, coches: huerfanos.sort(compararPorEntrada) });
  // Resultado.
  return resultado;
}

// Columnas por las que se puede ordenar la tabla de coches abiertos.
export type ColumnaOrden = 'siniestro' | 'taller' | 'modelo' | 'matricula' | 'taxi' | 'entrada' | 'cita' | 'aviso' | 'observaciones' | 'marca';
// Sentido del orden.
export type SentidoOrden = 'asc' | 'desc';
// Orden elegido (columna y sentido).
export interface Orden {
  columna: ColumnaOrden;
  sentido: SentidoOrden;
}
// Orden por defecto: por taller A–Z (así la tabla se ve agrupada por taller).
export const ORDEN_INICIAL: Orden = { columna: 'taller', sentido: 'asc' };

// Valor por el que se ordena un coche en una columna: texto o número; null = sin valor (siempre va al final).
function valorOrden(coche: Coche, taller: Taller | undefined, columna: ColumnaOrden, referencia: Date): string | number | null {
  // Texto sin acentos; vacío = sin valor.
  const texto = (t: string | undefined) => normalizar(t) || null;
  switch (columna) {
    case 'siniestro': {
      // Primer siniestro, como número (sin letras ni guiones); si no tiene cifras, sin valor.
      const cifras = (coche.siniestros?.[0] ?? '').replace(/\D/g, '');
      return cifras ? Number(cifras) : null;
    }
    case 'taller':
      return texto(taller?.nombre ?? coche.nombreTaller);
    case 'modelo':
      return texto(coche.modelo);
    case 'matricula':
      return texto(coche.matricula);
    case 'taxi':
      return texto(coche.taxiDiaLibre);
    case 'observaciones':
      return texto(coche.observaciones);
    case 'entrada':
      return leerFechaIso(coche.fechaEntrada) ? coche.fechaEntrada : null;
    case 'cita':
      return coche.fechaCita ? leerFechaCita(coche.fechaCita, coche.fechaEntrada, referencia) : null;
    case 'aviso':
      // Días contados; en excedencia no se cuentan.
      return taller?.excedencia ? null : diasDesdeBase(coche, referencia);
    case 'marca':
      // Marcados primero (en sentido ascendente).
      return coche.pendienteTaller ? 0 : 1;
  }
}

// Compara dos valores del mismo tipo (texto con orden español, o números).
function compararValores(a: string | number, b: string | number): number {
  return typeof a === 'number' && typeof b === 'number' ? a - b : compararTexto(String(a), String(b));
}

// Ordena los coches por una columna. Los coches sin valor en esa columna van siempre al final (en cualquier sentido).
// A igual valor, desempata por taller A–Z y luego por fecha de entrada (los más antiguos primero, sin fecha al final).
// No cambia la lista original ni filtra (la búsqueda se aplica antes).
export function ordenarCoches(coches: Coche[], talleres: Taller[], columna: ColumnaOrden, sentido: SentidoOrden, referencia: Date = hoy()): Coche[] {
  // Talleres por id.
  const porId = new Map(talleres.map((taller) => [taller.id, taller]));
  // Signo según el sentido.
  const signo = sentido === 'asc' ? 1 : -1;
  // Valores calculados una sola vez por coche.
  const filas = coches.map((coche) => {
    const taller = porId.get(coche.tallerId);
    return { coche, valor: valorOrden(coche, taller, columna, referencia), taller: valorOrden(coche, taller, 'taller', referencia) };
  });
  // Orden estable.
  filas.sort((a, b) => {
    // Sin valor, al final siempre.
    if (a.valor === null && b.valor !== null) return 1;
    if (a.valor !== null && b.valor === null) return -1;
    if (a.valor !== null && b.valor !== null) {
      const c = compararValores(a.valor, b.valor);
      if (c !== 0) return c * signo;
    }
    // Desempate: taller A–Z (sin taller al final) y fecha de entrada.
    if (a.taller !== b.taller) {
      if (a.taller === null) return 1;
      if (b.taller === null) return -1;
      const c = compararValores(a.taller, b.taller);
      if (c !== 0) return c;
    }
    return compararPorEntrada(a.coche, b.coche);
  });
  return filas.map((f) => f.coche);
}

const COLUMNAS_VALIDAS: ColumnaOrden[] = ['siniestro', 'taller', 'modelo', 'matricula', 'taxi', 'entrada', 'cita', 'aviso', 'observaciones', 'marca'];

// Lee el orden guardado en las preferencias (de cualquier versión). Las preferencias antiguas traían la vista «taller» o
// «fecha» (esta última equivale a ordenar por entrada) y no traían orden: se migran sin perder nada. Nunca falla.
export function leerOrdenGuardado(texto: string | null | undefined): Orden {
  let p: { vista?: unknown; orden?: { columna?: unknown; sentido?: unknown } } = {};
  try {
    const leido: unknown = texto ? JSON.parse(texto) : {};
    if (leido && typeof leido === 'object') p = leido as typeof p;
  } catch {
    // Texto roto: valores por defecto.
  }
  const columna = COLUMNAS_VALIDAS.find((c) => c === p.orden?.columna);
  if (columna) return { columna, sentido: p.orden?.sentido === 'desc' ? 'desc' : 'asc' };
  return p.vista === 'fecha' ? { columna: 'entrada', sentido: 'asc' } : ORDEN_INICIAL;
}

// Vista de lista guardada en las preferencias: «taller» (Por taller, orden fijo) o «coches» (tabla ordenable).
// Las preferencias antiguas con la vista «taller» vuelven a abrir «Por taller»; «fecha» y lo demás, la tabla de coches.
export function leerVistaGuardada(texto: string | null | undefined): { vista: 'coches' | 'taller'; ocultarVacios: boolean } {
  let p: { vista?: unknown; ocultarVacios?: unknown } = {};
  try {
    const leido: unknown = texto ? JSON.parse(texto) : {};
    if (leido && typeof leido === 'object') p = leido as typeof p;
  } catch {
    // Texto roto: valores por defecto.
  }
  return { vista: p.vista === 'taller' ? 'taller' : 'coches', ocultarVacios: p.ocultarVacios === true };
}

// Pone fecha de cierre a un coche cerrado que no la tiene: la que traía (o el antiguo «cierreAproximado», que ya no existe) o, si no, «porDefecto».
// Quita «cierreAproximado». Se usa al migrar datos guardados y al leer copias antiguas.
export function conFechaCierre(coche: Coche & { cierreAproximado?: string }, porDefecto: string): Coche {
  const { cierreAproximado, ...resto } = coche;
  return { ...resto, fechaCierre: coche.fechaCierre || cierreAproximado || porDefecto };
}

// Coches cerrados que coinciden con la búsqueda, del cerrado más reciente al más antiguo.
export function ordenarCerrados(cerrados: Coche[], talleres: Taller[], busqueda: string): Coche[] {
  const porId = new Map(talleres.map((taller) => [taller.id, taller]));
  return cerrados
    .filter((coche) => cocheCoincide(coche, porId.get(coche.tallerId), busqueda))
    .sort((a, b) => (b.fechaCierre ?? '').localeCompare(a.fechaCierre ?? ''));
}

// -----------------------------------------------------------------------------
// Totales y filtro por aviso (las fichas de arriba de la pantalla)
// -----------------------------------------------------------------------------

// Filtro que se activa tocando una ficha de totales: solo "+1 semana", "+14 días" o "+1 mes" (cada una, solo su tramo).
export type FiltroAviso = 'semana' | 'quincena' | 'mes' | 'taller' | null; // 'taller' = solo los marcados «espera confirmación del taller».

// Totales que se ven arriba. Se calculan siempre a partir de los coches: nunca se escriben a mano.
export interface Totales {
  coches: number; // Todos los coches.
  semana: number; // Con aviso de 1 semana (7 a 13 días).
  quincena: number; // Con 14 días o más (aún sin llegar al mes).
  mes: number; // Con aviso de 1 mes.
  sinFecha: number; // Sin fecha de entrada.
  esperaTaller: number; // Marcados «se puede cerrar, espera confirmación del taller».
  talleres: number; // Talleres que tienen al menos un coche.
}

// Ids de los talleres en excedencia (sus coches no cuentan el tiempo ni dan aviso).
export function idsExcedencia(talleres: Taller[]): Set<string> {
  return new Set(talleres.filter((t) => t.excedencia === true).map((t) => t.id));
}

// Cuenta los totales de una lista de coches (los de talleres en excedencia no suman en avisos ni «sin fecha»).
export function calcularTotales(coches: Coche[], referencia: Date = hoy(), enExcedencia: ReadonlySet<string> = new Set()): Totales {
  // Contadores.
  let semana = 0;
  let quincena = 0;
  let mes = 0;
  let sinFecha = 0;
  let esperaTaller = 0;
  // Talleres distintos con coches.
  const conCoches = new Set<string>();
  // Recorremos los coches.
  for (const coche of coches) {
    // Su aviso.
    const aviso = avisoCoche(coche, referencia, enExcedencia.has(coche.tallerId));
    if (aviso === 'semana') semana += 1;
    else if (aviso === 'quincena') quincena += 1;
    else if (aviso === 'mes') mes += 1;
    else if (aviso === 'sin-fecha') sinFecha += 1;
    // ¿Marcado como pendiente del taller?
    if (coche.pendienteTaller) esperaTaller += 1;
    // Su taller.
    if (coche.tallerId) conCoches.add(coche.tallerId);
  }
  // Resultado.
  return { coches: coches.length, semana, quincena, mes, sinFecha, esperaTaller, talleres: conCoches.size };
}

// Deja solo los coches con el aviso pedido (sin filtro, devuelve todos).
export function filtrarPorAviso(coches: Coche[], filtro: FiltroAviso, referencia: Date = hoy(), enExcedencia: ReadonlySet<string> = new Set()): Coche[] {
  // Sin filtro, todo.
  if (!filtro) return coches;
  // «taller»: solo los marcados a la espera del taller (no depende de la fecha).
  if (filtro === 'taller') return coches.filter((coche) => !!coche.pendienteTaller);
  // Solo los que tienen ese aviso.
  return coches.filter((coche) => avisoCoche(coche, referencia, enExcedencia.has(coche.tallerId)) === filtro);
}

// Coches de la pantalla «Avisos» repartidos en sus tres niveles.
export interface CochesConAviso {
  mes: Coche[]; // 1 mes o más.
  quincena: Coche[]; // De 14 días hasta antes del mes.
  semana: Coche[]; // De 7 a 13 días.
}

// Los coches de la pantalla «Avisos»: cada uno sale solo en su nivel más alto («+1 mes», «+14 días» o «+1 semana»),
// cada lista por días de más a menos. Quedan fuera los de talleres en excedencia, las citas futuras, los de menos de
// 7 días y los que no tienen ninguna fecha. Los marcados «conf. cierre» siguen saliendo (aún están abiertos).
export function cochesConAviso(coches: Coche[], talleres: Taller[], referencia: Date = hoy()): CochesConAviso {
  const enExcedencia = idsExcedencia(talleres);
  const de = (aviso: keyof CochesConAviso) =>
    ordenarCoches(
      coches.filter((c) => avisoCoche(c, referencia, enExcedencia.has(c.tallerId)) === aviso),
      talleres,
      'aviso',
      'desc',
      referencia,
    );
  return { mes: de('mes'), quincena: de('quincena'), semana: de('semana') };
}

// Los coches que llevan exactamente los mismos días.
export interface GrupoDias {
  dias: number; // Días contados (desde la cita o la entrada).
  coches: Coche[]; // Coches con esos días.
}

// Separa una lista de coches por número exacto de días, de más a menos; dentro de cada número se respeta el orden
// recibido. No salen los de talleres en excedencia, las citas futuras ni los que no tienen ninguna fecha.
export function agruparPorDias(coches: Coche[], referencia: Date = hoy(), enExcedencia: ReadonlySet<string> = new Set()): GrupoDias[] {
  // Coches de cada número de días.
  const grupos = new Map<number, Coche[]>();
  for (const coche of coches) {
    // En excedencia no se cuentan los días.
    if (enExcedencia.has(coche.tallerId)) continue;
    const dias = diasDesdeBase(coche, referencia);
    // Sin fecha o con la cita aún por llegar.
    if (dias === null || dias < 0) continue;
    grupos.set(dias, [...(grupos.get(dias) ?? []), coche]);
  }
  // De más a menos días.
  return [...grupos.entries()].sort(([a], [b]) => b - a).map(([dias, lista]) => ({ dias, coches: lista }));
}

// Busca otro coche con la misma matrícula (para avisar de repetidos al apuntar).
export function buscarMatriculaRepetida(coches: Coche[], matricula: string, idPropio: string | null): Coche | undefined {
  // Matrícula limpia.
  const limpia = limpiarMatricula(matricula);
  // Sin matrícula, no hay repetidos.
  if (!limpia) return undefined;
  // El primero que coincida y no sea el propio coche.
  return coches.find((coche) => coche.id !== idPropio && limpiarMatricula(coche.matricula) === limpia);
}

// Crea un identificador único corto.
export function crearId(prefijo: string): string {
  // Momento actual y un trozo al azar, en base 36.
  return `${prefijo}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

// -----------------------------------------------------------------------------
// Emparejar talleres por nombre (al importar)
// -----------------------------------------------------------------------------

// Palabras que no distinguen un taller de otro (genéricas, artículos y formas legales).
const PALABRAS_VACIAS = new Set(['TALLER', 'TALLERES', 'DE', 'LA', 'EL', 'LOS', 'LAS', 'Y', 'IG', 'DEL', 'S', 'L', 'A', 'SL', 'SA', 'SLU']);

// Palabras significativas del nombre de un taller: sin acentos, en mayúsculas, sin lo que va entre paréntesis
// (suele ser el nombre del dueño), sin signos, sin formas legales (S.L., S.A.) ni palabras genéricas.
export function palabrasDeTaller(nombre: string): string[] {
  // Sin paréntesis ni signos de puntuación (se convierten en espacios).
  const limpio = normalizar(nombre)
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^A-Z0-9]+/g, ' ');
  // Palabras sin repetir y sin las vacías.
  return [...new Set(limpio.split(' ').filter((p) => p && !PALABRAS_VACIAS.has(p)))];
}

// Busca entre los talleres existentes el que corresponde a un nombre importado (o undefined si ninguno claro).
// Casa si las palabras del más corto están todas en el más largo («SANYUS» y «SANYUS MOTOR»), o si la primera
// palabra significativa es la misma y tiene 4 letras o más. Gana el que comparte más palabras; con empate no se
// elige ninguno (mejor un taller nuevo que mezclar dos distintos).
export function emparejarTaller(nombre: string, existentes: Pick<Taller, 'id' | 'nombre'>[]): string | undefined {
  // Palabras del nombre importado.
  const mias = palabrasDeTaller(nombre);
  if (mias.length === 0) return undefined;
  // Mejor puntuación y quiénes la tienen.
  let mejor = 0;
  let ganadores: string[] = [];
  for (const taller of existentes) {
    const suyas = palabrasDeTaller(taller.nombre);
    if (suyas.length === 0) continue;
    // Palabras compartidas.
    const comunes = mias.filter((p) => suyas.includes(p)).length;
    if (comunes === 0) continue;
    // ¿El conjunto más pequeño está dentro del otro?
    const incluido = comunes === Math.min(mias.length, suyas.length);
    // ¿Misma primera palabra significativa, de 4 letras o más?
    const mismaPrimera = mias[0] === suyas[0] && mias[0].length >= 4;
    if (!incluido && !mismaPrimera) continue;
    // Nos quedamos con los que más comparten.
    if (comunes > mejor) {
      mejor = comunes;
      ganadores = [taller.id];
    } else if (comunes === mejor) ganadores.push(taller.id);
  }
  // Un solo ganador claro.
  return ganadores.length === 1 ? ganadores[0] : undefined;
}
