// =============================================================================
// VENTANA "DATOS"
// -----------------------------------------------------------------------------
// Taller nuevo, copia de seguridad, recuperar copia y exportar a Excel (CSV).
// Sin Alert.alert (no funciona en la web): las confirmaciones son botones de
// dos pulsaciones dentro de la propia ventana.
// =============================================================================

// Estado.
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

// Datos.
import { useAlmacen } from '@/datos/almacen';
import { fechaIso, hoy } from '@/datos/calculos';
import { crearCopia, crearCsv, crearCsvTalleres, leerCopiaCompleta, nombreCopia } from '@/datos/copia';
import { aplicarArchivosCopia, reunirArchivos } from '@/datos/documentos';
import type { Datos } from '@/datos/tipos';
// Archivos (nativo o web).
import { elegirArchivo, guardarArchivo, PUEDE_RECUPERAR } from './archivos';
// Ventana para importar desde Excel, ODS, CSV o PDF.
import { VentanaImportar } from '@/features/importar/VentanaImportar';
// Componentes y tema.
import { Boton, Ventana } from '@/compartido/componentes';
import { ESPACIO, useTema } from '@/compartido/tema';

// Propiedades.
interface Props {
  visible: boolean; // ¿Se ve?
  onCerrar: () => void; // Al cerrar.
  onBorrado: (texto: string, deshacer: () => void) => void; // Tras borrar datos (para ofrecer "Deshacer").
  onNuevoTaller: () => void; // Al pulsar "+ Taller nuevo".
}

// Ventana de datos.
export function VentanaDatos({ visible, onCerrar, onBorrado, onNuevoTaller }: Props) {
  // Colores.
  const { colores } = useTema();
  // Datos y acción de sustituir.
  const talleres = useAlmacen((s) => s.talleres);
  const coches = useAlmacen((s) => s.coches);
  const reemplazarTodo = useAlmacen((s) => s.reemplazarTodo);
  const borrarTodo = useAlmacen((s) => s.borrarTodo);
  const borrarCoches = useAlmacen((s) => s.borrarCoches);
  const restaurarDatos = useAlmacen((s) => s.restaurarDatos);
  // Resultado de la última acción.
  const [mensaje, setMensaje] = useState('');
  // ¿El mensaje es un error?
  const [esError, setEsError] = useState(false);
  // Copia leída pendiente de confirmar.
  const [pendiente, setPendiente] = useState<Datos | null>(null);
  // Contenido de los documentos de esa copia (base64 por id).
  const [archivosPendientes, setArchivosPendientes] = useState<Record<string, string>>({});
  // ¿Se ha pulsado "Sustituir datos" una vez?
  const [confirmar, setConfirmar] = useState(false);
  // Borrado pendiente de segunda pulsación: 'todo', 'coches' o ninguno.
  const [borrando, setBorrando] = useState<'todo' | 'coches' | null>(null);
  // ¿Está abierta la ventana de importar?
  const [importando, setImportando] = useState(false);
  // ¿Se importa solo una lista de talleres?
  const [soloTalleres, setSoloTalleres] = useState(false);

  // Al abrir, limpiamos todo.
  useEffect(() => {
    // Solo al abrir.
    if (!visible) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reiniciar la ventana al abrir es intencionado.
    setMensaje('');
    setEsError(false);
    setPendiente(null);
    setConfirmar(false);
    setBorrando(null);
    setImportando(false);
  }, [visible]);

  // Muestra un mensaje.
  const avisar = (texto: string, error = false) => {
    setMensaje(texto);
    setEsError(error);
  };

  // Guarda la copia de seguridad.
  const guardarCopia = async () => {
    try {
      // Guardamos el archivo.
      // Contenido de los documentos (solo si caben en 50 MB).
      const docs = await reunirArchivos(coches);
      const resultado = await guardarArchivo(nombreCopia(fechaIso(hoy())), crearCopia({ talleres, coches }, new Date(), docs.archivos));
      // Si no se canceló, lo decimos (y avisamos si los documentos no caben).
      if (resultado === 'cancelado') avisar('');
      else if (docs.omitidosPorTamano) avisar(`Copia guardada SIN el contenido de los ${docs.total} documentos (pasan de 50 MB). Solo van sus datos; guarda los archivos aparte con «Descargar» en cada coche.`, true);
      else avisar(docs.total ? `Copia guardada con ${docs.incluidos} de ${docs.total} documentos.` : 'Copia guardada');
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'No se pudo guardar la copia.', true);
    }
  };

  // Elige y lee una copia.
  const recuperar = async () => {
    // Reiniciamos la confirmación.
    setPendiente(null);
    setConfirmar(false);
    try {
      // Contenido del archivo (null = cancelado).
      const contenido = await elegirArchivo();
      if (contenido === null) return;
      // Lo comprobamos.
      const { datos, archivos } = leerCopiaCompleta(contenido);
      // Esperamos confirmación.
      setPendiente(datos);
      setArchivosPendientes(archivos);
      avisar(
        `La copia tiene ${datos.talleres.length} talleres y ${datos.coches.length} coches. Sustituirá los datos actuales (${talleres.length} talleres, ${coches.length} coches).`,
      );
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'No se pudo leer la copia.', true);
    }
  };

  // Sustituye los datos (dos pulsaciones).
  const sustituir = async () => {
    // Primera pulsación: pedimos confirmar.
    if (!confirmar) return setConfirmar(true);
    // Segunda: guardamos los archivos de los documentos y sustituimos (sin los documentos cuyo archivo no se tiene).
    const copia = pendiente;
    setPendiente(null);
    setConfirmar(false);
    if (!copia) return;
    const { datos, perdidos } = await aplicarArchivosCopia(copia, archivosPendientes);
    reemplazarTodo(datos);
    setArchivosPendientes({});
    avisar(perdidos ? `Datos recuperados. ${perdidos} documentos no se han recuperado porque la copia no traía su archivo.` : 'Datos recuperados');
  };

  // Borra todo o solo los coches (dos pulsaciones; luego se puede deshacer desde el aviso).
  const borrar = (que: 'todo' | 'coches') => {
    // Primera pulsación: avisamos de lo que se borrará y pedimos confirmar.
    if (borrando !== que) {
      setBorrando(que);
      avisar(
        que === 'todo'
          ? `Se borrarán ${talleres.length} talleres y ${coches.length} coches de este dispositivo. Pulsa otra vez para borrar.`
          : `Se borrarán ${coches.length} coches (los talleres y sus teléfonos se quedan). Pulsa otra vez para borrar.`,
      );
      return;
    }
    // Segunda: borramos y ofrecemos deshacer.
    setBorrando(null);
    setPendiente(null);
    setConfirmar(false);
    if (que === 'todo') {
      const foto = borrarTodo();
      onBorrado(`Borrados ${foto.talleres.length} talleres y ${foto.coches.length} coches`, () => restaurarDatos(foto));
    } else {
      const antes: Datos = { talleres, coches };
      const borrados = borrarCoches();
      onBorrado(`Borrados ${borrados.length} coches`, () => restaurarDatos(antes));
    }
    avisar('Datos borrados. Puedes deshacerlo unos segundos desde el aviso de abajo.');
  };

  // Exporta a CSV.
  const exportar = async () => {
    try {
      // Guardamos el CSV.
      const resultado = await guardarArchivo(`coches-para-cerrar-${fechaIso(hoy())}.csv`, crearCsv({ talleres, coches }), 'text/csv');
      avisar(resultado === 'cancelado' ? '' : 'Archivo guardado');
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'No se pudo exportar.', true);
    }
  };

  // Exporta el listado de talleres a CSV.
  const exportarTalleres = async () => {
    try {
      const resultado = await guardarArchivo(`talleres-${fechaIso(hoy())}.csv`, crearCsvTalleres({ talleres, coches }), 'text/csv');
      avisar(resultado === 'cancelado' ? '' : 'Archivo guardado');
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'No se pudo exportar.', true);
    }
  };

  // Dibujo.
  return (
    <Ventana visible={visible} titulo="Datos" onCerrar={onCerrar} pie={<Boton texto="Cerrar" onPress={onCerrar} />}>
      <Text style={[estilos.texto, { color: colores.textoSecundario }]}>
        Los datos se guardan solo en este dispositivo. Para pasarlos a otro, guarda una copia de seguridad y recupérala allí.
      </Text>
      <View style={estilos.botones}>
        <Boton texto="+ Taller nuevo" onPress={onNuevoTaller} />
        <Boton texto="Guardar copia de seguridad" onPress={guardarCopia} />
        {PUEDE_RECUPERAR ? <Boton texto="Recuperar copia" onPress={recuperar} /> : null}
        {PUEDE_RECUPERAR ? <Boton texto="Importar Excel, ODS, CSV o PDF" onPress={() => { setSoloTalleres(false); setImportando(true); }} /> : null}
        <Boton texto="Exportar a Excel (CSV)" onPress={exportar} />
        <Boton texto="Exportar talleres (CSV)" onPress={exportarTalleres} />
        {PUEDE_RECUPERAR ? <Boton texto="Importar lista de talleres" onPress={() => { setSoloTalleres(true); setImportando(true); }} /> : null}
      </View>
      {mensaje ? <Text style={[estilos.texto, { color: esError ? colores.grave : colores.texto }]}>{mensaje}</Text> : null}
      {pendiente ? <Boton tipo="peligro" texto={confirmar ? 'Pulsa otra vez para confirmar' : 'Sustituir datos'} onPress={sustituir} /> : null}
      <Text style={[estilos.pequeno, { color: colores.textoSecundario }]}>Antes, puedes guardar una copia de seguridad</Text>
      <View style={estilos.botones}>
        <Boton tipo="peligro" texto={borrando === 'coches' ? 'Pulsa otra vez para borrar los coches' : 'Borrar solo los coches'} onPress={() => borrar('coches')} />
        <Boton tipo="peligro" texto={borrando === 'todo' ? 'Pulsa otra vez para borrar todo' : 'Borrar todos los datos'} onPress={() => borrar('todo')} />
      </View>
      <VentanaImportar visible={importando} soloTalleres={soloTalleres} onCerrar={() => setImportando(false)} />
    </Ventana>
  );
}

// Estilos.
const estilos = StyleSheet.create({
  texto: { fontSize: 15, lineHeight: 21 },
  pequeno: { fontSize: 13, lineHeight: 18 },
  botones: { gap: ESPACIO.s },
});
