// =============================================================================
// LAS DOS VISTAS DE LOS COCHES ABIERTOS: «COCHES» (TABLA ORDENABLE) Y «POR TALLER»
// -----------------------------------------------------------------------------
// - VistaPorTaller: una banda por taller (A–Z) y debajo sus coches por fecha de
//   entrada. Orden fijo, sin controles de ordenación.
// - VistaCoches: ver abajo.
//
// VistaCoches: todos los coches abiertos en una única tabla. En pantallas anchas, la cabecera
// tiene un botón por columna: pulsarlo ordena por ella (de menor a mayor) y
// pulsarlo otra vez, al revés. En el móvil, una fila «Ordenar por» sobre las
// fichas hace lo mismo. Por defecto se ordena por taller A–Z, así que se ve
// agrupada por taller como la hoja. Los coches sin valor en la columna elegida
// van siempre al final.
// =============================================================================

// Componentes básicos.
import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

// Cálculos.
import { agruparPorTaller, cocheCoincide, ordenarCoches, type ColumnaOrden, type FiltroAviso, type Orden } from '@/datos/calculos';
// Tipos.
import type { Coche, Taller } from '@/datos/tipos';
// Componentes comunes y tema.
import { Boton, Chip } from '@/compartido/componentes';
import { ESPACIO, RADIO, useTema } from '@/compartido/tema';
// Fila de coche y cabecera de tabla.
import { CabeceraTabla, COLUMNAS, FilaCoche } from './FilaCoche';

// Llama a un teléfono (en el ordenador abre la app de llamadas que tenga configurada, si hay).
function llamar(telefono: string) {
  // Solo números y el "+".
  const numero = telefono.replace(/[^\d+]/g, '');
  // Abrimos el enlace "tel:" (si no se puede, no pasa nada: el número se ve escrito).
  Linking.openURL(`tel:${numero}`).catch(() => {});
}

// Mensaje cuando no hay nada que mostrar.
function Vacio({ busqueda, filtro }: { busqueda: string; filtro: FiltroAviso }) {
  // Colores.
  const { colores } = useTema();
  // Qué decir según el motivo.
  const texto = busqueda
    ? 'Nada coincide con la búsqueda.'
    : filtro
      ? filtro === 'taller'
        ? 'Ningún coche marcado como conf. cierre.'
        : `Ningún coche con aviso de ${filtro === 'semana' ? '1 semana' : filtro === 'quincena' ? '14 días' : '1 mes'}. ¡Todo al día!`
      : 'Aún no hay coches. Pulsa «+ Coche» para apuntar el primero.';
  // Dibujo.
  return (
    <View style={estilos.vacioCaja}>
      <Ionicons name={busqueda ? 'search-outline' : filtro ? 'checkmark-circle-outline' : 'car-outline'} size={40} color={colores.textoSecundario} />
      <Text style={[estilos.vacio, { color: colores.textoSecundario }]}>{texto}</Text>
    </View>
  );
}

// Fila «Ordenar por» del móvil: una pastilla con la columna elegida que despliega la lista de columnas y el sentido.
function SelectorOrden({ orden, onOrdenar, onSentido }: { orden: Orden; onOrdenar: (columna: ColumnaOrden) => void; onSentido: () => void }) {
  // Colores.
  const { colores } = useTema();
  // ¿Desplegado?
  const [abierto, setAbierto] = useState(false);
  // Nombre de la columna elegida.
  const nombre = [...COLUMNAS, { clave: 'marca', nombre: 'Marca' }].find((c) => c.clave === orden.columna)?.nombre ?? '';
  // Dibujo.
  return (
    <View style={[estilos.selectorOrden, { backgroundColor: colores.tarjeta }]}>
      <View style={estilos.filaOrden}>
        <Text style={[estilos.textoOrden, { color: colores.textoSecundario }]}>Ordenar por:</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Ordenar por ${nombre}. Cambiar columna`}
          accessibilityState={{ expanded: abierto }}
          onPress={() => setAbierto(!abierto)}
          style={[estilos.pastillaOrden, { backgroundColor: colores.relleno }]}
        >
          <Text style={[estilos.textoPastilla, { color: colores.texto }]}>{nombre}</Text>
          <Ionicons name={abierto ? 'chevron-up' : 'chevron-down'} size={16} color={colores.texto} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={orden.sentido === 'asc' ? 'De menor a mayor. Cambiar a mayor a menor' : 'De mayor a menor. Cambiar a menor a mayor'}
          onPress={onSentido}
          style={[estilos.pastillaOrden, { backgroundColor: colores.relleno }]}
        >
          <Text style={[estilos.textoPastilla, { color: colores.primario }]}>{orden.sentido === 'asc' ? '▲ A–Z' : '▼ Z–A'}</Text>
        </Pressable>
      </View>
      {abierto ? (
        <View style={estilos.menuOrden}>
          {[...COLUMNAS, { clave: 'marca' as const, nombre: 'Marca' }].map((c) => (
            <Chip
              key={c.clave}
              texto={c.nombre}
              activo={orden.columna === c.clave}
              onPress={() => {
                onOrdenar(c.clave);
                setAbierto(false);
              }}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

// Propiedades de la lista.
interface Props {
  talleres: Taller[]; // Todos los talleres.
  coches: Coche[]; // Coches (ya filtrados por aviso).
  busqueda: string; // Texto del buscador.
  tabla: boolean; // ¿Pantalla ancha?
  filtro: FiltroAviso; // Filtro por aviso activo (solo para el mensaje de lista vacía).
  orden: Orden; // Orden elegido.
  onOrden: (orden: Orden) => void; // Al cambiar el orden.
  onAbrirCoche: (id: string) => void; // Al tocar un coche.
  onAbrirTaller: (id: string) => void; // Al tocar el nombre de un taller.
  onAlternarMarca: (id: string) => void; // Al pulsar «Conf. cierre» en una fila.
  onAlternarFranquicia: (id: string) => void; // Al pulsar «FQ» en una fila.
  onGuardarObservaciones: (id: string, texto: string) => void; // Al guardar observaciones editadas en una fila.
  onAbrirDocumentos: (id: string) => void; // Al pulsar el clip de documentos de una fila.
}

// Vista «Por taller»: una banda por taller (A–Z) con su nombre, «Excedencia», nº de coches y teléfono, y debajo sus
// coches por fecha de entrada. El orden es fijo: aquí no se ordena por columnas (para eso está «Coches»).
export function VistaPorTaller({ talleres, coches, busqueda, tabla, filtro, mostrarVacios, onAbrirCoche, onAbrirTaller, onNuevoCoche, onAlternarMarca, onAlternarFranquicia, onGuardarObservaciones, onAbrirDocumentos }: Omit<Props, 'orden' | 'onOrden'> & {
  mostrarVacios: boolean; // ¿Se ven los talleres sin coches?
  onNuevoCoche: (tallerId: string) => void; // Al pulsar «+ Coche» en un taller.
}) {
  // Colores.
  const { colores } = useTema();
  // Grupos.
  const grupos = useMemo(() => agruparPorTaller(talleres, coches, busqueda, mostrarVacios), [talleres, coches, busqueda, mostrarVacios]);
  // Nada que mostrar.
  if (grupos.length === 0) return <Vacio busqueda={busqueda} filtro={filtro} />;
  // Dibujo.
  return (
    <View style={[estilos.lista, { backgroundColor: colores.tarjeta }]}>
      {tabla ? <CabeceraTabla sinTaller /> : null}
      {grupos.map(({ taller, coches: suyos }) => (
        <View key={taller.id || 'sin-taller'}>
          {/* Banda del taller: tocarla (nombre) abre su formulario. */}
          <View style={[estilos.banda, { backgroundColor: colores.banda, borderTopColor: colores.separador }]}>
            {taller.id ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Editar taller ${taller.nombre}`} onPress={() => onAbrirTaller(taller.id)} style={estilos.nombreBanda}>
                <Text style={[estilos.nombreTaller, { color: colores.texto }]} accessibilityRole="header">
                  {taller.nombre}
                </Text>
              </Pressable>
            ) : (
              <Text style={[estilos.nombreTaller, { color: colores.texto }]} accessibilityRole="header">
                {taller.nombre}
              </Text>
            )}
            {/* Taller en excedencia: no cuenta los días ni da avisos. */}
            {taller.excedencia ? (
              <View style={[estilos.etiquetaExcedencia, { backgroundColor: colores.relleno }]}>
                <Text style={[estilos.textoEtiquetaExcedencia, { color: colores.textoSecundario }]}>Excedencia</Text>
              </View>
            ) : null}
            {/* Número de coches, en una insignia pequeña. */}
            <View style={[estilos.insignia, { backgroundColor: colores.primario }]}>
              <Text style={[estilos.textoInsignia, { color: colores.sobrePrimario }]} accessibilityLabel={`${suyos.length} ${suyos.length === 1 ? 'coche' : 'coches'}`}>
                {suyos.length}
              </Text>
            </View>
            {taller.telefono ? (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={`Llamar a ${taller.nombre}, ${taller.telefono}`}
                onPress={() => llamar(taller.telefono)}
                style={estilos.llamar}
              >
                <Ionicons name="call-outline" size={16} color={colores.primario} />
                <Text style={[estilos.telefono, { color: colores.primario }]}>{taller.telefono}</Text>
              </Pressable>
            ) : null}
            {taller.id ? (
              <View style={estilos.accionesBanda}>
                <Boton pequeno texto="Editar" etiqueta={`Editar taller ${taller.nombre}`} onPress={() => onAbrirTaller(taller.id)} />
                <Boton pequeno texto="+ Coche" etiqueta={`Añadir coche a ${taller.nombre}`} onPress={() => onNuevoCoche(taller.id)} />
              </View>
            ) : null}
          </View>
          {/* Sus coches, por fecha de entrada. */}
          {suyos.map((coche) => (
            <FilaCoche
              key={coche.id}
              coche={coche}
              taller={taller}
              sinTaller
              excedencia={!!taller.excedencia}
              tabla={tabla}
              onPress={() => onAbrirCoche(coche.id)}
              onAlternarMarca={() => onAlternarMarca(coche.id)}
              onAlternarFranquicia={() => onAlternarFranquicia(coche.id)}
              onGuardarObservaciones={(texto) => onGuardarObservaciones(coche.id, texto)}
              onAbrirDocumentos={() => onAbrirDocumentos(coche.id)}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

// La tabla única de coches abiertos.
export function VistaCoches({ talleres, coches, busqueda, tabla, filtro, orden, onOrden, onAbrirCoche, onAbrirTaller, onAlternarMarca, onAlternarFranquicia, onGuardarObservaciones, onAbrirDocumentos }: Props) {
  // Colores.
  const { colores } = useTema();
  // Talleres por id.
  const porId = useMemo(() => new Map(talleres.map((t) => [t.id, t])), [talleres]);
  // Coches que coinciden con la búsqueda, ordenados.
  const lista = useMemo(
    () =>
      ordenarCoches(
        coches.filter((c) => cocheCoincide(c, porId.get(c.tallerId), busqueda)),
        talleres,
        orden.columna,
        orden.sentido,
      ),
    [coches, porId, talleres, busqueda, orden],
  );
  // Pulsar una columna: si ya estaba, cambia el sentido; si no, de menor a mayor.
  const ordenarPor = (columna: ColumnaOrden) => onOrden({ columna, sentido: orden.columna === columna && orden.sentido === 'asc' ? 'desc' : 'asc' });
  // Nada que mostrar.
  if (lista.length === 0) return <Vacio busqueda={busqueda} filtro={filtro} />;
  // Dibujo.
  return (
    <View style={estilos.contenedor}>
      {tabla ? null : <SelectorOrden orden={orden} onOrdenar={(columna) => onOrden({ columna, sentido: 'asc' })} onSentido={() => onOrden({ ...orden, sentido: orden.sentido === 'asc' ? 'desc' : 'asc' })} />}
      <View style={[estilos.lista, { backgroundColor: colores.tarjeta }]}>
        {tabla ? <CabeceraTabla orden={orden} onOrdenar={ordenarPor} /> : null}
        {lista.map((coche) => {
          const taller = porId.get(coche.tallerId);
          return (
            <FilaCoche
              key={coche.id}
              coche={coche}
              taller={taller ?? { id: '', nombre: coche.nombreTaller || '(SIN TALLER)', telefono: '' }}
              onAbrirTaller={taller ? () => onAbrirTaller(taller.id) : undefined}
              excedencia={!!taller?.excedencia}
              tabla={tabla}
              onPress={() => onAbrirCoche(coche.id)}
              onAlternarMarca={() => onAlternarMarca(coche.id)}
              onAlternarFranquicia={() => onAlternarFranquicia(coche.id)}
              onGuardarObservaciones={(texto) => onGuardarObservaciones(coche.id, texto)}
              onAbrirDocumentos={() => onAbrirDocumentos(coche.id)}
            />
          );
        })}
      </View>
    </View>
  );
}

// Estilos.
const estilos = StyleSheet.create({
  contenedor: { gap: ESPACIO.s },
  lista: { borderRadius: RADIO.m, overflow: 'hidden' },
  banda: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: ESPACIO.m, rowGap: ESPACIO.xs, paddingHorizontal: ESPACIO.m, paddingVertical: ESPACIO.s, borderTopWidth: StyleSheet.hairlineWidth },
  nombreBanda: { flexShrink: 1, minHeight: 32, justifyContent: 'center' },
  nombreTaller: { fontSize: 16, fontWeight: '800', flexShrink: 1 },
  insignia: { minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center' },
  etiquetaExcedencia: { borderRadius: RADIO.s, paddingHorizontal: 8, paddingVertical: 2 },
  textoEtiquetaExcedencia: { fontSize: 12, fontWeight: '700' },
  textoInsignia: { fontSize: 13, fontWeight: '700' },
  llamar: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingRight: ESPACIO.xs },
  telefono: { fontSize: 14, ...(Platform.OS === 'web' ? { whiteSpace: 'nowrap' } : null) } as object,
  accionesBanda: { flexDirection: 'row', gap: ESPACIO.xs, marginLeft: 'auto' },
  selectorOrden: { borderRadius: RADIO.m, padding: ESPACIO.s, gap: ESPACIO.s },
  filaOrden: { flexDirection: 'row', alignItems: 'center', gap: ESPACIO.s, flexWrap: 'wrap' },
  textoOrden: { fontSize: 14 },
  pastillaOrden: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: ESPACIO.m, borderRadius: 22 },
  textoPastilla: { fontSize: 15, fontWeight: '600' },
  menuOrden: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACIO.s },
  vacioCaja: { alignItems: 'center', gap: ESPACIO.s, paddingVertical: ESPACIO.xl * 2, paddingHorizontal: ESPACIO.l },
  vacio: { textAlign: 'center', fontSize: 16, lineHeight: 22 },
});
