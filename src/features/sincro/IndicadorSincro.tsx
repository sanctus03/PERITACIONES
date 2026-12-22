// =============================================================================
// INDICADOR DE SINCRONIZACIÓN (CABECERA)
// -----------------------------------------------------------------------------
// Un punto de color y una o dos palabras bajo el título. Solo se ve si hay una
// cuenta abierta (o se acaba de cerrar sola): sin cuenta, la app se ve igual que
// siempre. Al tocarlo se abre Datos → Internet.
// =============================================================================

import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTema } from '@/compartido/tema';
import { textoEstado, useEstadoSincro, type Fase } from '@/sincro/control';

// Verde de «todo al día» (se lee bien en claro y en oscuro).
const VERDE = '#2E9E5B';
// Palabras cortas para cada situación.
const CORTOS: Record<Fase, string> = {
  fuera: 'solo este equipo',
  sincronizando: 'sincronizando',
  sincronizado: 'sincronizado',
  pendiente: 'pendiente',
  preguntar: 'elige qué datos',
  error: 'sin sincronizar',
};

export function IndicadorSincro({ onPress }: { onPress: () => void }) {
  const { colores } = useTema();
  const estado = useEstadoSincro();
  if (!estado.correo && estado.fase !== 'error') return null;
  const punto =
    estado.fase === 'sincronizado' ? VERDE : estado.fase === 'error' ? colores.grave : estado.fase === 'pendiente' || estado.fase === 'preguntar' ? colores.aviso : colores.textoSecundario;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Internet: ${textoEstado(estado)}`} onPress={onPress} hitSlop={8} style={estilos.fila}>
      <View style={[estilos.punto, { backgroundColor: punto }]} />
      <Text numberOfLines={1} style={[estilos.texto, { color: colores.textoSecundario }]}>
        {CORTOS[estado.fase]}
      </Text>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  punto: { width: 8, height: 8, borderRadius: 4 },
  texto: { fontSize: 11, lineHeight: 14 },
});
