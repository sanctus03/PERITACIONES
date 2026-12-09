// =============================================================================
// PANTALLA ÚNICA: COCHES PARA CERRAR
// -----------------------------------------------------------------------------
// Barra superior (título, total, buscador, "+ Coche", "Datos"), selector de
// vista (Por taller / Por fecha) y la lista. Desde aquí se abren los
// formularios y la ventana de datos. Tras cerrar un coche o borrar un taller
// sale una barra con "Deshacer" durante 8 segundos.
// En el ordenador: "/" enfoca el buscador y "n" abre un coche nuevo.
// =============================================================================

// Almacenamiento de preferencias.
import AsyncStorage from '@react-native-async-storage/async-storage';
// Estado y efectos.
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
// Zona segura.
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// Datos.
import { useAlmacen, useDatosCargados } from '@/datos/almacen';
import type { Coche, Taller } from '@/datos/tipos';
// Componentes y tema.
import { Boton, Chip } from '@/compartido/componentes';
import { ANCHO_TABLA, ESPACIO, RADIO, useTema } from '@/compartido/tema';
// Pantallas.
import { FormularioCoche } from '@/features/coches/FormularioCoche';
import { VentanaDatos } from '@/features/copia/VentanaDatos';
import { VistaPorFecha, VistaPorTaller } from '@/features/lista/Vistas';
import { FormularioTaller } from '@/features/talleres/FormularioTaller';

// Clave donde se guardan las preferencias.
const CLAVE_PREFERENCIAS = 'coches-para-cerrar-preferencias';
// Segundos que dura el aviso "Deshacer".
const MS_DESHACER = 8000;

// Vistas posibles.
type Vista = 'taller' | 'fecha';

// Aviso con "Deshacer".
interface Deshacer {
  texto: string; // Qué pasó.
  accion: () => void; // Cómo se deshace.
}

// Pantalla.
export default function Pantalla() {
  // Colores y medidas.
  const { colores } = useTema();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const tabla = width >= ANCHO_TABLA;
  // Datos.
  const cargados = useDatosCargados();
  const talleres = useAlmacen((s) => s.talleres);
  const coches = useAlmacen((s) => s.coches);
  const restaurarCoche = useAlmacen((s) => s.restaurarCoche);
  const restaurarTaller = useAlmacen((s) => s.restaurarTaller);

  // Buscador y vista.
  const [busqueda, setBusqueda] = useState('');
  const [vista, setVista] = useState<Vista>('taller');
  const [verVacios, setVerVacios] = useState(false);
  // Ventanas abiertas.
  const [cocheAbierto, setCocheAbierto] = useState(false);
  const [idCoche, setIdCoche] = useState<string | null>(null);
  const [tallerInicial, setTallerInicial] = useState<string | null>(null);
  const [tallerAbierto, setTallerAbierto] = useState(false);
  const [idTaller, setIdTaller] = useState<string | null>(null);
  const [datosAbierto, setDatosAbierto] = useState(false);
  // Aviso con "Deshacer".
  const [deshacer, setDeshacer] = useState<Deshacer | null>(null);
  // Campo de búsqueda (para enfocarlo con "/").
  const refBusqueda = useRef<ComponentRef<typeof TextInput>>(null);

  // ¿Hay alguna ventana abierta?
  const hayVentana = cocheAbierto || tallerAbierto || datosAbierto;

  // Leemos las preferencias guardadas (si falla, se queda lo de por defecto).
  useEffect(() => {
    AsyncStorage.getItem(CLAVE_PREFERENCIAS)
      .then((texto) => {
        // Sin nada guardado.
        if (!texto) return;
        // Leemos los valores.
        const p = JSON.parse(texto) as { vista?: Vista; verVacios?: boolean };
        if (p.vista === 'taller' || p.vista === 'fecha') setVista(p.vista);
        if (typeof p.verVacios === 'boolean') setVerVacios(p.verVacios);
      })
      .catch(() => {});
  }, []);

  // Guarda las preferencias (sin esperar y sin preocuparse si falla).
  const guardarPreferencias = (nuevaVista: Vista, nuevosVacios: boolean) => {
    AsyncStorage.setItem(CLAVE_PREFERENCIAS, JSON.stringify({ vista: nuevaVista, verVacios: nuevosVacios })).catch(() => {});
  };

  // El aviso "Deshacer" desaparece solo a los 8 segundos.
  useEffect(() => {
    // Sin aviso, nada.
    if (!deshacer) return;
    // Temporizador.
    const temporizador = setTimeout(() => setDeshacer(null), MS_DESHACER);
    // Si cambia el aviso, lo cancelamos.
    return () => clearTimeout(temporizador);
  }, [deshacer]);

  // Abre un coche nuevo (con taller opcional).
  const nuevoCoche = useCallback((tallerId: string | null = null) => {
    setIdCoche(null);
    setTallerInicial(tallerId);
    setCocheAbierto(true);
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
      const escribiendo = !!destino && (destino.tagName === 'INPUT' || destino.tagName === 'TEXTAREA' || destino.isContentEditable);
      if (escribiendo || hayVentana) return;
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
    };
    // Escuchamos.
    document.addEventListener('keydown', alPulsar);
    // Dejamos de escuchar al salir.
    return () => document.removeEventListener('keydown', alPulsar);
  }, [hayVentana, nuevoCoche]);

  // Tras cerrar un coche.
  const alCerrarCoche = (coche: Coche) =>
    setDeshacer({ texto: `${coche.modelo} ${coche.matricula} cerrado`.trim(), accion: () => restaurarCoche(coche) });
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
    coches,
    busqueda,
    tabla,
    onAbrirCoche: (id: string) => {
      setIdCoche(id);
      setTallerInicial(null);
      setCocheAbierto(true);
    },
  };

  // Dibujo.
  return (
    <View style={[estilos.pantalla, { backgroundColor: colores.fondo, paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={[estilos.contenido, { paddingBottom: 120 + insets.bottom }]} keyboardShouldPersistTaps="handled">
        <View style={estilos.columna}>
          {/* Barra superior. */}
          <View style={estilos.barra}>
            <View style={estilos.titulo}>
              <Text style={[estilos.textoTitulo, { color: colores.texto }]} accessibilityRole="header">
                Coches para cerrar
              </Text>
              <View style={[estilos.total, { backgroundColor: colores.banda }]}>
                <Text style={[estilos.textoTotal, { color: colores.primario }]}>
                  {coches.length} {coches.length === 1 ? 'coche' : 'coches'}
                </Text>
              </View>
            </View>
            <TextInput
              ref={refBusqueda}
              accessibilityLabel="Buscar"
              value={busqueda}
              onChangeText={setBusqueda}
              placeholder="Buscar matrícula, modelo, taller…"
              placeholderTextColor={colores.textoSecundario}
              autoCorrect={false}
              style={[estilos.busqueda, { backgroundColor: colores.tarjeta, color: colores.texto }]}
            />
            <View style={estilos.botones}>
              <Boton tipo="primario" texto="+ Coche" onPress={() => nuevoCoche()} />
              <Boton texto="Datos" onPress={() => setDatosAbierto(true)} />
            </View>
          </View>

          {/* Selector de vista. */}
          <View style={estilos.selector}>
            <View style={[estilos.segmentos, { backgroundColor: colores.relleno }]}>
              {(['taller', 'fecha'] as const).map((opcion) => (
                <Pressable
                  key={opcion}
                  accessibilityRole="button"
                  accessibilityState={{ selected: vista === opcion }}
                  onPress={() => {
                    setVista(opcion);
                    guardarPreferencias(opcion, verVacios);
                  }}
                  style={[estilos.segmento, vista === opcion && { backgroundColor: colores.tarjeta }]}
                >
                  <Text style={{ color: colores.texto, fontWeight: vista === opcion ? '700' : '500', fontSize: 15 }}>
                    {opcion === 'taller' ? 'Por taller' : 'Por fecha'}
                  </Text>
                </Pressable>
              ))}
            </View>
            {vista === 'taller' ? (
              <Chip
                texto="Talleres sin coches"
                activo={verVacios}
                onPress={() => {
                  setVerVacios(!verVacios);
                  guardarPreferencias(vista, !verVacios);
                }}
              />
            ) : null}
          </View>

          {/* Lista. */}
          {talleres.length === 0 ? (
            <Text style={[estilos.vacio, { color: colores.textoSecundario }]}>
              Todavía no hay talleres. Pulsa «+ Coche» para apuntar el primer coche (puedes crear el taller desde el propio formulario) o recupera una
              copia de seguridad desde «Datos».
            </Text>
          ) : vista === 'taller' ? (
            <VistaPorTaller
              {...propiedades}
              mostrarVacios={verVacios}
              onEditarTaller={(id) => {
                setIdTaller(id);
                setTallerAbierto(true);
              }}
              onNuevoCoche={(id) => nuevoCoche(id)}
            />
          ) : (
            <VistaPorFecha {...propiedades} />
          )}
        </View>
      </ScrollView>

      {/* Aviso con "Deshacer". */}
      {deshacer ? (
        <View style={[estilos.aviso, { bottom: ESPACIO.l + insets.bottom, backgroundColor: '#0F1B2D' }]} accessibilityLiveRegion="polite">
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
      <FormularioTaller visible={tallerAbierto} id={idTaller} onCerrar={() => setTallerAbierto(false)} onBorrado={alBorrarTaller} />
      <VentanaDatos
        visible={datosAbierto}
        onCerrar={() => setDatosAbierto(false)}
        onNuevoTaller={() => {
          setDatosAbierto(false);
          setIdTaller(null);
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
  contenido: { paddingHorizontal: ESPACIO.m, paddingTop: ESPACIO.m },
  columna: { width: '100%', maxWidth: 1240, alignSelf: 'center', gap: ESPACIO.m },
  barra: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: ESPACIO.s },
  titulo: { flexDirection: 'row', alignItems: 'center', gap: ESPACIO.s, flexGrow: 1, flexBasis: '100%', maxWidth: '100%' },
  textoTitulo: { fontSize: 24, fontWeight: '800' },
  total: { paddingHorizontal: ESPACIO.m, paddingVertical: ESPACIO.xs, borderRadius: 14 },
  textoTotal: { fontSize: 14, fontWeight: '700' },
  busqueda: { flexGrow: 1, flexBasis: 260, minHeight: 44, borderRadius: RADIO.s, paddingHorizontal: ESPACIO.m, fontSize: 16 },
  botones: { flexDirection: 'row', gap: ESPACIO.s },
  selector: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: ESPACIO.s },
  segmentos: { flexDirection: 'row', borderRadius: RADIO.s, padding: 3 },
  segmento: { minHeight: 36, paddingHorizontal: ESPACIO.l, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  vacio: { textAlign: 'center', padding: ESPACIO.xl, fontSize: 15, lineHeight: 22 },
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
