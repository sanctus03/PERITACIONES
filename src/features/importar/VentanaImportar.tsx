// =============================================================================
// VENTANA "IMPORTAR"
// -----------------------------------------------------------------------------
// Elige un archivo (.xlsx, .xls, .ods, .csv o PDF), cuenta lo que contiene y deja
// elegir entre añadirlo a los datos actuales o sustituirlos. Sin Alert.alert (no
// funciona en la web): los errores y la confirmación salen dentro de la ventana.
// =============================================================================

// Estado.
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

// Datos.
import { useAlmacen, type ResultadoImportacion } from '@/datos/almacen';
import { hoy } from '@/datos/calculos';
import { puedeAdjuntar } from '@/datos/documentos';
// Selector de archivos (web o nativo).
import { elegirArchivoBinario } from '@/features/copia/archivos';
// Lectura de archivos.
import { leerArchivoImportado } from './leerArchivo';
// Carátula de cada coche: recortar sus páginas y guardarla en el expediente.
import { guardarCaratulas, planificarCaratulas } from './caratulasDocumento';
import type { ResultadoImportar } from './leerTabla';
// Componentes y tema.
import { Boton, Ventana } from '@/compartido/componentes';
import { ESPACIO, useTema } from '@/compartido/tema';

// Extensiones que acepta el selector.
const ACEPTA = '.xlsx,.xls,.ods,.csv,.txt,.pdf';

// Propiedades.
interface Props {
  visible: boolean; // ¿Se ve?
  onCerrar: () => void; // Al cerrar.
  soloTalleres?: boolean; // Importa solo la lista de talleres (nombre, teléfono, excedencia); si el archivo trae coches, se ignoran.
}

// Ventana de importar.
export function VentanaImportar({ visible, onCerrar, soloTalleres = false }: Props) {
  // Colores.
  const { colores } = useTema();
  // Acción de importar y datos actuales (para avisar de lo que se sustituye).
  const importar = useAlmacen((s) => s.importar);
  const talleresActuales = useAlmacen((s) => s.talleres.length);
  const cochesActuales = useAlmacen((s) => s.coches.length);
  // Qué se ha leído del archivo.
  const [leido, setLeido] = useState<ResultadoImportar | null>(null);
  // Mensaje (resultado o error).
  const [mensaje, setMensaje] = useState('');
  const [esError, setEsError] = useState(false);
  // ¿Se está leyendo?
  const [leyendo, setLeyendo] = useState(false);
  // ¿Se ha pulsado «Sustituir» una vez?
  const [confirmar, setConfirmar] = useState(false);
  // Bytes del PDF leído (solo de carátulas): de él se recortan las páginas de cada coche.
  const [pdf, setPdf] = useState<Uint8Array | null>(null);
  // ¿Se están guardando las carátulas?
  const [guardando, setGuardando] = useState(false);

  // Al abrir, limpiamos todo.
  useEffect(() => {
    // Solo al abrir.
    if (!visible) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reiniciar la ventana al abrir es intencionado.
    setLeido(null);
    setMensaje('');
    setEsError(false);
    setLeyendo(false);
    setConfirmar(false);
    setPdf(null);
  }, [visible]);

  // Elige y lee el archivo.
  const elegir = async () => {
    // Reiniciamos lo anterior.
    setLeido(null);
    setConfirmar(false);
    setMensaje('');
    setEsError(false);
    try {
      // Archivo (null = cancelado).
      const archivo = await elegirArchivoBinario(ACEPTA);
      if (!archivo) return;
      // Leyendo (un PDF grande tarda un poco).
      setLeyendo(true);
      // Contenido del archivo.
      const resultado = await leerArchivoImportado(archivo.nombre, archivo.bytes, hoy());
      // Solo talleres: los coches del archivo (y sus carátulas) se ignoran.
      if (soloTalleres) {
        resultado.coches = [];
        delete resultado.paginasCaratula;
      }
      setPdf(resultado.paginasCaratula ? archivo.bytes : null);
      // Sin nada, es un error.
      if (resultado.talleres.length === 0 && resultado.coches.length === 0) {
        setMensaje(soloTalleres ? 'No se encuentra la columna TALLER' : (resultado.avisos[0] ?? 'No se ha encontrado ningún taller ni coche en el archivo.'));
        setEsError(true);
      } else setLeido(resultado);
    } catch (e) {
      setMensaje(e instanceof Error ? e.message : 'No se pudo leer el archivo.');
      setEsError(true);
    } finally {
      setLeyendo(false);
    }
  };

  // Tras importar un PDF de carátulas, guarda en cada coche las páginas suyas y lo cuenta al final del mensaje.
  const adjuntarCaratulas = async (r: ResultadoImportacion) => {
    if (!pdf || !leido?.paginasCaratula || !puedeAdjuntar()) return;
    setPdf(null);
    setGuardando(true);
    const { guardadas, fallidas } = await guardarCaratulas(pdf, planificarCaratulas(leido.paginasCaratula, r.idsPorMatricula ?? {}));
    setGuardando(false);
    setMensaje(
      (previo) =>
        previo +
        (guardadas ? ` Carátula guardada en ${guardadas} ${guardadas === 1 ? 'coche' : 'coches'}.` : '') +
        (fallidas ? ` No se pudo guardar la carátula en ${fallidas} ${fallidas === 1 ? 'coche' : 'coches'}.` : ''),
    );
  };

  // Añade a los datos actuales.
  const anadir = () => {
    if (!leido) return;
    // Importamos y contamos.
    const r = importar({ talleres: leido.talleres, coches: leido.coches }, 'añadir');
    setLeido(null);
    setMensaje(
      `Añadidos ${r.talleresNuevos} talleres y ${r.cochesAnadidos} coches.` +
        (r.talleresUnidos > 0 ? ` ${r.talleresUnidos} ${r.talleresUnidos === 1 ? 'taller ya estaba' : 'talleres ya estaban'} y se ${r.talleresUnidos === 1 ? 'ha completado' : 'han completado'}.` : '') +
        (r.franquiciasActualizadas ? ` Franquicia actualizada en ${r.franquiciasActualizadas} ${r.franquiciasActualizadas === 1 ? 'coche' : 'coches'}.` : '') +
        (r.cochesOmitidos > 0 ? ` ${r.cochesOmitidos} coches no se añadieron porque ya estaban en su taller.` : '') +
        (r.telefonosRellenados > 0 ? ` Se completó el teléfono de ${r.telefonosRellenados} ${r.telefonosRellenados === 1 ? 'taller' : 'talleres'}.` : ''),
    );
    void adjuntarCaratulas(r);
  };

  // Sustituye todos los datos (dos pulsaciones).
  const sustituir = () => {
    if (!leido) return;
    // Primera pulsación: pedimos confirmar.
    if (!confirmar) return setConfirmar(true);
    // Segunda: sustituimos.
    const r = importar({ talleres: leido.talleres, coches: leido.coches }, 'sustituir');
    setLeido(null);
    setConfirmar(false);
    setMensaje('Datos sustituidos por los del archivo.');
    void adjuntarCaratulas(r);
  };

  // Dibujo.
  return (
    <Ventana visible={visible} titulo={soloTalleres ? 'Importar talleres' : 'Importar'} onCerrar={onCerrar} pie={<Boton texto="Cerrar" onPress={onCerrar} />}>
      <Text style={[estilos.texto, { color: colores.textoSecundario }]}>
        {soloTalleres
          ? 'Elige la lista de talleres (por ejemplo, la que exporta «Exportar talleres (CSV)»; también en Excel o LibreOffice). Se añade el nombre, el teléfono y la excedencia; los talleres que ya tienes se completan, sin borrar nada.'
          : 'Crea tus talleres y coches desde la hoja de cálculo: Excel (.xlsx y .xls antiguo), LibreOffice (.ods), CSV o un PDF de la hoja; también el listado de encargos de la aseguradora (.xls o PDF). El archivo se lee en este dispositivo y no se envía a ningún sitio.'}
      </Text>
      <Boton texto={leyendo ? 'Leyendo…' : guardando ? 'Guardando carátulas…' : 'Elegir archivo'} onPress={leyendo || guardando ? () => {} : elegir} />
      {mensaje ? <Text style={[estilos.texto, { color: esError ? colores.grave : colores.texto }]}>{mensaje}</Text> : null}
      {leido ? (
        <View style={estilos.botones}>
          <Text style={[estilos.titulo, { color: colores.texto }]}>
            Encontrados {leido.talleres.length} {leido.talleres.length === 1 ? 'taller' : 'talleres'} y {leido.coches.length} {leido.coches.length === 1 ? 'coche' : 'coches'}
            {leido.caratulas ? ` (${leido.caratulas} ${leido.caratulas === 1 ? 'carátula' : 'carátulas'})` : ''}
          </Text>
          {leido.agrupados ? (
            <Text style={[estilos.texto, { color: colores.textoSecundario }]}>
              {leido.agrupados} siniestros agrupados en coches que ya tenían otro (se apuntan todos sus números de siniestro).
            </Text>
          ) : null}
          {leido.cerrados ? <Text style={[estilos.texto, { color: colores.textoSecundario }]}>{leido.cerrados} encargos cerrados omitidos.</Text> : null}
          {leido.avisos.slice(0, 5).map((aviso, i) => (
            <Text key={i} style={[estilos.texto, { color: colores.textoSecundario }]}>
              • {aviso}
            </Text>
          ))}
          {leido.avisos.length > 5 ? <Text style={[estilos.texto, { color: colores.textoSecundario }]}>… y {leido.avisos.length - 5} avisos más.</Text> : null}
          <Boton tipo="primario" texto="Añadir a mis datos" onPress={anadir} />
          {leido.coches.length === 0 ? (
            <Text style={[estilos.texto, { color: colores.textoSecundario }]}>
              El archivo no trae coches: solo se puede añadir a tus datos (sustituir borraría todos tus coches).
            </Text>
          ) : (
          <Boton
            tipo="peligro"
            texto={confirmar ? `Pulsa otra vez: se borrarán ${talleresActuales} talleres y ${cochesActuales} coches` : 'Sustituir todos mis datos'}
            onPress={sustituir}
          />
          )}
        </View>
      ) : null}
    </Ventana>
  );
}

// Estilos.
const estilos = StyleSheet.create({
  texto: { fontSize: 15, lineHeight: 21 },
  titulo: { fontSize: 17, fontWeight: '600' },
  botones: { gap: ESPACIO.s },
});
