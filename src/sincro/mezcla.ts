// =============================================================================
// MEZCLA A TRES BANDAS (sincronización por internet)
// -----------------------------------------------------------------------------
// Funciones PURAS (no leen ni escriben nada). Para saber quién ha cambiado qué
// se comparan tres fotos de los datos:
//   - base:   lo último que este equipo y internet tenían igual;
//   - local:  lo que hay ahora en este equipo;
//   - remoto: lo que hay ahora en internet.
// Se mezcla ficha a ficha (por su id) en talleres, coches y cerrados.
// =============================================================================

// Texto sin acentos y matrículas sin guiones.
import { limpiarMatricula, normalizar, unirSiniestros } from '@/datos/calculos';
// Tipos.
import type { Coche, Datos, Documento, Taller } from '@/datos/tipos';

// Texto de un valor con las claves ordenadas: dos fichas iguales dan el mismo texto aunque internet
// (jsonb) devuelva sus campos en otro orden. Los campos sin valor (undefined) no cuentan.
export function textoCanonico(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map(textoCanonico).join(',')}]`;
  if (valor && typeof valor === 'object') {
    const objeto = valor as Record<string, unknown>;
    const claves = Object.keys(objeto)
      .filter((clave) => objeto[clave] !== undefined)
      .sort();
    return `{${claves.map((clave) => `${JSON.stringify(clave)}:${textoCanonico(objeto[clave])}`).join(',')}}`;
  }
  return JSON.stringify(valor) ?? 'null';
}

// Fichas por id.
function porId<T extends { id: string }>(lista: T[]): Map<string, T> {
  return new Map(lista.map((ficha) => [ficha.id, ficha]));
}

// Mezcla una lista de fichas.
function mezclarLista<T extends { id: string }>(base: T[], local: T[], remoto: T[]): T[] {
  const deBase = porId(base);
  const deLocal = porId(local);
  const deRemoto = porId(remoto);
  const resultado: T[] = [];
  // Primero las de este equipo, en su orden.
  for (const [id, mia] of deLocal) {
    const antes = deBase.get(id);
    const suya = deRemoto.get(id);
    const sinTocar = antes !== undefined && textoCanonico(mia) === textoCanonico(antes);
    if (suya !== undefined) {
      // Está en los dos lados: si aquí no se ha tocado, gana internet; si se ha tocado, gana este equipo.
      resultado.push(sinTocar ? suya : mia);
    } else if (!sinTocar) {
      // No está en internet: es nueva de aquí, o allí se borró pero aquí se ha cambiado. Se conserva.
      // (Si aquí no se había tocado, es un borrado hecho en otro equipo y desaparece.)
      resultado.push(mia);
    }
  }
  // Después las que solo están en internet.
  for (const [id, suya] of deRemoto) {
    if (deLocal.has(id)) continue;
    const antes = deBase.get(id);
    // Nueva de internet, o borrada aquí pero cambiada allí: se añade. Si allí no se ha tocado, se queda borrada.
    if (antes === undefined || textoCanonico(suya) !== textoCanonico(antes)) resultado.push(suya);
  }
  return resultado;
}

// Mezcla los tres juegos de datos. Con base null (primera vez) es la unión por id: si chocan, gana local.
export function mezclar(base: Datos | null, local: Datos, remoto: Datos): Datos {
  const talleres = mezclarLista<Taller>(base?.talleres ?? [], local.talleres, remoto.talleres);
  const cerrados = mezclarLista<Coche>(base?.cerrados ?? [], local.cerrados ?? [], remoto.cerrados ?? []);
  // Un coche no puede estar a la vez en la lista y en «Cerrados»: se queda en «Cerrados».
  const yaCerrados = new Set(cerrados.map((c) => c.id));
  const coches = mezclarLista<Coche>(base?.coches ?? [], local.coches, remoto.coches).filter((c) => !yaCerrados.has(c.id));
  // Si en un equipo se borró un taller y en otro se le apuntó un coche, el taller vuelve: un coche
  // de la lista siempre tiene que tener taller (si no, no se vería).
  const idsTaller = new Set(talleres.map((t) => t.id));
  const conocidos = porId<Taller>([...(base?.talleres ?? []), ...remoto.talleres, ...local.talleres]);
  for (const coche of coches) {
    const taller = conocidos.get(coche.tallerId);
    if (taller && !idsTaller.has(taller.id)) {
      talleres.push(taller);
      idsTaller.add(taller.id);
    }
  }
  return { talleres, coches, cerrados };
}

// ¿Tienen las dos listas las mismas fichas? El ORDEN no cuenta: cada equipo conserva el suyo y, si
// contara, dos equipos con distinto orden se estarían subiendo cambios el uno al otro sin parar.
function mismasFichas(a: { id: string }[], b: { id: string }[]): boolean {
  if (a.length !== b.length) return false;
  const deB = porId(b);
  return a.every((ficha) => deB.has(ficha.id) && textoCanonico(ficha) === textoCanonico(deB.get(ficha.id)));
}

// ¿Son los mismos datos?
export function mismosDatos(a: Datos, b: Datos): boolean {
  return mismasFichas(a.talleres, b.talleres) && mismasFichas(a.coches, b.coches) && mismasFichas(a.cerrados ?? [], b.cerrados ?? []);
}

// ¿No hay nada apuntado?
export function sinDatos(datos: Datos): boolean {
  return datos.talleres.length + datos.coches.length + (datos.cerrados?.length ?? 0) === 0;
}

// -----------------------------------------------------------------------------
// PRIMERA UNIÓN («Juntar los dos»), sin repetidos
// -----------------------------------------------------------------------------
// Sin base no se sabe qué es nuevo y qué es lo mismo apuntado dos veces (cada
// equipo le puso su id). Aquí se reconoce lo repetido por el nombre del taller y
// por la matrícula del coche. De lo repetido queda UNA ficha, con el id de la de
// internet (así los otros equipos la ven cambiada, no borrada y vuelta a crear).

// Nombre de un taller para compararlo: sin acentos, en mayúsculas y sin espacios dobles.
const claveTaller = (t: Taller) => normalizar(t.nombre).replace(/\s+/g, ' ');

// Une los talleres. «nuevoId» dice, para cada id de antes, con cuál se queda.
function unirTalleres(local: Taller[], remoto: Taller[]): { talleres: Taller[]; nuevoId: Map<string, string> } {
  const nuevoId = new Map<string, string>();
  const unidos = new Map<string, Taller>(); // id que queda → ficha.
  const porNombre = new Map<string, string>(); // nombre → id que queda.
  // Primero los de internet: sus fichas son las que mandan.
  for (const t of remoto) {
    const ya = porNombre.get(claveTaller(t));
    if (ya) {
      const queda = unidos.get(ya)!;
      unidos.set(ya, { ...queda, telefono: queda.telefono || t.telefono });
    } else {
      porNombre.set(claveTaller(t), t.id);
      unidos.set(t.id, t);
    }
    nuevoId.set(t.id, ya ?? t.id);
  }
  // Después los de este equipo: el mismo id o el mismo nombre es el mismo taller.
  for (const t of local) {
    const ya = nuevoId.get(t.id) ?? porNombre.get(claveTaller(t));
    const id = ya ?? t.id;
    const queda = unidos.get(id);
    // Teléfono: el que no esté vacío; si hay dos, el de este equipo. Excedencia: si la tiene alguno.
    unidos.set(id, queda ? { ...queda, telefono: t.telefono || queda.telefono, ...(t.excedencia || queda.excedencia ? { excedencia: true } : null) } : t);
    porNombre.set(claveTaller(t), id);
    nuevoId.set(t.id, id);
  }
  return { talleres: [...unidos.values()], nuevoId };
}

// Funde dos fichas del mismo coche: manda la de este equipo y la de internet rellena lo que falte.
function fundirCoche(local: Coche, remoto: Coche): Coche {
  const resultado: Record<string, unknown> = { ...remoto };
  // Lo que este equipo tiene escrito manda.
  for (const [campo, valor] of Object.entries(local)) {
    if (valor !== undefined && valor !== '') resultado[campo] = valor;
    else if (resultado[campo] === undefined) resultado[campo] = valor;
  }
  // Id: el de internet.
  resultado.id = remoto.id;
  // Siniestros y documentos: todos, sin repetir.
  resultado.siniestros = unirSiniestros(local.siniestros ?? [], remoto.siniestros ?? []);
  const documentos = new Map<string, Documento>([...(remoto.documentos ?? []), ...(local.documentos ?? [])].map((d) => [d.id, d]));
  if (documentos.size) resultado.documentos = [...documentos.values()];
  // Observaciones distintas: se conservan las dos.
  const [mias, suyas] = [local.observaciones ?? '', remoto.observaciones ?? ''];
  resultado.observaciones = !mias || suyas.includes(mias) ? suyas : !suyas || mias.includes(suyas) ? mias : `${mias} / ${suyas}`;
  return resultado as unknown as Coche;
}

// Empareja (de uno en uno) las fichas de este equipo con las de internet que cumplan «iguales».
// Lo emparejado sale de las dos listas y se devuelve fundido.
function emparejar(local: Coche[], remoto: Coche[], iguales: (l: Coche, r: Coche) => boolean): { fundidos: Coche[]; local: Coche[]; remoto: Coche[] } {
  const libres = [...remoto];
  const fundidos: Coche[] = [];
  const sueltos: Coche[] = [];
  for (const mio of local) {
    const i = libres.findIndex((suyo) => iguales(mio, suyo));
    if (i < 0) sueltos.push(mio);
    else fundidos.push(fundirCoche(mio, libres.splice(i, 1)[0]));
  }
  return { fundidos, local: sueltos, remoto: libres };
}

const mismoId = (a: Coche, b: Coche) => a.id === b.id;
// Sin matrícula no se puede saber si es el mismo coche.
const mismaMatricula = (a: Coche, b: Coche) => !!limpiarMatricula(a.matricula) && limpiarMatricula(a.matricula) === limpiarMatricula(b.matricula);
// ¿El abierto entró DESPUÉS de cerrarse el otro? Entonces es una visita nueva, no el mismo caso.
const vueltaNueva = (abierto: Coche, cerrado: Coche) => !!abierto.fechaEntrada && !!cerrado.fechaCierre && abierto.fechaEntrada > cerrado.fechaCierre;

// Junta los datos del equipo y los de internet la primera vez.
export function unirPrimeraVez(local: Datos, remoto: Datos): Datos {
  const { talleres, nuevoId } = unirTalleres(local.talleres, remoto.talleres);
  const reasignar = (lista: Coche[] = []) => lista.map((c) => (nuevoId.has(c.tallerId) ? { ...c, tallerId: nuevoId.get(c.tallerId)! } : c));
  let mios = { coches: reasignar(local.coches), cerrados: reasignar(local.cerrados) };
  let suyos = { coches: reasignar(remoto.coches), cerrados: reasignar(remoto.cerrados) };
  const coches: Coche[] = [];
  const cerrados: Coche[] = [];
  // Empareja una colección de aquí con otra de internet y saca lo emparejado de las dos.
  type Coleccion = 'coches' | 'cerrados';
  const pasada = (aqui: Coleccion, alli: Coleccion, iguales: (l: Coche, r: Coche) => boolean) => {
    const r = emparejar(mios[aqui], suyos[alli], iguales);
    // Si cualquiera de las dos es «Cerrados», el resultado va a «Cerrados».
    (aqui === 'cerrados' || alli === 'cerrados' ? cerrados : coches).push(...r.fundidos);
    mios = { ...mios, [aqui]: r.local };
    suyos = { ...suyos, [alli]: r.remoto };
  };
  // 1) Por id (es la misma ficha), aunque en un lado esté abierta y en el otro cerrada. Va antes que
  //    la matrícula para que un mismo id no acabe en dos sitios.
  for (const [aqui, alli] of [['cerrados', 'cerrados'], ['coches', 'coches'], ['coches', 'cerrados'], ['cerrados', 'coches']] as const) pasada(aqui, alli, mismoId);
  // 2) Por matrícula dentro de la misma colección (mejor la de la misma fecha de entrada). De uno en
  //    uno: si un equipo tiene dos cierres de la misma matrícula, no se pierde ninguno.
  for (const iguales of [(a: Coche, b: Coche) => mismaMatricula(a, b) && a.fechaEntrada === b.fechaEntrada, mismaMatricula]) {
    pasada('cerrados', 'cerrados', iguales);
    pasada('coches', 'coches', iguales);
  }
  // 3) Abierto en un lado y cerrado en el otro: gana «Cerrados» (salvo que sea una visita posterior).
  pasada('coches', 'cerrados', (abierto, cerrado) => mismaMatricula(abierto, cerrado) && !vueltaNueva(abierto, cerrado));
  pasada('cerrados', 'coches', (cerrado, abierto) => mismaMatricula(abierto, cerrado) && !vueltaNueva(abierto, cerrado));
  return {
    talleres,
    // Primero lo fundido, luego lo que solo estaba en este equipo y al final lo que solo estaba en internet.
    coches: [...coches, ...mios.coches, ...suyos.coches],
    cerrados: [...cerrados, ...mios.cerrados, ...suyos.cerrados],
  };
}
