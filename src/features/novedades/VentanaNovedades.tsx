// =============================================================================
// VENTANA «NOVEDADES»
// -----------------------------------------------------------------------------
// Cuenta en pocas líneas la sincronización por internet y ofrece el programa de
// Windows. En la web se abre sola la primera vez (ver aviso.ts) y siempre se
// puede volver a abrir con el botón «Novedades» de la cabecera.
// =============================================================================

import { Linking, Platform, StyleSheet, Text, View } from 'react-native';

// Componentes y tema.
import { Boton, Ventana } from '@/compartido/componentes';
import { ESPACIO, RADIO, useTema } from '@/compartido/tema';
// Lógica del aviso.
import { esProgramaWindows, URL_DESCARGA } from './aviso';

// Lo que conviene saber de la sincronización, una idea por línea.
const PUNTOS = [
  'En Datos › Internet crea una cuenta con tu correo y una contraseña.',
  'Entra con esa misma cuenta en todos tus equipos y verás los mismos datos.',
  'Todo se guarda primero en el equipo: sigue funcionando sin conexión.',
  'Antes de la primera subida se hace una copia de seguridad automática.',
  'Los archivos adjuntos no se suben: cada uno se queda en su equipo.',
];

// Propiedades.
interface Props {
  visible: boolean; // ¿Se ve?
  onCerrar: () => void; // Al cerrarla.
  onAbrirInternet: () => void; // Ir a Datos › Internet.
}

export function VentanaNovedades({ visible, onCerrar, onAbrirInternet }: Props) {
  const { colores } = useTema();
  // Dentro del programa de Windows no tiene sentido ofrecer su descarga.
  const enPrograma = Platform.OS === 'web' && esProgramaWindows(window.location.protocol);
  const texto = [estilos.texto, { color: colores.texto }];
  const secundario = [estilos.texto, { color: colores.textoSecundario }];
  return (
    <Ventana
      visible={visible}
      titulo="Novedades: tus datos en todos tus equipos"
      onCerrar={onCerrar}
      pie={
        <>
          <Boton icono="cloud-outline" texto="Abrir Datos › Internet" onPress={onAbrirInternet} />
          <Boton tipo="primario" texto="Entendido" onPress={onCerrar} />
        </>
      }
    >
      {/* Sincronización. */}
      {PUNTOS.map((punto) => (
        <View key={punto} style={estilos.punto}>
          <Text style={secundario}>•</Text>
          <Text style={[texto, estilos.textoPunto]}>{punto}</Text>
        </View>
      ))}

      {/* Programa de Windows. */}
      <View style={[estilos.bloque, { backgroundColor: colores.relleno }]}>
        <Text style={[estilos.titulo, { color: colores.texto }]} accessibilityRole="header">
          Programa de Windows
        </Text>
        {enPrograma ? (
          <Text style={texto}>Ya estás usando el programa de Windows; se actualiza solo.</Text>
        ) : (
          <>
            <Text style={secundario}>En la página de descarga, elige PERITAR-Setup-….exe (instalador) o el portable (sin instalar).</Text>
            {/* En la web se abre en una pestaña nueva. */}
            <Boton tipo="primario" icono="download-outline" texto="Descargar para Windows" onPress={() => void Linking.openURL(URL_DESCARGA).catch(() => {})} />
          </>
        )}
      </View>
    </Ventana>
  );
}

const estilos = StyleSheet.create({
  punto: { flexDirection: 'row', gap: ESPACIO.s },
  texto: { fontSize: 15, lineHeight: 21 },
  textoPunto: { flex: 1 },
  bloque: { gap: ESPACIO.s, padding: ESPACIO.m, borderRadius: RADIO.m },
  titulo: { fontSize: 16, fontWeight: '700' },
});
