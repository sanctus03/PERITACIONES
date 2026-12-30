// =============================================================================
// CARÁTULAS EN EL EXPEDIENTE DE CADA COCHE
// -----------------------------------------------------------------------------
// Lo que no se ve de la carátula:
//   - Al importar un PDF de carátulas: qué páginas van a cada coche, con qué
//     nombre, y cuál sustituye (la del mismo siniestro, para no duplicar).
//   - Al subir la carátula de un coche nuevo: qué campos vacíos se rellenan.
// =============================================================================

import { useAlmacen } from '@/datos/almacen';
import { emparejarTaller, fechaCorta, normalizar, textoSiniestros } from '@/datos/calculos';
import { almacenBlobs, crearIdDocumento, pedirAlmacenamientoPersistente } from '@/datos/documentos';
import type { Documento, PiezaPeritaje, Taller } from '@/datos/tipos';
import type { PaginasCaratula, ResultadoImportar } from './leerTabla';
import { recortarPdf } from './recortarPdf';

// Una carátula que hay que guardar en un coche.
export interface CaratulaPorGuardar extends PaginasCaratula {
  cocheId: string;
  nombre: string; // Nombre del documento.
}

// «Carátula <siniestro>.pdf» o, sin siniestro, «Carátula <matrícula>.pdf».
export function nombreCaratula(siniestro: string, matricula: string): string {
  return `Carátula ${siniestro || matricula}.pdf`;
}

// Junta las fichas de un mismo coche y siniestro y les pone su coche (las de coches que no se han importado se ignoran).
export function planificarCaratulas(fichas: PaginasCaratula[], idsPorMatricula: Record<string, string>): CaratulaPorGuardar[] {
  const plan = new Map<string, CaratulaPorGuardar>();
  for (const { matricula, siniestro, paginas } of fichas) {
    const cocheId = idsPorMatricula[matricula];
    if (!cocheId) continue;
    const clave = `${cocheId}|${siniestro}`;
    const previa = plan.get(clave);
    plan.set(clave, {
      cocheId,
      matricula,
      siniestro,
      nombre: nombreCaratula(siniestro, matricula),
      paginas: [...new Set([...(previa?.paginas ?? []), ...paginas])].sort((a, b) => a - b),
    });
  }
  return [...plan.values()];
}

// Documentos del coche que la carátula nueva sustituye: las carátulas del mismo siniestro
// (sin siniestro, las que no tienen ninguno y se llaman igual).
export function caratulasSustituidas(documentos: Documento[], nueva: Pick<CaratulaPorGuardar, 'siniestro' | 'nombre'>): Documento[] {
  return documentos.filter((d) => d.tipo === 'caratula' && (nueva.siniestro ? d.siniestro === nueva.siniestro : !d.siniestro && d.nombre === nueva.nombre));
}

// Recorta y guarda cada carátula en su coche. Si no se puede recortar, guarda el PDF entero.
// Devuelve en cuántos coches se ha guardado y en cuántos ha fallado alguna.
export async function guardarCaratulas(pdf: Uint8Array, plan: CaratulaPorGuardar[], recortar = recortarPdf): Promise<{ guardadas: number; fallidas: number }> {
  const almacen = almacenBlobs();
  if (!almacen) return { guardadas: 0, fallidas: 0 };
  const guardadas = new Set<string>();
  const fallidas = new Set<string>();
  for (const { cocheId, siniestro, nombre, paginas } of plan) {
    try {
      let bytes = pdf;
      try {
        bytes = await recortar(pdf, paginas);
      } catch (e) {
        // PDF cifrado o raro: va entero.
        console.warn('No se pudo recortar la carátula; se guarda el PDF entero.', e);
      }
      const archivo = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
      const id = crearIdDocumento();
      await almacen.guardar(id, archivo);
      // El coche se lee ahora: puede haber cambiado mientras se recortaba.
      const coche = useAlmacen.getState().coches.find((c) => c.id === cocheId);
      const sustituidas = caratulasSustituidas(coche?.documentos ?? [], { siniestro, nombre });
      const ok = useAlmacen.getState().anadirDocumento(cocheId, {
        id,
        tipo: 'caratula',
        nombre,
        mime: 'application/pdf',
        tamano: archivo.size,
        fecha: new Date().toISOString(),
        ...(siniestro ? { siniestro } : null),
      });
      if (!ok) {
        await almacen.borrar(id);
        continue;
      }
      for (const vieja of sustituidas) useAlmacen.getState().borrarDocumento(cocheId, vieja.id);
      guardadas.add(cocheId);
    } catch {
      fallidas.add(cocheId);
    }
  }
  if (guardadas.size) pedirAlmacenamientoPersistente();
  return { guardadas: guardadas.size, fallidas: fallidas.size };
}

// Campos del formulario de coche nuevo que puede rellenar una carátula.
export interface CamposCaratula {
  matricula: string;
  modelo: string;
  siniestros: string;
  fecha: string; // Fecha de entrada tal como está escrita.
  tallerId: string;
  buscaTaller: string; // Lo escrito en el buscador de talleres.
  peritaje?: PiezaPeritaje[]; // Piezas del peritaje (la carátula solo las pone si no hay ninguna).
  telefonoTaller?: string; // Teléfono del taller nuevo (solo como cambio, si la carátula trae un taller que no existe).
}

// Qué poner en el formulario con lo leído de una carátula: SOLO lo que esté vacío.
// «fechaPorDefecto»: la que el formulario pone sola (hoy), que cuenta como vacía.
export function rellenarDesdeCaratula(
  campos: CamposCaratula,
  leido: ResultadoImportar,
  talleres: Pick<Taller, 'id' | 'nombre'>[],
  fechaPorDefecto: string,
): { cambios: Partial<CamposCaratula>; texto: string } {
  // El coche de la carátula: el de la matrícula escrita o, sin ella, el único que traiga.
  const escrita = normalizar(campos.matricula).replace(/[^A-Z0-9]/g, '');
  const coche = escrita ? leido.coches.find((c) => c.matricula === escrita) : leido.coches.length === 1 ? leido.coches[0] : undefined;
  if (!coche) {
    const motivo = escrita ? 'La carátula es de otra matrícula' : 'El PDF trae varios coches o ninguno';
    return { cambios: {}, texto: `${motivo}: no se ha rellenado nada.` };
  }
  const cambios: Partial<CamposCaratula> = {};
  const puestos: string[] = [];
  const poner = (campo: Exclude<keyof CamposCaratula, 'peritaje'>, valor: string, nombre: string) => {
    cambios[campo] = valor;
    puestos.push(nombre);
  };
  if (!campos.matricula.trim()) poner('matricula', coche.matricula, 'matrícula');
  if (!campos.modelo.trim() && coche.modelo) poner('modelo', coche.modelo, 'modelo');
  if (!campos.siniestros.trim() && coche.siniestros.length) poner('siniestros', textoSiniestros(coche.siniestros), 'siniestro');
  if ((!campos.fecha.trim() || campos.fecha === fechaPorDefecto) && coche.fechaEntrada) poner('fecha', fechaCorta(coche.fechaEntrada), 'fecha de entrada');
  // El taller, solo si no se ha elegido ni escrito ninguno y ya existe.
  let aviso = '';
  const nombre = leido.talleres.find((t) => t.id === coche.tallerId)?.nombre;
  if (!campos.tallerId && !campos.buscaTaller.trim() && nombre && nombre !== 'SIN TALLER') {
    const idTaller = talleres.find((t) => normalizar(t.nombre) === normalizar(nombre))?.id ?? emparejarTaller(nombre, talleres);
    if (idTaller) poner('tallerId', idTaller, 'taller');
    else {
      // No existe: se deja escrito como taller nuevo, con su teléfono, para crearlo al guardar.
      cambios.buscaTaller = nombre;
      const telefono = leido.talleres.find((t) => t.id === coche.tallerId)?.telefono;
      if (telefono) cambios.telefonoTaller = telefono;
      aviso = ` El taller «${nombre}» no está en tus talleres: se creará al guardar.`;
    }
  }
  // Las piezas dañadas, al peritaje (si aún no tiene ninguna).
  let piezas = '';
  if (!campos.peritaje?.length && coche.peritaje?.length) {
    cambios.peritaje = coche.peritaje;
    piezas = `${coche.peritaje.length} ${coche.peritaje.length === 1 ? 'pieza' : 'piezas'} al peritaje`;
  }
  const lista = [puestos.join(', '), piezas].filter(Boolean).join(' y ');
  return { cambios, texto: (lista ? `Rellenado con la carátula: ${lista}.` : 'No había campos vacíos que rellenar.') + aviso };
}
