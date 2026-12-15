// =============================================================================
// LAS DOS VISTAS DE LA LISTA (LAS DOS HOJAS DEL EXCEL)
// -----------------------------------------------------------------------------
// - VistaPorTaller (hoja "POR TALLER"): una banda por taller con su nombre,
//   cuántos coches tiene y su teléfono (se puede pulsar para llamar), y debajo
//   sus coches ordenados por fecha de entrada.
// - VistaPorFecha (hoja "POR FECHA"): todos los coches ordenados por fecha de
//   entrada, los más antiguos arriba y los que no tienen fecha al final, con su
//   taller, su teléfono y los avisos de 1 semana y 1 mes.
// =============================================================================

// Componentes básicos.
import { Ionicons } from '@expo/vector-icons';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

// Cálculos.
import { agruparPorTaller, ordenarPorFecha, type FiltroAviso } from '@/datos/calculos';
// Tipos.
import type { Coche, Taller } from '@/datos/tipos';
// Componentes comunes y tema.
import { Boton } from '@/compartido/componentes';
import { ESPACIO, RADIO, useTema } from '@/compartido/tema';
// Fila de coche y cabecera de tabla.
import { CabeceraTabla, COLUMNAS_FECHA, COLUMNAS_TALLER, FilaCoche } from './FilaCoche';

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
        : `Ningún coche con aviso de ${filtro === 'semana' ? '1 semana' : '1 mes'}. ¡Todo al día!`
      : 'Aún no hay coches. Pulsa «+ Coche» para apuntar el primero.';
  // Dibujo.
  return (
    <View style={estilos.vacioCaja}>
      <Ionicons name={busqueda ? 'search-outline' : filtro ? 'checkmark-circle-outline' : 'car-outline'} size={40} color={colores.textoSecundario} />
      <Text style={[estilos.vacio, { color: colores.textoSecundario }]}>{texto}</Text>
    </View>
  );
}

// Propiedades comunes de las dos vistas.
interface Props {
  talleres: Taller[]; // Todos los talleres.
  coches: Coche[]; // Todos los coches.
  busqueda: string; // Texto del buscador.
  tabla: boolean; // ¿Pantalla ancha?
  filtro: FiltroAviso; // Filtro por aviso activo (solo para el mensaje de lista vacía).
  onAbrirCoche: (id: string) => void; // Al tocar un coche.
  onAlternarMarca: (id: string) => void; // Al pulsar «Conf. cierre» en una fila.
  onGuardarObservaciones: (id: string, texto: string) => void; // Al guardar observaciones editadas en una fila.
  onAbrirDocumentos: (id: string) => void; // Al pulsar el clip de documentos de una fila.
}

// Vista "Por taller".
export function VistaPorTaller({ talleres, coches, busqueda, tabla, filtro, onAbrirCoche, onAlternarMarca, onGuardarObservaciones, onAbrirDocumentos, mostrarVacios, onEditarTaller, onNuevoCoche }: Props & {
  mostrarVacios: boolean; // ¿Se ven los talleres sin coches?
  onEditarTaller: (id: string) => void; // Al pulsar "Editar" en un taller.
  onNuevoCoche: (tallerId: string) => void; // Al pulsar "+ Coche" en un taller.
}) {
  // Colores.
  const { colores } = useTema();
  // Grupos.
  const grupos = agruparPorTaller(talleres, coches, busqueda, mostrarVacios);
  // Nada que mostrar.
  if (grupos.length === 0) return <Vacio busqueda={busqueda} filtro={filtro} />;
  // Dibujo.
  return (
    <View style={[estilos.lista, { backgroundColor: colores.tarjeta }]}>
      {tabla ? <CabeceraTabla columnas={COLUMNAS_TALLER} /> : null}
      {grupos.map(({ taller, coches: suyos }) => (
        <View key={taller.id || 'sin-taller'}>
          {/* Banda del taller. */}
          <View style={[estilos.banda, { backgroundColor: colores.banda, borderTopColor: colores.separador }]}>
            <Text style={[estilos.nombreTaller, { color: colores.texto }]} accessibilityRole="header">
              {taller.nombre}
            </Text>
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
                <Boton pequeno texto="Editar" etiqueta={`Editar taller ${taller.nombre}`} onPress={() => onEditarTaller(taller.id)} />
                <Boton pequeno texto="+ Coche" etiqueta={`Añadir coche a ${taller.nombre}`} onPress={() => onNuevoCoche(taller.id)} />
              </View>
            ) : null}
          </View>
          {/* Sus coches. */}
          {suyos.map((coche) => (
            <FilaCoche
              key={coche.id}
              coche={coche}
              excedencia={!!taller.excedencia}
              tabla={tabla}
              onPress={() => onAbrirCoche(coche.id)}
              onAlternarMarca={() => onAlternarMarca(coche.id)}
              onGuardarObservaciones={(texto) => onGuardarObservaciones(coche.id, texto)}
              onAbrirDocumentos={() => onAbrirDocumentos(coche.id)}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

// Vista "Por fecha".
export function VistaPorFecha({ talleres, coches, busqueda, tabla, filtro, onAbrirCoche, onAlternarMarca, onGuardarObservaciones, onAbrirDocumentos }: Props) {
  // Colores.
  const { colores } = useTema();
  // Talleres por id.
  const porId = new Map(talleres.map((t) => [t.id, t]));
  // Coches ordenados.
  const lista = ordenarPorFecha(coches, talleres, busqueda);
  // Nada que mostrar.
  if (lista.length === 0) return <Vacio busqueda={busqueda} filtro={filtro} />;
  // Dibujo.
  return (
    <View style={[estilos.lista, { backgroundColor: colores.tarjeta }]}>
      {tabla ? <CabeceraTabla columnas={COLUMNAS_FECHA} /> : null}
      {lista.map((coche) => (
        <FilaCoche
          key={coche.id}
          coche={coche}
          taller={porId.get(coche.tallerId) ?? { id: '', nombre: '(SIN TALLER)', telefono: '' }}
          excedencia={!!porId.get(coche.tallerId)?.excedencia}
          tabla={tabla}
          onPress={() => onAbrirCoche(coche.id)}
          onAlternarMarca={() => onAlternarMarca(coche.id)}
          onGuardarObservaciones={(texto) => onGuardarObservaciones(coche.id, texto)}
              onAbrirDocumentos={() => onAbrirDocumentos(coche.id)}
        />
      ))}
    </View>
  );
}

// Estilos.
const estilos = StyleSheet.create({
  lista: { borderRadius: RADIO.m, overflow: 'hidden' },
  banda: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: ESPACIO.m,
    rowGap: ESPACIO.xs,
    paddingHorizontal: ESPACIO.m,
    paddingVertical: ESPACIO.s,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  nombreTaller: { fontSize: 16, fontWeight: '800', flexShrink: 1 },
  insignia: { minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center' },
  etiquetaExcedencia: { borderRadius: RADIO.s, paddingHorizontal: 8, paddingVertical: 2 },
  textoEtiquetaExcedencia: { fontSize: 12, fontWeight: '700' },
  textoInsignia: { fontSize: 13, fontWeight: '700' },
  llamar: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingRight: ESPACIO.xs },
  telefono: { fontSize: 14, ...(Platform.OS === 'web' ? { whiteSpace: 'nowrap' } : null) } as object,
  accionesBanda: { flexDirection: 'row', gap: ESPACIO.xs, marginLeft: 'auto' },
  vacioCaja: { alignItems: 'center', gap: ESPACIO.s, paddingVertical: ESPACIO.xl * 2, paddingHorizontal: ESPACIO.l },
  vacio: { textAlign: 'center', fontSize: 16, lineHeight: 22 },
});
