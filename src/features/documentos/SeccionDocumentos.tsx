// =============================================================================
// SECCIÓN «DOCUMENTOS» DE UN COCHE
// -----------------------------------------------------------------------------
// Botones para adjuntar la carátula, un rehúse de daños, una peritación u otro documento, y la
// lista de lo ya adjuntado (abrir, descargar, quitar con «Deshacer»). La usan el
// formulario del coche y la ventana de documentos que se abre desde la lista.
// Los archivos se guardan en IndexedDB (ver documentos.ts) y, con una cuenta
// abierta, también en internet para verlos en los demás equipos (ver src/sincro).
// Solo se muestra en la web.
// =============================================================================

import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

// Almacén y archivos.
import { useAlmacen } from '@/datos/almacen';
import {
  abrirDocumento,
  crearIdDocumento,
  descargarDocumento,
  almacenBlobs,
  elegirArchivos,
  pedirAlmacenamientoPersistente,
  puedeAdjuntar,
  TAMANO_MAXIMO_DOCUMENTO,
  textoTamano,
  TEXTO_TIPO_DOCUMENTO,
} from '@/datos/documentos';
import type { Documento, TipoDocumento } from '@/datos/tipos';
// Franquicia (y piezas) leídas de los PDF que se adjuntan.
import { textoFranquicia } from '@/datos/franquicia';
import { franquiciaDeLineas, piezasDeLineas } from '@/features/importar/franquiciaPdf';
import { lineasDeTexto } from '@/features/importar/interpretarCaratula';
import { leerPdfBytes } from '@/features/importar/leerPdf';
// Componentes y tema.
import { Boton, Chip } from '@/compartido/componentes';
import { ESPACIO, RADIO, useTema } from '@/compartido/tema';

// Propiedades.
interface Props {
  cocheId: string | null; // Coche al que se adjunta (null = coche aún sin guardar).
  soloLectura?: boolean; // true = coche cerrado: se pueden abrir y descargar, pero no adjuntar ni quitar.
}

// Fecha ISO → «dd-mm-aaaa».
function fechaDocumento(iso: string): string {
  return iso.slice(0, 10).split('-').reverse().join('-');
}

// Sección de documentos.
export function SeccionDocumentos({ cocheId, soloLectura = false }: Props) {
  const { colores } = useTema();
  const coche = useAlmacen((s) => s.coches.find((c) => c.id === cocheId) ?? s.cerrados.find((c) => c.id === cocheId));
  const anadirDocumento = useAlmacen((s) => s.anadirDocumento);
  const borrarDocumento = useAlmacen((s) => s.borrarDocumento);
  const restaurarDocumento = useAlmacen((s) => s.restaurarDocumento);
  // Siniestro elegido (solo si el coche tiene 2 o más; por defecto, el primero).
  const [siniestro, setSiniestro] = useState('');
  // Mensaje (error o aviso) y último documento quitado (para «Deshacer»).
  const [mensaje, setMensaje] = useState('');
  const [quitado, setQuitado] = useState<Documento | null>(null);
  // Aviso de lo leído del PDF (franquicia y piezas).
  const [leido, setLeido] = useState('');
  const aplicarFranquicia = useAlmacen((s) => s.aplicarFranquicia);
  const anadirPiezasPeritaje = useAlmacen((s) => s.anadirPiezasPeritaje);

  // El «Deshacer» desaparece solo a los 8 segundos.
  useEffect(() => {
    if (!quitado) return;
    const t = setTimeout(() => setQuitado(null), 8000);
    return () => clearTimeout(t);
  }, [quitado]);

  // Sin soporte (app nativa o navegador sin IndexedDB): la función no se ofrece.
  if (!puedeAdjuntar()) return null;

  const siniestros = coche?.siniestros ?? [];
  const varios = siniestros.length >= 2;
  const elegido = siniestros.includes(siniestro) ? siniestro : siniestros[0] ?? '';

  // Mira si un PDF recién adjuntado habla de la franquicia o trae piezas dañadas. Si no se puede leer (escaneado, con clave...), no pasa nada.
  const leerFranquiciaDe = async (archivo: File, id: string) => {
    if (archivo.type !== 'application/pdf' && !/\.pdf$/i.test(archivo.name)) return;
    try {
      const lineas = lineasDeTexto(await leerPdfBytes(new Uint8Array(await archivo.arrayBuffer())));
      const actual = useAlmacen.getState().coches.find((c) => c.id === id);
      if (!actual) return;
      const lectura = franquiciaDeLineas(lineas, actual);
      if (!lectura) return setLeido(`«${archivo.name}» es de otro coche (matrícula o siniestro distintos): la franquicia no se ha tocado.`);
      const avisos: string[] = [];
      if (aplicarFranquicia(id, lectura)) {
        const nuevo = useAlmacen.getState().coches.find((c) => c.id === id);
        if (nuevo) avisos.push(`Franquicia leída del PDF: ${textoFranquicia(nuevo)}.`);
      }
      // Piezas de la carátula: solo si el coche aún no tiene peritaje.
      if (!actual.peritaje?.length) {
        const anadidas = anadirPiezasPeritaje(id, piezasDeLineas(lineas, actual));
        if (anadidas) avisos.push(`${anadidas} ${anadidas === 1 ? 'pieza añadida' : 'piezas añadidas'} al peritaje.`);
      }
      if (avisos.length) setLeido(avisos.join(' '));
    } catch {
      // El documento queda adjuntado igualmente.
    }
  };

  // Elige archivos y los adjunta con el tipo dado.
  const adjuntar = async (tipo: TipoDocumento) => {
    if (!cocheId) return;
    setMensaje('');
    setLeido('');
    try {
      const archivos = await elegirArchivos();
      const almacen = almacenBlobs();
      if (!almacen) return;
      let anadidos = 0;
      const rechazados: string[] = [];
      for (const archivo of archivos) {
        if (archivo.size > TAMANO_MAXIMO_DOCUMENTO) {
          rechazados.push(`${archivo.name} (más de ${textoTamano(TAMANO_MAXIMO_DOCUMENTO)})`);
          continue;
        }
        // Primero el archivo y luego sus datos: si falla guardar el archivo, no queda un documento fantasma.
        const id = crearIdDocumento();
        await almacen.guardar(id, archivo);
        const ok = anadirDocumento(cocheId, {
          id,
          tipo,
          nombre: archivo.name,
          mime: archivo.type,
          tamano: archivo.size,
          fecha: new Date().toISOString(),
          // La carátula lleva siempre su siniestro (así al importar el mismo PDF se sustituye en vez de duplicarse).
          ...((varios || tipo === 'caratula') && elegido ? { siniestro: elegido } : null),
        });
        if (!ok) await almacen.borrar(id);
        else {
          anadidos++;
          await leerFranquiciaDe(archivo, cocheId);
        }
      }
      if (anadidos) pedirAlmacenamientoPersistente();
      if (rechazados.length) setMensaje(`No se ha adjuntado: ${rechazados.join(', ')}.`);
    } catch (e) {
      setMensaje(`No se pudo guardar el documento${e instanceof Error && e.message ? `: ${e.message}` : '.'}`);
    }
  };

  // Abre o descarga un documento.
  const usar = async (accion: (d: Documento) => Promise<void>, doc: Documento) => {
    setMensaje('');
    try {
      await accion(doc);
    } catch (e) {
      setMensaje(e instanceof Error ? e.message : 'No se pudo abrir el documento.');
    }
  };

  // Quita un documento (con «Deshacer»).
  const quitar = (doc: Documento) => {
    if (!cocheId) return;
    const borrado = borrarDocumento(cocheId, doc.id);
    if (borrado) setQuitado(borrado);
  };

  const documentos = coche?.documentos ?? [];

  return (
    <View style={estilos.seccion}>
      <Text style={[estilos.titulo, { color: colores.texto }]} accessibilityRole="header">
        Documentos
      </Text>
      {!cocheId ? (
        <Text style={[estilos.pequeno, { color: colores.textoSecundario }]}>Guarda el coche para adjuntar documentos.</Text>
      ) : (
        <>
          {varios && !soloLectura ? (
            <View style={estilos.chips}>
              <Text style={[estilos.pequeno, { color: colores.textoSecundario }]}>Siniestro:</Text>
              {siniestros.map((s) => (
                <Chip key={s} texto={s} activo={s === elegido} onPress={() => setSiniestro(s)} />
              ))}
            </View>
          ) : null}
          {soloLectura ? (
            <Text style={[estilos.pequeno, { color: colores.textoSecundario }]}>Coche cerrado: reábrelo para adjuntar o quitar documentos.</Text>
          ) : (
            <View style={estilos.chips}>
              <Boton pequeno icono="add" texto="Carátula" onPress={() => adjuntar('caratula')} />
              <Boton pequeno icono="add" texto="Rehúse de daños" onPress={() => adjuntar('rehuse')} />
              <Boton pequeno icono="add" texto="Peritación" onPress={() => adjuntar('peritacion')} />
              <Boton pequeno icono="add" texto="Otro" onPress={() => adjuntar('otro')} />
            </View>
          )}
          {documentos.map((d) => (
            <View key={d.id} style={[estilos.fila, { borderColor: colores.separador }]}>
              <View style={[estilos.insignia, { backgroundColor: d.tipo === 'otro' ? colores.relleno : colores.primario }]}>
                <Text style={[estilos.textoInsignia, { color: d.tipo === 'otro' ? colores.texto : colores.sobrePrimario }]}>{TEXTO_TIPO_DOCUMENTO[d.tipo]}</Text>
              </View>
              <View style={estilos.info}>
                <Text
                  accessibilityRole="link"
                  accessibilityLabel={`Abrir ${d.nombre}`}
                  onPress={() => usar(abrirDocumento, d)}
                  numberOfLines={2}
                  style={[estilos.nombre, { color: colores.primario }]}
                >
                  {d.nombre}
                </Text>
                <Text style={[estilos.pequeno, { color: colores.textoSecundario }]}>
                  {[textoTamano(d.tamano), fechaDocumento(d.fecha), d.siniestro ? `Siniestro ${d.siniestro}` : ''].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <Boton pequeno soloIcono icono="download-outline" etiqueta={`Descargar ${d.nombre}`} texto="Descargar" onPress={() => usar(descargarDocumento, d)} />
              {soloLectura ? null : <Boton pequeno soloIcono icono="trash-outline" etiqueta={`Quitar ${d.nombre}`} texto="Quitar" onPress={() => quitar(d)} />}
            </View>
          ))}
          {quitado ? (
            <View style={estilos.chips}>
              <Text style={[estilos.pequeno, { color: colores.texto }]}>«{quitado.nombre}» quitado.</Text>
              <Boton
                pequeno
                texto="Deshacer"
                onPress={() => {
                  if (cocheId) restaurarDocumento(cocheId, quitado);
                  setQuitado(null);
                }}
              />
            </View>
          ) : null}
        </>
      )}
      {leido ? (
        <Text style={[estilos.pequeno, { color: colores.primario, fontWeight: '600' }]} accessibilityLiveRegion="polite">
          {leido}
        </Text>
      ) : null}
      {mensaje ? <Text style={[estilos.pequeno, { color: colores.grave, fontWeight: '600' }]}>{mensaje}</Text> : null}
      <View style={estilos.chips}>
        <Ionicons name="information-circle-outline" size={14} color={colores.textoSecundario} />
        <Text style={[estilos.pequeno, estilos.nota, { color: colores.textoSecundario }]}>
          Los documentos se guardan en este navegador o dispositivo y viajan en la copia de seguridad (hasta 50 MB en total). Si has entrado en tu cuenta, también se guardan en ella, en privado.
        </Text>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  seccion: { gap: ESPACIO.s },
  titulo: { fontSize: 16, fontWeight: '700' },
  pequeno: { fontSize: 13, lineHeight: 18 },
  nota: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: ESPACIO.xs },
  fila: { flexDirection: 'row', alignItems: 'center', gap: ESPACIO.s, borderWidth: StyleSheet.hairlineWidth, borderRadius: RADIO.s, padding: ESPACIO.s },
  insignia: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  textoInsignia: { fontSize: 12, fontWeight: '700' },
  info: { flex: 1, minWidth: 0 },
  nombre: { fontSize: 14, fontWeight: '600' },
});
