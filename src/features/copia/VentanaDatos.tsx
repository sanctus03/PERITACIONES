// =============================================================================
// VENTANA "DATOS"
// -----------------------------------------------------------------------------
// Cuatro pestañas: talleres, coches, copia de seguridad (con tarjetas de acción)
// e internet (sincronización).
// Sin Alert.alert (no funciona en la web): las confirmaciones son botones de
// dos pulsaciones dentro de la propia ventana.
// =============================================================================

// Estado.
import { useEffect, useMemo, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { ComponentProps } from 'react';

// Datos.
import { useAlmacen } from '@/datos/almacen';
import { calcularTotales, compararTexto, fechaIso, hoy, idsExcedencia } from '@/datos/calculos';
import { crearCopia, crearCsv, crearCsvCerrados, crearCsvTalleres, leerCopiaCompleta, nombreCopia } from '@/datos/copia';
import { almacenBlobs, aplicarArchivosCopia, base64ABlob, reunirArchivos } from '@/datos/documentos';
import { planificarRecuperacion } from '@/datos/recuperar';
import type { Coche, Datos } from '@/datos/tipos';
// Archivos (nativo o web).
import { elegirArchivo, elegirArchivoBinario, guardarArchivo, PUEDE_RECUPERAR } from './archivos';
// Lectura de hojas de cálculo y PDFs.
import { leerArchivoImportado } from '@/features/importar/leerArchivo';
// Ventana para importar desde Excel, ODS, CSV o PDF.
import { VentanaImportar } from '@/features/importar/VentanaImportar';
// Sincronización por internet.
import { PanelInternet } from '@/features/sincro/PanelInternet';
import { useEstadoSincro } from '@/sincro/control';
// Componentes y tema.
import { Boton, Ventana } from '@/compartido/componentes';
import { ESPACIO, RADIO, useTema } from '@/compartido/tema';

// Pestañas de la ventana.
type Pestana = 'talleres' | 'coches' | 'copia' | 'internet';
type NombreIcono = ComponentProps<typeof Ionicons>['name'];
const PESTANAS: { clave: Pestana; texto: string; corto: string; icono: NombreIcono }[] = [
  { clave: 'talleres', texto: 'Talleres', corto: 'Talleres', icono: 'business-outline' },
  { clave: 'coches', texto: 'Coches', corto: 'Coches', icono: 'car-outline' },
  { clave: 'copia', texto: 'Copia de seguridad', corto: 'Copia', icono: 'shield-checkmark-outline' },
  { clave: 'internet', texto: 'Internet', corto: 'Internet', icono: 'cloud-outline' },
];

// Tarjeta de acción: icono de color, título y una línea de descripción.
interface PropsTarjeta {
  titulo: string; // Qué hace.
  descripcion: string; // Una línea de ayuda.
  icono: NombreIcono; // Icono del círculo.
  color: string; // Color del icono.
  fondoIcono: string; // Fondo del círculo.
  onPress: () => void; // Al pulsarla.
  peligro?: boolean; // Estilo rojo (borrados).
}
export function TarjetaAccion({ titulo, descripcion, icono, color, fondoIcono, onPress, peligro }: PropsTarjeta) {
  const { colores } = useTema();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${titulo}. ${descripcion}`}
      onPress={onPress}
      style={({ pressed }) => [
        estilos.tarjeta,
        { backgroundColor: peligro ? colores.graveSuave : colores.relleno, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <View style={[estilos.circulo, { backgroundColor: fondoIcono }]}>
        <Ionicons name={icono} size={22} color={color} />
      </View>
      <View style={estilos.tarjetaTextos}>
        <Text style={[estilos.tarjetaTitulo, { color: peligro ? colores.grave : colores.texto }]}>{titulo}</Text>
        <Text style={[estilos.pequeno, { color: peligro ? colores.grave : colores.textoSecundario }]}>{descripcion}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colores.textoSecundario} />
    </Pressable>
  );
}

// Propiedades.
interface Props {
  visible: boolean; // ¿Se ve?
  enInternet?: boolean; // Abrir en la pestaña «Internet».
  onCerrar: () => void; // Al cerrar.
  onBorrado: (texto: string, deshacer: () => void) => void; // Tras borrar datos (para ofrecer "Deshacer").
  onNuevoTaller: () => void; // Al pulsar "+ Taller nuevo".
  onEditarTaller: (id: string) => void; // Al pulsar un taller de la lista (abre su formulario).
}

// Ventana de datos.
export function VentanaDatos({ visible, enInternet, onCerrar, onBorrado, onNuevoTaller, onEditarTaller }: Props) {
  // Colores.
  const { colores } = useTema();
  // Datos y acción de sustituir.
  const talleres = useAlmacen((s) => s.talleres);
  const coches = useAlmacen((s) => s.coches);
  const cerrados = useAlmacen((s) => s.cerrados);
  const vaciarCerrados = useAlmacen((s) => s.vaciarCerrados);
  const restaurarCerrados = useAlmacen((s) => s.restaurarCerrados);
  const recuperarCerradosDe = useAlmacen((s) => s.recuperarCerradosDe);
  const quitarCerrados = useAlmacen((s) => s.quitarCerrados);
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
  const [borrando, setBorrando] = useState<'todo' | 'coches' | 'cerrados' | null>(null);
  // Recuperar cerrados: lo que se pasaría a «Cerrados» (a la espera de confirmar), de qué datos y de qué día es el archivo.
  const [recuperables, setRecuperables] = useState<{ coches: Coche[]; origen: Datos; fecha?: string; archivos: Record<string, string> } | null>(null);
  // ¿Está abierta la ventana de importar?
  const [importando, setImportando] = useState(false);
  // ¿Se importa solo una lista de talleres?
  const [soloTalleres, setSoloTalleres] = useState(false);

  // Pestaña activa (la ventana sigue montada, así que se recuerda durante la sesión) y ancho (en pantallas estrechas, etiquetas cortas).
  const [pestana, setPestanaEstado] = useState<Pestana>('talleres');
  const { width } = useWindowDimensions();
  const estrecho = width < 420;
  const elegirPestana = (p: Pestana) => {
    setPestanaEstado(p);
  };
  // Todos los talleres A–Z con su número de coches abiertos.
  const listaTalleres = useMemo(
    () => [...talleres].sort((a, b) => compararTexto(a.nombre, b.nombre)).map((taller) => ({ taller, numero: coches.filter((c) => c.tallerId === taller.id).length })),
    [talleres, coches],
  );
  // Resumen de coches y talleres.
  const enExcedencia = useMemo(() => idsExcedencia(talleres), [talleres]);
  const totales = useMemo(() => calcularTotales(coches, undefined, enExcedencia), [coches, enExcedencia]);
  const resumen =
    pestana === 'talleres'
      ? `${talleres.length} ${talleres.length === 1 ? 'taller' : 'talleres'} · ${enExcedencia.size} en excedencia`
      : pestana === 'coches'
        ? `${totales.coches} ${totales.coches === 1 ? 'coche' : 'coches'} · ${totales.semana} +1 semana · ${totales.quincena} +14 días · ${totales.mes} +1 mes · ${coches.filter((c) => c.pendienteTaller).length} conf. cierre · ${cerrados.length} en Cerrados`
        : pestana === 'copia'
          ? 'Guarda todos tus talleres, coches y documentos en un archivo'
          : 'Los mismos datos en todos tus equipos';
  // Con una cuenta abierta, lo que se borre o sustituya aquí pasa también a internet.
  const conCuenta = useEstadoSincro((s) => s.correo !== '');
  const dondeSeBorra = conCuenta ? ' de este dispositivo y de tu cuenta de internet (y de tus otros equipos)' : ' de este dispositivo';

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
    setRecuperables(null);
    if (enInternet) setPestanaEstado('internet');
  }, [visible, enInternet]);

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
      const docs = await reunirArchivos([...coches, ...cerrados]);
      const resultado = await guardarArchivo(nombreCopia(fechaIso(hoy())), crearCopia({ talleres, coches, cerrados }, new Date(), docs.archivos));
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
      // La confirmación vive en la pestaña de copia.
      elegirPestana('copia');
      avisar(
        `La copia tiene ${datos.talleres.length} talleres, ${datos.coches.length} coches y ${datos.cerrados?.length ?? 0} cerrados. Sustituirá los datos actuales (${talleres.length} talleres, ${coches.length} coches, ${cerrados.length} cerrados).${conCuenta ? ' El cambio pasará también a tu cuenta de internet.' : ''}`,
      );
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'No se pudo leer la copia.', true);
    }
  };

  // Elige una copia JSON o una hoja (Excel, ODS, CSV, PDF) antigua y calcula qué coches pasarían a «Cerrados».
  const elegirParaRecuperar = async () => {
    setRecuperables(null);
    try {
      const archivo = await elegirArchivoBinario('.json,.xlsx,.xls,.ods,.csv,.txt,.pdf');
      if (!archivo) return;
      // Una copia empieza por «{» (tras un posible BOM); lo demás va por el importador.
      const inicio = new TextDecoder().decode(archivo.bytes.slice(0, 16)).replace(/^\uFEFF/, '').trimStart();
      let origen: Datos;
      let fecha: string | undefined;
      let archivos: Record<string, string> = {};
      if (inicio.startsWith('{')) {
        const leida = leerCopiaCompleta(new TextDecoder().decode(archivo.bytes));
        origen = leida.datos;
        fecha = leida.fecha;
        archivos = leida.archivos;
      } else {
        const hoja = await leerArchivoImportado(archivo.nombre, archivo.bytes, hoy());
        origen = { talleres: hoja.talleres, coches: hoja.coches };
        fecha = archivo.modificado;
      }
      const lista = planificarRecuperacion({ talleres, coches, cerrados }, origen, fecha);
      if (lista.length === 0) return avisar('No hay coches que recuperar: todos los del archivo ya están en tu lista o en Cerrados.');
      avisar('');
      setRecuperables({ coches: lista, origen, fecha, archivos });
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'No se pudo leer el archivo.', true);
    }
  };

  // Pasa a «Cerrados» los coches calculados (con «Deshacer» en el aviso). Nada más cambia.
  const aplicarRecuperacion = async () => {
    const r = recuperables;
    setRecuperables(null);
    if (!r) return;
    // Los archivos de documentos que traiga la copia se guardan (los que no, quedan como «archivo no disponible»).
    const almacen = almacenBlobs();
    if (almacen) {
      for (const coche of r.coches) {
        for (const d of coche.documentos ?? []) {
          if (typeof r.archivos[d.id] !== 'string') continue;
          try {
            await almacen.guardar(d.id, base64ABlob(r.archivos[d.id], d.mime));
          } catch {
            // Sin ese archivo, el documento queda como «no disponible».
          }
        }
      }
    }
    const { anadidos, ids } = recuperarCerradosDe(r.origen, r.fecha);
    const texto = `${anadidos} ${anadidos === 1 ? 'coche pasado' : 'coches pasados'} a Cerrados`;
    onBorrado(texto, () => quitarCerrados(ids));
    avisar(`${texto}. Puedes deshacerlo unos segundos desde el aviso de abajo.`);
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
  const borrar = (que: 'todo' | 'coches' | 'cerrados') => {
    // Nada que vaciar.
    if (que === 'cerrados' && cerrados.length === 0) return avisar('No hay coches cerrados.');
    // Primera pulsación: avisamos de lo que se borrará y pedimos confirmar.
    if (borrando !== que) {
      setBorrando(que);
      avisar(
        que === 'todo'
          ? `Se borrarán ${talleres.length} talleres, ${coches.length} coches y ${cerrados.length} cerrados${dondeSeBorra}. Pulsa otra vez para borrar.`
          : que === 'cerrados'
            ? `Se borrarán definitivamente los ${cerrados.length} coches de Cerrados (con sus documentos)${conCuenta ? dondeSeBorra : ''}. Pulsa otra vez para borrar.`
            : `Se borrarán ${coches.length} coches (los talleres y sus teléfonos se quedan)${conCuenta ? dondeSeBorra : ''}. Pulsa otra vez para borrar.`,
      );
      return;
    }
    // Segunda: borramos y ofrecemos deshacer.
    setBorrando(null);
    setPendiente(null);
    setConfirmar(false);
    if (que === 'todo') {
      const foto = borrarTodo();
      onBorrado(`Borrados ${foto.talleres.length} talleres y ${foto.coches.length + (foto.cerrados?.length ?? 0)} coches`, () => restaurarDatos(foto));
    } else if (que === 'cerrados') {
      const borrados = vaciarCerrados();
      onBorrado(`Borrados ${borrados.length} coches cerrados`, () => restaurarCerrados(borrados));
    } else {
      const antes: Datos = { talleres, coches, cerrados };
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

  // Exporta los coches cerrados a CSV (con la fecha de cierre).
  const exportarCerrados = async () => {
    try {
      const resultado = await guardarArchivo(`coches-cerrados-${fechaIso(hoy())}.csv`, crearCsvCerrados({ talleres, coches, cerrados }), 'text/csv');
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
        {conCuenta
          ? 'Los datos se guardan en este dispositivo y en tu cuenta de internet.'
          : 'Los datos se guardan en este dispositivo. Para pasarlos a otro, entra en «Internet» o guarda una copia de seguridad y recupérala allí.'}
      </Text>
      <View accessibilityRole="tablist" style={[estilos.pestanas, { backgroundColor: colores.relleno }]}>
        {PESTANAS.map((p) => {
          const activa = p.clave === pestana;
          return (
            <Pressable
              key={p.clave}
              accessibilityRole="tab"
              accessibilityLabel={p.texto}
              accessibilityState={{ selected: activa }}
              onPress={() => elegirPestana(p.clave)}
              style={[estilos.pestana, activa && { backgroundColor: colores.primario }]}
            >
              <Ionicons name={p.icono} size={20} color={activa ? colores.sobrePrimario : colores.textoSecundario} />
              <Text numberOfLines={1} style={[estilos.pestanaTexto, { color: activa ? colores.sobrePrimario : colores.textoSecundario }]}>
                {estrecho ? p.corto : p.texto}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[estilos.resumen, { color: colores.texto }]}>{resumen}</Text>
      {mensaje ? <Text style={[estilos.texto, { color: esError ? colores.grave : colores.texto }]}>{mensaje}</Text> : null}
      {pestana === 'copia' && recuperables ? (
        <View style={[estilos.vistaPrevia, { backgroundColor: colores.relleno }]}>
          <Text style={[estilos.resumen, { color: colores.texto }]}>
            Se pasarán {recuperables.coches.length} {recuperables.coches.length === 1 ? 'coche' : 'coches'} a Cerrados
          </Text>
          {recuperables.coches.slice(0, 10).map((c) => (
            <Text key={c.id} style={[estilos.pequeno, { color: colores.textoSecundario }]}>
              {[c.modelo, c.matricula, c.nombreTaller || talleres.find((t) => t.id === c.tallerId)?.nombre || '(sin taller)'].filter(Boolean).join(' · ')}
            </Text>
          ))}
          {recuperables.coches.length > 10 ? <Text style={[estilos.pequeno, { color: colores.textoSecundario }]}>y {recuperables.coches.length - 10} más</Text> : null}
          <Boton tipo="primario" texto="Pasar a Cerrados" onPress={aplicarRecuperacion} />
          <Boton texto="Cancelar" onPress={() => setRecuperables(null)} />
        </View>
      ) : null}
      {pestana === 'copia' && pendiente ? <Boton tipo="peligro" texto={confirmar ? 'Pulsa otra vez para confirmar' : 'Sustituir datos'} onPress={sustituir} /> : null}

      {pestana === 'talleres' ? (
        <View style={estilos.botones}>
          <TarjetaAccion titulo="+ Taller nuevo" descripcion="Añade un taller con su teléfono" icono="add-circle-outline" color={colores.primario} fondoIcono={colores.relleno} onPress={onNuevoTaller} />
          {PUEDE_RECUPERAR ? (
            <TarjetaAccion titulo="Importar lista de talleres" descripcion="Nombres, teléfonos y excedencias desde un archivo" icono="download-outline" color={colores.primario} fondoIcono={colores.relleno} onPress={() => { setSoloTalleres(true); setImportando(true); }} />
          ) : null}
          <TarjetaAccion titulo="Exportar talleres (CSV)" descripcion="Tu lista de talleres para Excel" icono="share-outline" color={colores.aviso} fondoIcono={colores.avisoSuave} onPress={exportarTalleres} />
        </View>
      ) : null}
      {/* Todos los talleres (también los que no tienen coches), A–Z; tocar uno abre su formulario. */}
      {pestana === 'talleres' && talleres.length > 0 ? (
        <View style={[estilos.listaTalleres, { backgroundColor: colores.relleno }]}>
          <ScrollView nestedScrollEnabled style={estilos.listaTalleresScroll}>
            {listaTalleres.map(({ taller, numero }) => (
              <Pressable
                key={taller.id}
                accessibilityRole="button"
                accessibilityLabel={`Editar taller ${taller.nombre}, ${numero} ${numero === 1 ? 'coche' : 'coches'}${taller.excedencia ? ', Excedencia' : ''}`}
                onPress={() => onEditarTaller(taller.id)}
                style={({ pressed }) => [estilos.filaTaller, { borderTopColor: colores.separador, opacity: pressed ? 0.6 : 1 }]}
              >
                <View style={estilos.tarjetaTextos}>
                  <Text style={[estilos.tarjetaTitulo, { color: colores.texto }]} numberOfLines={1}>{taller.nombre}</Text>
                  {taller.telefono ? <Text style={[estilos.pequeno, { color: colores.textoSecundario }]}>{taller.telefono}</Text> : null}
                </View>
                {taller.excedencia ? (
                  <View style={[estilos.etiquetaTaller, { backgroundColor: colores.tarjeta }]}>
                    <Text style={[estilos.pequeno, { color: colores.textoSecundario, fontWeight: '700' }]}>Excedencia</Text>
                  </View>
                ) : null}
                <View style={[estilos.etiquetaTaller, { backgroundColor: colores.primario }]}>
                  <Text style={[estilos.pequeno, { color: colores.sobrePrimario, fontWeight: '700' }]}>{numero}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colores.textoSecundario} />
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {pestana === 'coches' ? (
        <>
          <View style={estilos.botones}>
            {PUEDE_RECUPERAR ? (
              <TarjetaAccion titulo="Importar Excel, ODS, CSV o PDF" descripcion="Tu hoja, listado de encargos o carátulas" icono="download-outline" color={colores.primario} fondoIcono={colores.relleno} onPress={() => { setSoloTalleres(false); setImportando(true); }} />
            ) : null}
            <TarjetaAccion titulo="Exportar a Excel (CSV)" descripcion="Todos los coches en una hoja de cálculo" icono="share-outline" color={colores.aviso} fondoIcono={colores.avisoSuave} onPress={exportar} />
            <TarjetaAccion titulo="Exportar cerrados (CSV)" descripcion={`Los ${cerrados.length} coches de Cerrados, con su fecha de cierre`} icono="archive-outline" color={colores.aviso} fondoIcono={colores.avisoSuave} onPress={exportarCerrados} />
          </View>
          <Text style={[estilos.zona, { color: colores.grave }]}>Zona de peligro</Text>
          <Text style={[estilos.pequeno, { color: colores.textoSecundario }]}>Antes, puedes guardar una copia de seguridad</Text>
          <TarjetaAccion peligro titulo={borrando === 'coches' ? 'Pulsa otra vez para borrar los coches' : 'Borrar solo los coches'} descripcion="Los talleres y sus teléfonos se quedan" icono="trash-outline" color={colores.grave} fondoIcono={colores.graveSuave} onPress={() => borrar('coches')} />
          <TarjetaAccion peligro titulo={borrando === 'cerrados' ? 'Pulsa otra vez para vaciar Cerrados' : 'Vaciar cerrados'} descripcion="Borra para siempre los coches de la carpeta Cerrados" icono="trash-outline" color={colores.grave} fondoIcono={colores.graveSuave} onPress={() => borrar('cerrados')} />
        </>
      ) : null}

      {pestana === 'copia' ? (
        <>
          <View style={estilos.botones}>
            <TarjetaAccion titulo="Guardar copia de seguridad" descripcion="Un archivo con todo, para pasarlo a otro dispositivo" icono="save-outline" color={colores.primario} fondoIcono={colores.relleno} onPress={guardarCopia} />
            {PUEDE_RECUPERAR ? (
              <TarjetaAccion titulo="Recuperar copia" descripcion="Vuelve a cargar una copia guardada" icono="refresh-outline" color={colores.cierre} fondoIcono={colores.cierreSuave} onPress={recuperar} />
            ) : null}
            {PUEDE_RECUPERAR ? (
              <TarjetaAccion titulo="Recuperar cerrados de una copia antigua" descripcion="Pasa a Cerrados los coches de una copia o Excel antiguo que ya no están en tu lista" icono="archive-outline" color={colores.aviso} fondoIcono={colores.avisoSuave} onPress={elegirParaRecuperar} />
            ) : null}
          </View>
          <Text style={[estilos.zona, { color: colores.grave }]}>Zona de peligro</Text>
          <Text style={[estilos.pequeno, { color: colores.textoSecundario }]}>Antes, puedes guardar una copia de seguridad</Text>
          <TarjetaAccion peligro titulo={borrando === 'todo' ? 'Pulsa otra vez para borrar todo' : 'Borrar todos los datos'} descripcion="Talleres, coches, cerrados y documentos de este dispositivo" icono="trash-outline" color={colores.grave} fondoIcono={colores.graveSuave} onPress={() => borrar('todo')} />
        </>
      ) : null}
      {pestana === 'internet' ? <PanelInternet onRecuperada={onBorrado} /> : null}
      <VentanaImportar visible={importando} soloTalleres={soloTalleres} onCerrar={() => setImportando(false)} />
    </Ventana>
  );
}

// Estilos.
const estilos = StyleSheet.create({
  texto: { fontSize: 15, lineHeight: 21 },
  pequeno: { fontSize: 13, lineHeight: 18 },
  botones: { gap: ESPACIO.s },
  pestanas: { flexDirection: 'row', borderRadius: RADIO.m, padding: ESPACIO.xs, gap: ESPACIO.xs },
  pestana: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: ESPACIO.s, paddingHorizontal: ESPACIO.xs, borderRadius: RADIO.s, minHeight: 56 },
  listaTalleres: { borderRadius: RADIO.m, overflow: 'hidden' },
  listaTalleresScroll: { maxHeight: 320 },
  filaTaller: { flexDirection: 'row', alignItems: 'center', gap: ESPACIO.s, minHeight: 52, paddingHorizontal: ESPACIO.m, paddingVertical: ESPACIO.xs, borderTopWidth: StyleSheet.hairlineWidth },
  etiquetaTaller: { minWidth: 24, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 2, alignItems: 'center' },
  pestanaTexto: { fontSize: 12, fontWeight: '600' },
  resumen: { fontSize: 16, fontWeight: '600' },
  vistaPrevia: { gap: ESPACIO.s, padding: ESPACIO.m, borderRadius: RADIO.m },
  zona: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', marginTop: ESPACIO.s },
  tarjeta: { flexDirection: 'row', alignItems: 'center', gap: ESPACIO.m, padding: ESPACIO.m, borderRadius: RADIO.m, minHeight: 64 },
  circulo: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  tarjetaTextos: { flex: 1, gap: 2 },
  tarjetaTitulo: { fontSize: 16, fontWeight: '600' },
});
