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
import { crearCopia, crearCsv, leerCopia, nombreCopia } from '@/datos/copia';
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
  onNuevoTaller: () => void; // Al pulsar "+ Taller nuevo".
}

// Ventana de datos.
export function VentanaDatos({ visible, onCerrar, onNuevoTaller }: Props) {
  // Colores.
  const { colores } = useTema();
  // Datos y acción de sustituir.
  const talleres = useAlmacen((s) => s.talleres);
  const coches = useAlmacen((s) => s.coches);
  const reemplazarTodo = useAlmacen((s) => s.reemplazarTodo);
  // Resultado de la última acción.
  const [mensaje, setMensaje] = useState('');
  // ¿El mensaje es un error?
  const [esError, setEsError] = useState(false);
  // Copia leída pendiente de confirmar.
  const [pendiente, setPendiente] = useState<Datos | null>(null);
  // ¿Se ha pulsado "Sustituir datos" una vez?
  const [confirmar, setConfirmar] = useState(false);
  // ¿Está abierta la ventana de importar?
  const [importando, setImportando] = useState(false);

  // Al abrir, limpiamos todo.
  useEffect(() => {
    // Solo al abrir.
    if (!visible) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reiniciar la ventana al abrir es intencionado.
    setMensaje('');
    setEsError(false);
    setPendiente(null);
    setConfirmar(false);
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
      const resultado = await guardarArchivo(nombreCopia(fechaIso(hoy())), crearCopia({ talleres, coches }));
      // Si no se canceló, lo decimos.
      avisar(resultado === 'cancelado' ? '' : 'Copia guardada');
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
      const datos = leerCopia(contenido);
      // Esperamos confirmación.
      setPendiente(datos);
      avisar(
        `La copia tiene ${datos.talleres.length} talleres y ${datos.coches.length} coches. Sustituirá los datos actuales (${talleres.length} talleres, ${coches.length} coches).`,
      );
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'No se pudo leer la copia.', true);
    }
  };

  // Sustituye los datos (dos pulsaciones).
  const sustituir = () => {
    // Primera pulsación: pedimos confirmar.
    if (!confirmar) return setConfirmar(true);
    // Segunda: sustituimos.
    if (pendiente) reemplazarTodo(pendiente);
    setPendiente(null);
    setConfirmar(false);
    avisar('Datos recuperados');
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
        {PUEDE_RECUPERAR ? <Boton texto="Importar Excel, ODS, CSV o PDF" onPress={() => setImportando(true)} /> : null}
        <Boton texto="Exportar a Excel (CSV)" onPress={exportar} />
      </View>
      {mensaje ? <Text style={[estilos.texto, { color: esError ? colores.grave : colores.texto }]}>{mensaje}</Text> : null}
      {pendiente ? <Boton tipo="peligro" texto={confirmar ? 'Pulsa otra vez para confirmar' : 'Sustituir datos'} onPress={sustituir} /> : null}
      <VentanaImportar visible={importando} onCerrar={() => setImportando(false)} />
    </Ventana>
  );
}

// Estilos.
const estilos = StyleSheet.create({
  texto: { fontSize: 15, lineHeight: 21 },
  botones: { gap: ESPACIO.s },
});
