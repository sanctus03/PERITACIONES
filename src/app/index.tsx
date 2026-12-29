// =============================================================================
// PANTALLA ÚNICA: PERITAR (coches para cerrar)
// -----------------------------------------------------------------------------
// Cabecera fija (título, totales automáticos, buscador, "+ Coche", "Datos" y
// selector de vista Coches / Por taller / Avisos / Cerrados) y debajo la lista,
// que es lo único que se desplaza. Tocar "+1 semana", "+1 mes" o "Conf. cierre" filtra la lista. Desde aquí se abren los
// formularios, la ventana de datos y la de novedades (en la web y en el programa
// de Windows se abre sola si hay versiones nuevas). Tras cerrar un coche o borrar un taller
// sale una barra con "Deshacer" durante 8 segundos.
// En el ordenador: "/" enfoca el buscador y "n" abre un coche nuevo y "t" un taller nuevo
// (solo si no se estaba escribiendo: ver compartido/atajos.ts).
// =============================================================================

// Almacenamiento de preferencias.
import AsyncStorage from '@react-native-async-storage/async-storage';
// Estado y efectos.
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
// Zona segura.
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// Datos.
import { useAlmacen, useDatosCargados } from '@/datos/almacen';
import { calcularTotales, filtrarPorAviso, idsExcedencia, leerOrdenGuardado, leerVistaGuardada, ORDEN_INICIAL, type FiltroAviso, type Orden } from '@/datos/calculos';
import { type Coche, type Taller, textoMotivoCierre, type MotivoCierre } from '@/datos/tipos';
// Componentes y tema.
import { Boton, Chip } from '@/compartido/componentes';
import { ANCHO_TABLA, ESPACIO, RADIO, useTema } from '@/compartido/tema';
// Pantallas.
import { FormularioCoche } from '@/features/coches/FormularioCoche';
import { IndicadorSincro } from '@/features/sincro/IndicadorSincro';
import { leerCopiaPrevia } from '@/sincro/copia-previa';
import { VentanaDatos } from '@/features/copia/VentanaDatos';
import { VentanaDocumentos } from '@/features/documentos/VentanaDocumentos';
import { CLAVE_NOVEDADES, debeMostrarAviso, VERSION_NOVEDADES } from '@/features/novedades/aviso';
import { VentanaNovedades } from '@/features/novedades/VentanaNovedades';
import { idsDocumentos, limpiarHuerfanos } from '@/datos/documentos';
import { VistaCoches, VistaPorTaller } from '@/features/lista/Vistas';
import { VistaAvisos } from '@/features/lista/VistaAvisos';
import { VistaCerrados } from '@/features/lista/VistaCerrados';
import { useNotaEnEdicion } from '@/features/lista/notaEnEdicion';
import { crearGuardaAtajos } from '@/compartido/atajos';
import { textoFranquicia } from '@/datos/franquicia';
import { FormularioTaller } from '@/features/talleres/FormularioTaller';

// Clave donde se guardan las preferencias.
const CLAVE_PREFERENCIAS = 'coches-para-cerrar-preferencias';
// Atajos de una tecla: solo tras un rato sin escribir.
const guardaAtajos = crearGuardaAtajos();
// ¿Es un campo de texto?
const esCampo = (el: HTMLElement | null) => !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
// Segundos que dura el aviso "Deshacer".
const MS_DESHACER = 8000;

// Vistas posibles.
type Vista = 'coches' | 'taller' | 'avisos' | 'cerrados';

// Aviso con "Deshacer".
interface Deshacer {
  texto: string; // Qué pasó.
  accion: () => void; // Cómo se deshace.
  ms?: number; // Cuánto dura el aviso (por defecto MS_DESHACER).
}

// Ficha de totales: número grande y nombre debajo. Con onPress es un filtro (se marca al activarlo).
function Ficha({ valor, texto, etiqueta, color, suave, activa, onPress, movil }: {
  valor: number; // Número que se ve.
  texto: string; // Nombre corto debajo.
  etiqueta: string; // Frase para lectores de pantalla.
  color?: string; // Color del número (naranja/rojo en los avisos con coches).
  suave?: string; // Fondo suave cuando hay coches con ese aviso.
  activa?: boolean; // ¿Filtro activo?
  onPress?: () => void; // Si hay, la ficha se puede tocar.
  movil?: boolean; // En el móvil van en dos filas de tres.
}) {
  // Colores.
  const { colores } = useTema();
  // Solo se colorea si hay algo que avisar.
  const destacada = !!color && valor > 0;
  // Contenido.
  const contenido = (
    <>
      <Text style={[estilos.valorFicha, { color: destacada ? color : colores.texto }]}>{valor}</Text>
      <Text style={[estilos.textoFicha, { color: destacada ? color : colores.textoSecundario }]} numberOfLines={1}>
        {texto}
      </Text>
    </>
  );
  // Estilo común (el borde siempre existe para que no salte al activarse).
  const base = [estilos.ficha, movil && estilos.fichaMovil, { backgroundColor: destacada ? suave : colores.tarjeta, borderColor: activa ? color : 'transparent' }];
  // Sin onPress: solo informa.
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={etiqueta} style={base}>
        {contenido}
      </View>
    );
  }
  // Con onPress: es un botón.
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={etiqueta} accessibilityHint="Toca para filtrar la lista" accessibilityState={{ selected: !!activa }} onPress={onPress} style={base}>
      {contenido}
    </Pressable>
  );
}

// Pantalla.
export default function Pantalla() {
  // Colores y medidas.
  const { colores } = useTema();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const tabla = width >= ANCHO_TABLA;
  // Móvil: botón redondo "+" y botones compactos.
  const movil = width < 600;
  // Móvil muy estrecho: letra aún más pequeña en el selector de vista.
  const estrecho = width < 360;
  // Datos.
  const cargados = useDatosCargados();
  const talleres = useAlmacen((s) => s.talleres);
  const coches = useAlmacen((s) => s.coches);
  const cerrados = useAlmacen((s) => s.cerrados);
  const restaurarCoche = useAlmacen((s) => s.restaurarCoche);
  const reabrirCoche = useAlmacen((s) => s.reabrirCoche);
  const borrarCerrado = useAlmacen((s) => s.borrarCerrado);
  const restaurarCerrados = useAlmacen((s) => s.restaurarCerrados);
  const cambiarFechaCierre = useAlmacen((s) => s.cambiarFechaCierre);
  const restaurarTaller = useAlmacen((s) => s.restaurarTaller);
  const alternarPendienteTaller = useAlmacen((s) => s.alternarPendienteTaller);
  const guardarObservaciones = useAlmacen((s) => s.guardarObservaciones);
  const alternarFranquicia = useAlmacen((s) => s.alternarFranquicia);
  const ponerFranquicia = useAlmacen((s) => s.ponerFranquicia);

  // Buscador y vista.
  const [busqueda, setBusqueda] = useState('');
  const [vista, setVista] = useState<Vista>('coches');
  // Orden de la tabla de coches (se recuerda entre sesiones).
  const [orden, setOrden] = useState<Orden>(ORDEN_INICIAL);
  // En «Por taller»: ¿se ocultan los talleres sin coches? (también se recuerda)
  const [ocultarVacios, setOcultarVacios] = useState(false);
  // Filtro por aviso (se activa tocando "+1 semana" o "+1 mes").
  const [filtro, setFiltro] = useState<FiltroAviso>(null);
  // Ventanas abiertas.
  const [cocheAbierto, setCocheAbierto] = useState(false);
  const [idCoche, setIdCoche] = useState<string | null>(null);
  const [tallerInicial, setTallerInicial] = useState<string | null>(null);
  const [tallerAbierto, setTallerAbierto] = useState(false);
  const [idTaller, setIdTaller] = useState<string | null>(null);
  const [datosAbierto, setDatosAbierto] = useState(false);
  // ¿Se abre «Datos» directamente en la pestaña «Internet»?
  const [datosEnInternet, setDatosEnInternet] = useState(false);
  // Ventana «Novedades».
  const [novedadesAbiertas, setNovedadesAbiertas] = useState(false);
  // Última versión cuyas novedades se cerraron (lo leído al arrancar; null si nunca).
  const [novedadesVistas, setNovedadesVistas] = useState<string | null>(null);
  // Coche cuyos documentos se ven en su ventana (null = cerrada).
  const [idDocumentos, setIdDocumentos] = useState<string | null>(null);
  // Aviso con "Deshacer".
  const [deshacer, setDeshacer] = useState<Deshacer | null>(null);
  // Campo de búsqueda (para enfocarlo con "/").
  const refBusqueda = useRef<ComponentRef<typeof TextInput>>(null);

  // ¿Hay alguna ventana abierta?
  const hayVentana = cocheAbierto || tallerAbierto || datosAbierto || novedadesAbiertas || !!idDocumentos;

  // Al abrir la app (con los datos ya leídos) se borran los archivos de documentos que ya no usa ningún coche.
  useEffect(() => {
    if (!cargados) return;
    // También se conservan los de la copia de antes de sincronizar, por si se recupera.
    leerCopiaPrevia()
      .then((previa) => {
        const { coches: abiertos, cerrados: archivados } = useAlmacen.getState();
        return limpiarHuerfanos(idsDocumentos([...abiertos, ...archivados, ...(previa?.datos.coches ?? []), ...(previa?.datos.cerrados ?? [])]));
      })
      .catch(() => {});
  }, [cargados]);

  // En la web y en el programa de Windows, si hay versiones nuevas, la ventana «Novedades» se abre sola.
  useEffect(() => {
    AsyncStorage.getItem(CLAVE_NOVEDADES)
      .then((vista) => {
        setNovedadesVistas(vista);
        if (debeMostrarAviso({ plataforma: Platform.OS, vista })) setNovedadesAbiertas(true);
      })
      .catch(() => {});
  }, []);
  // Al cerrarla se apunta como vista para que no vuelva a salir sola.
  const cerrarNovedades = () => {
    setNovedadesAbiertas(false);
    setNovedadesVistas(VERSION_NOVEDADES);
    AsyncStorage.setItem(CLAVE_NOVEDADES, VERSION_NOVEDADES).catch(() => {});
  };

  // Leemos las preferencias guardadas (si falla, se queda lo de por defecto). Las antiguas traían la vista «taller» o
  // «fecha»: leerOrdenGuardado las migra a la tabla de coches (la vista «taller» vuelve a abrir «Por taller»).
  useEffect(() => {
    AsyncStorage.getItem(CLAVE_PREFERENCIAS)
      .then((texto) => {
        setOrden(leerOrdenGuardado(texto));
        const guardada = leerVistaGuardada(texto);
        setVista(guardada.vista);
        setOcultarVacios(guardada.ocultarVacios);
      })
      .catch(() => {});
  }, []);

  // Guarda las preferencias (sin esperar y sin preocuparse si falla). «Avisos» y «Cerrados» son consultas puntuales: no se guardan.
  const guardarPreferencias = (nuevaVista: 'coches' | 'taller', nuevoOrden: Orden, nuevoOcultar: boolean) => {
    AsyncStorage.setItem(CLAVE_PREFERENCIAS, JSON.stringify({ vista: nuevaVista, orden: nuevoOrden, ocultarVacios: nuevoOcultar })).catch(() => {});
  };
  // Cambia el orden de la tabla de coches y lo guarda.
  const cambiarOrden = (nuevo: Orden) => {
    setOrden(nuevo);
    guardarPreferencias('coches', nuevo, ocultarVacios);
  };

  // El aviso "Deshacer" desaparece solo a los 8 segundos.
  useEffect(() => {
    // Sin aviso, nada.
    if (!deshacer) return;
    // Temporizador.
    const temporizador = setTimeout(() => setDeshacer(null), deshacer.ms ?? MS_DESHACER);
    // Si cambia el aviso, lo cancelamos.
    return () => clearTimeout(temporizador);
  }, [deshacer]);

  // Totales siempre al día: se recalculan con los coches guardados (no se escriben a mano).
  // Talleres en excedencia: sus coches no cuentan el tiempo ni dan aviso.
  const enExcedencia = useMemo(() => idsExcedencia(talleres), [talleres]);
  const totales = useMemo(() => calcularTotales(coches, undefined, enExcedencia), [coches, enExcedencia]);
  // Coches de la pantalla «Avisos» (1 semana o más).
  const numAvisos = totales.semana + totales.quincena + totales.mes;
  // Color de su insignia: el del nivel más grave que tenga algún coche.
  const colorAvisos = totales.mes > 0 ? colores.grave : totales.quincena > 0 ? colores.quincena : colores.aviso;
  // Coches que pasan el filtro por aviso (el buscador se aplica después, dentro de las vistas).
  const cochesVisibles = useMemo(() => filtrarPorAviso(coches, filtro, undefined, enExcedencia), [coches, filtro, enExcedencia]);
  // Tocar una ficha activa su filtro; tocarla otra vez lo quita.
  const alternarFiltro = (nuevo: Exclude<FiltroAviso, null>) => setFiltro((actual) => (actual === nuevo ? null : nuevo));

  // Abre un coche nuevo (con taller opcional).
  const nuevoCoche = useCallback((tallerId: string | null = null) => {
    setIdCoche(null);
    setTallerInicial(tallerId);
    setCocheAbierto(true);
  }, []);

  // Abre un taller nuevo.
  const nuevoTaller = useCallback(() => {
    setIdTaller(null);
    setTallerAbierto(true);
  }, []);

  // Atajos de teclado (solo web).
  useEffect(() => {
    // En el móvil no hay teclado.
    if (Platform.OS !== 'web') return;
    // Al pulsar una tecla.
    const alPulsar = (e: KeyboardEvent) => {
      // Con Ctrl, Alt o Cmd no hacemos nada.
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // Si se está escribiendo o hay una ventana abierta, no.
      const destino = e.target as HTMLElement | null;
      if (esCampo(destino) || hayVentana) return;
      // Con una nota a medias, o si se estaba escribiendo hace un momento, la tecla no es un atajo.
      if (e.key.length !== 1) return;
      if (!guardaAtajos.tecla(Date.now()) || useNotaEnEdicion.getState().cocheId !== null) return;
      // "/" enfoca el buscador.
      if (e.key === '/') {
        e.preventDefault();
        refBusqueda.current?.focus();
      }
      // "n" abre un coche nuevo (si hay talleres no importa: el formulario deja crear uno).
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        nuevoCoche();
      }
      // "t" abre un taller nuevo.
      if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        nuevoTaller();
      }
    };
    // Al salir de un campo de texto se apunta el momento.
    const alSalir = (e: FocusEvent) => {
      if (esCampo(e.target as HTMLElement | null)) guardaAtajos.salioDeCampo(Date.now());
    };
    // Escuchamos.
    document.addEventListener('focusout', alSalir, true);
    document.addEventListener('keydown', alPulsar);
    // Dejamos de escuchar al salir.
    return () => {
      document.removeEventListener('focusout', alSalir, true);
      document.removeEventListener('keydown', alPulsar);
    };
  }, [hayVentana, nuevoCoche, nuevoTaller]);

  // Tras cerrar un coche.
  const alCerrarCoche = (coche: Coche, motivo?: MotivoCierre) => {
    // El aviso dice cómo se ha cerrado: «cerrado», «devuelto» o «visita infructuosa».
    const como = textoMotivoCierre(motivo).toLowerCase() || 'cerrado';
    setDeshacer({ texto: `${coche.modelo} ${coche.matricula} ${como} (está en Cerrados)`.trim(), accion: () => restaurarCoche(coche) });
  };
  // Saca un coche de «Cerrados» y lo vuelve a poner en la lista (se deshace con «Deshacer»).
  const alReabrir = (coche: Coche) => {
    const cerrado = reabrirCoche(coche.id);
    if (cerrado) setDeshacer({ texto: `${`${cerrado.modelo} ${cerrado.matricula}`.trim()} reabierto`, accion: () => restaurarCerrados([cerrado]) });
  };
  // Borra definitivamente un coche cerrado (se deshace con «Deshacer»).
  const alBorrarCerrado = (coche: Coche) => {
    const borrado = borrarCerrado(coche.id);
    if (borrado) setDeshacer({ texto: `${`${borrado.modelo} ${borrado.matricula}`.trim()} borrado definitivamente`, accion: () => restaurarCerrados([borrado]), ms: 12000 });
  };
  // Cambia la fecha de cierre de un cerrado (se deshace con «Deshacer»).
  const alCambiarFechaCierre = (coche: Coche, fecha: string) => {
    const anterior = cambiarFechaCierre(coche.id, fecha);
    if (anterior === undefined) return;
    setDeshacer({ texto: `Fecha de cierre de ${`${coche.modelo} ${coche.matricula}`.trim()} cambiada`, accion: () => cambiarFechaCierre(coche.id, anterior) });
  };
  // Marca o desmarca un coche como «conf. cierre» desde la lista (se deshace tocando el botón otra vez o con «Deshacer»).
  const alternarMarca = (id: string) => {
    const nueva = alternarPendienteTaller(id);
    const coche = useAlmacen.getState().coches.find((c) => c.id === id);
    if (nueva === undefined || !coche) return;
    setDeshacer({
      texto: `${`${coche.modelo} ${coche.matricula}`.trim()} ${nueva ? 'marcado: conf. cierre' : 'sin conf. cierre'}`,
      accion: () => alternarPendienteTaller(id),
    });
  };
  // Botón «FQ» de la fila: marca o desmarca la franquicia aceptada.
  const marcarFranquicia = (id: string) => {
    const antes = alternarFranquicia(id);
    const coche = useAlmacen.getState().coches.find((c) => c.id === id);
    if (!antes || !coche) return;
    setDeshacer({
      texto: `${`${coche.modelo} ${coche.matricula}`.trim()}: franquicia ${textoFranquicia(coche) || 'sin marcar'}`,
      accion: () => ponerFranquicia(id, antes),
    });
  };
  // Guarda observaciones escritas en la propia fila.
  const guardarNota = (id: string, texto: string) => {
    const anterior = guardarObservaciones(id, texto);
    if (anterior === undefined) return;
    setDeshacer({ texto: 'Observaciones guardadas', accion: () => guardarObservaciones(id, anterior) });
  };
  // Tras borrar un taller y sus coches (deshacer los repone sin duplicar: restaurar filtra por id).
  const alBorrarTallerConCoches = (taller: Taller, cochesTaller: Coche[]) =>
    setDeshacer({
      texto: `Taller ${taller.nombre} y ${cochesTaller.length} ${cochesTaller.length === 1 ? 'coche borrados' : 'coches borrados'}`,
      accion: () => {
        restaurarTaller(taller);
        cochesTaller.forEach(restaurarCoche);
      },
    });
  // Tras borrar datos desde la ventana Datos (15 s para poder deshacer).
  const alBorrarDatos = (texto: string, accion: () => void) => setDeshacer({ texto, accion, ms: 15000 });
  // Tras borrar un taller.
  const alBorrarTaller = (taller: Taller) => setDeshacer({ texto: `Taller ${taller.nombre} borrado`, accion: () => restaurarTaller(taller) });

  // Mientras se leen los datos.
  if (!cargados) {
    return (
      <View style={[estilos.centro, { backgroundColor: colores.fondo }]}>
        <Text style={{ color: colores.textoSecundario, fontSize: 16 }}>Cargando…</Text>
      </View>
    );
  }

  // Propiedades comunes de las vistas.
  const propiedades = {
    talleres,
    coches: cochesVisibles,
    busqueda,
    tabla,
    filtro,
    onAlternarMarca: alternarMarca,
    onAlternarFranquicia: marcarFranquicia,
    onGuardarObservaciones: guardarNota,
    onAbrirDocumentos: setIdDocumentos,
    onAbrirCoche: (id: string) => {
      setIdCoche(id);
      setTallerInicial(null);
      setCocheAbierto(true);
    },
  };

  // Dibujo.
  return (
    <View style={[estilos.pantalla, { backgroundColor: colores.fondo, paddingTop: insets.top }]}>
      {/* Cabecera fija: no se mueve al desplazar la lista (título, totales, buscador y vista). */}
      <View style={[estilos.cabecera, { backgroundColor: colores.fondo, borderBottomColor: colores.separador }]}>
        <View style={estilos.columna}>
          {/* Título y botones. */}
          <View style={estilos.barra}>
            {/* Logo de MMT a la izquierda del título; el título se encoge antes de empujar los botones. */}
            <View style={[estilos.marca, movil && estilos.marcaMovil]}>
              <Image
                source={require('../../assets/logo-mmt.png')}
                style={[estilos.logo, { height: estrecho ? 22 : movil ? 26 : 40, width: (estrecho ? 22 : movil ? 26 : 40) * (971 / 481) }]}
                resizeMode="contain"
                accessibilityRole="image"
                accessibilityLabel="MMT Seguros"
              />
              <View style={estilos.titulo}>
                <Text style={[estilos.textoTitulo, movil && estilos.textoTituloMovil, estrecho && estilos.textoTituloEstrecho, { color: colores.primario }]} accessibilityRole="header">
                  PERITAR
                </Text>
                <Text style={[estilos.subtitulo, { color: colores.textoSecundario }]}>Coches para cerrar</Text>
                <IndicadorSincro
                  onPress={() => {
                    setDatosEnInternet(true);
                    setDatosAbierto(true);
                  }}
                />
              </View>
            </View>
            {/* En el móvil los tres botones son solo icono, para que el título no se parta. */}
            <View style={[estilos.botones, movil && estilos.botonesMovil]}>
              {/* En el móvil el "+ Coche" es el botón redondo de abajo. */}
              {movil ? null : <Boton tipo="primario" icono="add" texto="Coche" etiqueta="Nuevo coche" onPress={() => nuevoCoche()} />}
              <Boton icono="megaphone-outline" texto="Novedades" soloIcono={movil} onPress={() => setNovedadesAbiertas(true)} />
              <Boton icono="business-outline" texto="Taller" etiqueta="Nuevo taller" soloIcono={movil} onPress={nuevoTaller} />
              <Boton icono="folder-open-outline" texto="Datos" soloIcono={movil} onPress={() => {
                setDatosEnInternet(false);
                setDatosAbierto(true);
              }} />
            </View>
          </View>

          {/* Totales automáticos (se calculan solos con los coches guardados). */}
          <View style={[estilos.fichas, movil && estilos.fichasMovil]}>
            <Ficha valor={totales.coches} texto="Coches" etiqueta={`${totales.coches} ${totales.coches === 1 ? 'coche' : 'coches'} en total`} movil={movil} />
            <Ficha
              valor={totales.semana}
              texto="+1 semana"
              etiqueta={`${totales.semana} con más de una semana`}
              color={colores.aviso}
              suave={colores.avisoSuave}
              activa={filtro === 'semana'}
              onPress={() => alternarFiltro('semana')}
              movil={movil}
            />
            <Ficha
              valor={totales.quincena}
              texto="+14 días"
              etiqueta={`${totales.quincena} con +14 días`}
              color={colores.quincena}
              suave={colores.quincenaSuave}
              activa={filtro === 'quincena'}
              onPress={() => alternarFiltro('quincena')}
              movil={movil}
            />
            <Ficha
              valor={totales.mes}
              texto="+1 mes"
              etiqueta={`${totales.mes} con más de un mes`}
              color={colores.grave}
              suave={colores.graveSuave}
              activa={filtro === 'mes'}
              onPress={() => alternarFiltro('mes')}
              movil={movil}
            />
            <Ficha
              valor={totales.esperaTaller}
              texto="Conf. cierre"
              etiqueta={`${totales.esperaTaller} marcados como conf. cierre`}
              color={colores.cierre}
              suave={colores.cierreSuave}
              activa={filtro === 'taller'}
              onPress={() => alternarFiltro('taller')}
              movil={movil}
            />
            <Ficha valor={totales.talleres} texto="Talleres" etiqueta={`${totales.talleres} talleres con coches`} movil={movil} />
          </View>
          {/* Filtro activo y coches sin fecha (solo si hay algo que decir). */}
          {vista !== 'cerrados' && vista !== 'avisos' && (filtro || totales.sinFecha > 0) ? (
            <View style={estilos.avisos}>
              {filtro ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Quitar filtro"
                  onPress={() => setFiltro(null)}
                  style={[estilos.quitarFiltro, { backgroundColor: colores.primario }]}
                >
                  <Text style={[estilos.textoQuitar, { color: colores.sobrePrimario }]}>Solo {filtro === 'semana' ? '+1 semana' : filtro === 'quincena' ? '+14 días' : filtro === 'mes' ? '+1 mes' : 'conf. cierre'}</Text>
                  <Ionicons name="close-circle" size={18} color={colores.sobrePrimario} />
                  <Text style={[estilos.textoQuitar, { color: colores.sobrePrimario }]}>Quitar filtro</Text>
                </Pressable>
              ) : null}
              {totales.sinFecha > 0 ? (
                <Text style={[estilos.sinFecha, { color: colores.grave }]}>
                  {totales.sinFecha} sin fecha de entrada
                </Text>
              ) : null}
            </View>
          ) : null}

          {/* Buscador con lupa y botón para borrar. */}
          <View style={[estilos.cajaBusqueda, { backgroundColor: colores.tarjeta }]}>
            <Ionicons name="search" size={20} color={colores.textoSecundario} style={estilos.lupa} />
            <TextInput
              ref={refBusqueda}
              accessibilityLabel="Buscar"
              value={busqueda}
              onChangeText={setBusqueda}
              placeholder="Buscar matrícula, modelo, taller…"
              placeholderTextColor={colores.textoSecundario}
              autoCorrect={false}
              style={[estilos.busqueda, { color: colores.texto }]}
            />
            {busqueda ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Borrar búsqueda" onPress={() => setBusqueda('')} style={estilos.borrar}>
                <Ionicons name="close-circle" size={20} color={colores.textoSecundario} />
              </Pressable>
            ) : null}
          </View>

          {/* Selector de vista. */}
          <View style={estilos.selector}>
            <View style={[estilos.segmentos, movil && estilos.segmentosMovil, { backgroundColor: colores.relleno }]}>
              {(['coches', 'taller', 'avisos', 'cerrados'] as const).map((opcion) => {
                const elegida = vista === opcion;
                const texto = opcion === 'coches' ? `Coches (${coches.length})` : opcion === 'taller' ? 'Por taller' : opcion === 'avisos' ? `Avisos (${numAvisos})` : `Cerrados (${cerrados.length})`;
                // Con coches avisados, «Avisos» destaca: su número va en una insignia del color del aviso más grave.
                const insignia = opcion === 'avisos' && numAvisos > 0;
                const estiloTexto = { color: elegida ? colores.primario : insignia ? colorAvisos : colores.texto, fontWeight: elegida || insignia ? '700' : '500', fontSize: estrecho ? 12 : movil ? 13 : 15 } as const;
                return (
                  <Pressable
                    key={opcion}
                    accessibilityRole="button"
                    accessibilityLabel={texto}
                    accessibilityState={{ selected: elegida }}
                    onPress={() => {
                      setVista(opcion);
                      // «Avisos» y «Cerrados» son consultas puntuales: al abrir la app se vuelve a la última vista de la lista.
                      if (opcion === 'coches' || opcion === 'taller') guardarPreferencias(opcion, orden, ocultarVacios);
                    }}
                    style={[estilos.segmento, movil && estilos.segmentoMovil, elegida && { backgroundColor: colores.tarjeta }]}
                  >
                    <Text style={estiloTexto} numberOfLines={1}>
                      {insignia ? 'Avisos' : texto}
                    </Text>
                    {insignia ? (
                      <View style={[estilos.insignia, { backgroundColor: colorAvisos }]}>
                        <Text style={[estilos.textoInsignia, { color: colores.sobrePrimario }]}>{numAvisos}</Text>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
            {vista === 'taller' ? (
              <Chip
                texto="Ocultar talleres sin coches"
                activo={ocultarVacios}
                onPress={() => {
                  setOcultarVacios(!ocultarVacios);
                  guardarPreferencias('taller', orden, !ocultarVacios);
                }}
              />
            ) : null}
          </View>
        </View>
      </View>

      {/* Lista (esto es lo único que se desplaza). */}
      <ScrollView contentContainerStyle={[estilos.contenido, { paddingBottom: 120 + insets.bottom }]} keyboardShouldPersistTaps="handled">
        <View style={estilos.columna}>
          {vista === 'cerrados' ? (
            <VistaCerrados talleres={talleres} cerrados={cerrados} busqueda={busqueda} onReabrir={alReabrir} onBorrar={alBorrarCerrado} onCambiarFecha={alCambiarFechaCierre} onAbrirDocumentos={setIdDocumentos} />
          ) : vista === 'avisos' ? (
            <VistaAvisos
              {...propiedades}
              coches={coches}
              onAbrirTaller={(id) => {
                setIdTaller(id);
                setTallerAbierto(true);
              }}
            />
          ) : talleres.length === 0 ? (
            <View style={estilos.vacioCaja}>
              <Ionicons name="car-outline" size={48} color={colores.textoSecundario} />
              <Text style={[estilos.vacio, { color: colores.texto, fontWeight: '700', fontSize: 18 }]}>Empieza apuntando un coche</Text>
              <Text style={[estilos.vacio, { color: colores.textoSecundario }]}>
                Pulsa «+ Coche»: puedes crear el taller desde el propio formulario. Si ya tienes una copia o una hoja de cálculo, ábrela desde «Datos».
              </Text>
              <Boton tipo="primario" icono="add" texto="Apuntar el primer coche" onPress={() => nuevoCoche()} />
            </View>
          ) : vista === 'taller' ? (
            <VistaPorTaller
              {...propiedades}
              mostrarVacios={!ocultarVacios && !filtro}
              onAbrirTaller={(id) => {
                setIdTaller(id);
                setTallerAbierto(true);
              }}
              onNuevoCoche={(id) => nuevoCoche(id)}
            />
          ) : (
            <VistaCoches
              {...propiedades}
              orden={orden}
              onOrden={cambiarOrden}
              onAbrirTaller={(id) => {
                setIdTaller(id);
                setTallerAbierto(true);
              }}
            />
          )}
        </View>
      </ScrollView>

      {/* Botón redondo "+" para un coche nuevo (solo en el móvil). */}
      {movil ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Nuevo coche"
          onPress={() => nuevoCoche()}
          style={({ pressed }) => [
            estilos.flotante,
            { bottom: ESPACIO.l + insets.bottom, backgroundColor: colores.primario, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <Ionicons name="add" size={32} color={colores.sobrePrimario} />
        </Pressable>
      ) : null}

      {/* Aviso con "Deshacer". */}
      {deshacer ? (
        <View style={[estilos.aviso, { bottom: ESPACIO.l + insets.bottom + (movil ? 68 : 0), backgroundColor: '#0F1B2D' }]} accessibilityLiveRegion="polite">
          <Text style={[estilos.textoAviso, { color: '#FFFFFF' }]}>{deshacer.texto}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              deshacer.accion();
              setDeshacer(null);
            }}
          >
            <Text style={[estilos.textoAviso, { color: '#7CC0FF', fontWeight: '700' }]}>Deshacer</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Ventanas. */}
      <FormularioCoche
        visible={cocheAbierto}
        id={idCoche}
        tallerInicial={tallerInicial}
        onCerrar={() => setCocheAbierto(false)}
        onCerrado={alCerrarCoche}
      />
      <FormularioTaller visible={tallerAbierto} id={idTaller} onCerrar={() => setTallerAbierto(false)} onBorrado={alBorrarTaller} onBorradoConCoches={alBorrarTallerConCoches} />
      <VentanaDocumentos id={idDocumentos} onCerrar={() => setIdDocumentos(null)} />
      <VentanaNovedades
        visible={novedadesAbiertas}
        vista={novedadesVistas}
        onCerrar={cerrarNovedades}
        onAbrirInternet={() => {
          cerrarNovedades();
          setDatosEnInternet(true);
          setDatosAbierto(true);
        }}
      />
      <VentanaDatos
        visible={datosAbierto}
        enInternet={datosEnInternet}
        onCerrar={() => setDatosAbierto(false)}
        onBorrado={alBorrarDatos}
        onNuevoTaller={() => {
          setDatosAbierto(false);
          setIdTaller(null);
          setTallerAbierto(true);
        }}
        onEditarTaller={(id) => {
          setDatosAbierto(false);
          setIdTaller(id);
          setTallerAbierto(true);
        }}
      />
    </View>
  );
}

// Estilos.
const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  cabecera: { paddingHorizontal: ESPACIO.m, paddingTop: ESPACIO.s, paddingBottom: ESPACIO.m, borderBottomWidth: StyleSheet.hairlineWidth },
  contenido: { paddingHorizontal: ESPACIO.m, paddingTop: ESPACIO.m },
  columna: { width: '100%', maxWidth: 1240, alignSelf: 'center', gap: ESPACIO.s },
  barra: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: ESPACIO.s },
  marca: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  logo: { borderRadius: 3, flexShrink: 0 },
  titulo: { flexShrink: 1 },
  textoTitulo: { fontSize: 26, fontWeight: '800', letterSpacing: 1.5, lineHeight: 30 },
  // Móvil: cabecera más apretada.
  marcaMovil: { gap: 8 },
  textoTituloMovil: { fontSize: 20, letterSpacing: 1 },
  textoTituloEstrecho: { fontSize: 18 },
  botonesMovil: { gap: ESPACIO.xs },
  subtitulo: { fontSize: 12, fontWeight: '500' },
  botones: { flexDirection: 'row', gap: ESPACIO.s },
  fichas: { flexDirection: 'row', gap: ESPACIO.s },
  ficha: { flex: 1, minWidth: 0, minHeight: 56, borderRadius: RADIO.m, borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingVertical: ESPACIO.xs },
  // Móvil: seis fichas no caben en una línea sin cortar los nombres.
  fichasMovil: { flexWrap: 'wrap' },
  fichaMovil: { flexBasis: '30%', flexGrow: 1 },
  valorFicha: { fontSize: 22, fontWeight: '800', lineHeight: 26 },
  textoFicha: { fontSize: 12, fontWeight: '600' },
  avisos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: ESPACIO.s },
  quitarFiltro: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: ESPACIO.m, borderRadius: 22 },
  textoQuitar: { fontSize: 14, fontWeight: '600' },
  sinFecha: { fontSize: 13, fontWeight: '600' },
  cajaBusqueda: { flexDirection: 'row', alignItems: 'center', minHeight: 44, borderRadius: RADIO.m },
  lupa: { marginLeft: ESPACIO.m },
  busqueda: { flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: ESPACIO.s, fontSize: 16 },
  borrar: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  selector: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: ESPACIO.s },
  segmentos: { flexDirection: 'row', borderRadius: RADIO.s, padding: 3 },
  segmento: { minHeight: 38, paddingHorizontal: ESPACIO.m, borderRadius: 6, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center' },
  // Móvil: los cuatro apartados ocupan todo el ancho, repartido según su texto.
  segmentosMovil: { width: '100%' },
  segmentoMovil: { flexGrow: 1, paddingHorizontal: 2 },
  insignia: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  textoInsignia: { fontSize: 11, fontWeight: '800' },
  vacioCaja: { alignItems: 'center', gap: ESPACIO.m, paddingVertical: ESPACIO.xl * 2, paddingHorizontal: ESPACIO.l },
  vacio: { textAlign: 'center', fontSize: 15, lineHeight: 22 },
  flotante: {
    position: 'absolute',
    right: ESPACIO.l,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    // Sombra suave (en la web se traduce a box-shadow).
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  aviso: {
    position: 'absolute',
    alignSelf: 'center',
    left: ESPACIO.m,
    right: ESPACIO.m,
    maxWidth: 520,
    marginHorizontal: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ESPACIO.l,
    padding: ESPACIO.m,
    borderRadius: RADIO.m,
  },
  textoAviso: { fontSize: 15, flexShrink: 1 },
});
