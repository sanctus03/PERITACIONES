// =============================================================================
// COMPONENTES COMUNES
// -----------------------------------------------------------------------------
// Piezas pequeñas que usan todas las pantallas, para que todo se vea igual:
//   - Boton: botón principal, secundario o de peligro.
//   - Campo: caja de texto con su etiqueta encima.
//   - Chip: opción pequeña que se marca y desmarca (días del taxi, "Hoy"...).
//   - Ventana: ventana que se abre encima de la lista (formularios).
// =============================================================================

import { Ionicons } from '@expo/vector-icons';
import { forwardRef, type ComponentProps, type ComponentRef, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';

// Tema.
import { ESPACIO, RADIO, useTema } from './tema';

// -----------------------------------------------------------------------------
// Botón
// -----------------------------------------------------------------------------
interface PropsBoton {
  texto: string; // Texto del botón.
  onPress: () => void; // Qué hace al pulsarlo.
  tipo?: 'primario' | 'secundario' | 'peligro'; // Aspecto.
  pequeno?: boolean; // Versión compacta (para las bandas de taller).
  etiqueta?: string; // Texto para lectores de pantalla (si el visible no basta).
  icono?: ComponentProps<typeof Ionicons>['name']; // Icono a la izquierda del texto (opcional).
  soloIcono?: boolean; // Solo el icono, sin texto visible (el texto sigue sirviendo para lectores de pantalla).
  estilo?: ViewStyle; // Estilo extra.
}

// Botón con tres aspectos.
export function Boton({ texto, onPress, tipo = 'secundario', pequeno, etiqueta, icono, soloIcono, estilo }: PropsBoton) {
  // Colores.
  const { colores } = useTema();
  // Fondo y texto según el tipo.
  const fondo = tipo === 'primario' ? colores.primario : tipo === 'peligro' ? colores.graveSuave : colores.relleno;
  const color = tipo === 'primario' ? colores.sobrePrimario : tipo === 'peligro' ? colores.grave : colores.texto;
  // Dibujo.
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta ?? texto}
      onPress={onPress}
      hitSlop={pequeno ? 4 : 0}
      style={({ pressed }) => [
        estilos.boton,
        pequeno && estilos.botonPequeno,
        soloIcono && estilos.botonIcono,
        { backgroundColor: fondo, opacity: pressed ? 0.7 : 1 },
        estilo,
      ]}
    >
      {icono ? <Ionicons name={icono} size={pequeno ? 16 : 20} color={color} /> : null}
      {soloIcono ? null : <Text style={[estilos.textoBoton, pequeno && estilos.textoBotonPequeno, { color }]}>{texto}</Text>}
    </Pressable>
  );
}

// -----------------------------------------------------------------------------
// Campo de texto
// -----------------------------------------------------------------------------
interface PropsCampo extends TextInputProps {
  etiqueta: string; // Texto encima del campo.
  ayuda?: string; // Texto pequeño debajo (por ejemplo, la fecha entendida).
  colorAyuda?: string; // Color de la ayuda (naranja si es un aviso).
  compacto?: boolean; // Más bajo y sin estirarse (para formularios densos; el ancho lo pone quien lo contiene).
}

// Caja de texto con etiqueta. forwardRef permite poner el foco desde fuera.
export const Campo = forwardRef<ComponentRef<typeof TextInput>, PropsCampo>(function Campo({ etiqueta, ayuda, colorAyuda, compacto, style, multiline, ...resto }, ref) {
  // Colores.
  const { colores } = useTema();
  // Dibujo.
  return (
    <View style={[estilos.campo, compacto && estilos.campoCompacto]}>
      <Text style={[estilos.etiqueta, { color: colores.textoSecundario }]}>{etiqueta}</Text>
      <TextInput
        ref={ref}
        accessibilityLabel={etiqueta}
        placeholderTextColor={colores.textoSecundario}
        multiline={multiline}
        style={[estilos.entrada, compacto && estilos.entradaCompacta, multiline && (compacto ? estilos.entradaLargaCompacta : estilos.entradaLarga), { backgroundColor: colores.relleno, color: colores.texto }, style]}
        {...resto}
      />
      {ayuda ? <Text style={[estilos.ayuda, { color: colorAyuda ?? colores.textoSecundario }]}>{ayuda}</Text> : null}
    </View>
  );
});

// -----------------------------------------------------------------------------
// Chip
// -----------------------------------------------------------------------------
interface PropsChip {
  texto: string; // Texto.
  activo?: boolean; // ¿Está marcado?
  onPress: () => void; // Qué hace al pulsarlo.
  etiqueta?: string; // Texto para lectores de pantalla (si el visible no basta).
  compacto?: boolean; // Más estrecho (letras sueltas, filas densas).
}

// Opción pequeña marcable.
export function Chip({ texto, activo, onPress, etiqueta, compacto }: PropsChip) {
  // Colores.
  const { colores } = useTema();
  // Dibujo.
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ selected: !!activo }}
      onPress={onPress}
      hitSlop={compacto ? 4 : 0}
      style={[estilos.chip, compacto && estilos.chipCompacto, { backgroundColor: activo ? colores.primario : colores.relleno }]}
    >
      <Text style={[estilos.textoChip, { color: activo ? colores.sobrePrimario : colores.texto }]}>{texto}</Text>
    </Pressable>
  );
}

// -----------------------------------------------------------------------------
// Ventana (formularios)
// -----------------------------------------------------------------------------
interface PropsVentana {
  visible: boolean; // ¿Se ve?
  titulo: string; // Título arriba.
  onCerrar: () => void; // Al cerrarla (botón atrás, Esc o tocar fuera).
  children: ReactNode; // Contenido.
  pie?: ReactNode; // Botones de abajo (siempre visibles).
}

// Ventana centrada sobre un velo oscuro.
export function Ventana({ visible, titulo, onCerrar, children, pie }: PropsVentana) {
  // Colores.
  const { colores } = useTema();
  // Dibujo.
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCerrar}>
      <View style={[estilos.velo, { backgroundColor: colores.velo }]}>
        {/* Tocar fuera de la ventana la cierra. */}
        <Pressable style={StyleSheet.absoluteFill} onPress={onCerrar} accessibilityLabel="Cerrar ventana" />
        <View style={[estilos.ventana, { backgroundColor: colores.tarjeta }]}>
          <Text style={[estilos.tituloVentana, { color: colores.texto }]} accessibilityRole="header">
            {titulo}
          </Text>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={estilos.contenidoVentana}>
            {children}
          </ScrollView>
          {pie ? <View style={[estilos.pie, { borderTopColor: colores.separador }]}>{pie}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

// Estilos.
const estilos = StyleSheet.create({
  boton: { minHeight: 44, paddingHorizontal: ESPACIO.l, borderRadius: RADIO.s, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  botonIcono: { width: 44, paddingHorizontal: 0 },
  botonPequeno: { minHeight: 36, paddingHorizontal: ESPACIO.m },
  textoBoton: { fontSize: 16, fontWeight: '600' },
  textoBotonPequeno: { fontSize: 14 },
  campo: { gap: ESPACIO.xs, flexGrow: 1, flexBasis: 200 },
  // Compacto: en una columna, flexBasis 200 sería 200 px de ALTO.
  campoCompacto: { flexGrow: 0, flexBasis: 'auto' },
  etiqueta: { fontSize: 13, fontWeight: '500' },
  entrada: { minHeight: 44, borderRadius: RADIO.s, paddingHorizontal: ESPACIO.m, fontSize: 16 },
  entradaLarga: { minHeight: 80, paddingVertical: ESPACIO.s, textAlignVertical: 'top' },
  entradaCompacta: { minHeight: 38 },
  entradaLargaCompacta: { minHeight: 56, paddingVertical: ESPACIO.s, textAlignVertical: 'top' },
  ayuda: { fontSize: 13 },
  chip: { minHeight: 36, paddingHorizontal: ESPACIO.m, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  chipCompacto: { minHeight: 32, minWidth: 30, paddingHorizontal: ESPACIO.s },
  textoChip: { fontSize: 14, fontWeight: '500' },
  velo: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: ESPACIO.m },
  ventana: { width: '100%', maxWidth: 560, maxHeight: '94%', borderRadius: RADIO.l, overflow: 'hidden' },
  tituloVentana: { fontSize: 20, fontWeight: '700', paddingHorizontal: ESPACIO.l, paddingTop: ESPACIO.l, paddingBottom: ESPACIO.s },
  contenidoVentana: { paddingHorizontal: ESPACIO.l, paddingBottom: ESPACIO.l, gap: ESPACIO.m },
  pie: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACIO.s, padding: ESPACIO.m, borderTopWidth: StyleSheet.hairlineWidth, justifyContent: 'flex-end' },
});
