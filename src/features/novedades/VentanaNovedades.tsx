// =============================================================================
// VENTANA «NOVEDADES»
// -----------------------------------------------------------------------------
// Cuenta lo nuevo de todas las versiones desde la última vez que se cerró (ver
// notas.ts) y ofrece el programa de Windows. En la web y en el programa se abre
// sola si hay algo pendiente (ver aviso.ts) y siempre se puede volver a abrir
// con el botón «Novedades» de la cabecera.
// =============================================================================

import { useState } from 'react';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';

// Componentes y tema.
import { Boton, Ventana } from '@/compartido/componentes';
import { ESPACIO, RADIO, useTema } from '@/compartido/tema';
// Lógica del aviso y notas de cada versión.
import { esProgramaWindows, novedadesPendientes, URL_DESCARGA } from './aviso';
import { NOTAS } from './notas';

// Cuántas versiones se enseñan cuando no hay ninguna pendiente.
const RECIENTES = 3;

// Propiedades.
interface Props {
  visible: boolean; // ¿Se ve?
  vista: string | null; // Última versión cuyo aviso se cerró (null si nunca).
  onCerrar: () => void; // Al cerrarla.
  onAbrirInternet: () => void; // Ir a Datos › Internet.
}

export function VentanaNovedades({ visible, vista, onCerrar, onAbrirInternet }: Props) {
  const { colores } = useTema();
  // La versión vista solo se refresca con la ventana abierta: así su contenido no
  // cambia mientras se desvanece al cerrarla (que es cuando se apunta la nueva).
  const [vistaMostrada, setVistaMostrada] = useState(vista);
  if (visible && vistaMostrada !== vista) setVistaMostrada(vista);
  // Lo pendiente; si no hay nada (abierta con el botón), las últimas versiones.
  const pendientes = novedadesPendientes(vistaMostrada);
  const notas = pendientes.length ? pendientes : NOTAS.slice(0, RECIENTES);
  const cuenta = pendientes.length === 1 ? '1 versión nueva' : `${pendientes.length} versiones nuevas`;
  // Dentro del programa de Windows no tiene sentido ofrecer su descarga.
  const enPrograma = Platform.OS === 'web' && esProgramaWindows(window.location.protocol);
  const texto = [estilos.texto, { color: colores.texto }];
  const secundario = [estilos.texto, { color: colores.textoSecundario }];
  return (
    <Ventana
      visible={visible}
      titulo={pendientes.length ? `Novedades · ${cuenta} desde la última vez` : 'Novedades'}
      onCerrar={onCerrar}
      pie={
        <>
          <Boton icono="cloud-outline" texto="Abrir Datos › Internet" onPress={onAbrirInternet} />
          <Boton tipo="primario" texto="Entendido" onPress={onCerrar} />
        </>
      }
    >
      {pendientes.length === 0 && <Text style={secundario}>No hay novedades desde la última vez. Estas son las últimas versiones:</Text>}

      {/* Cada versión con su encabezado, su fecha y sus puntos (si son muchas, la ventana se desplaza). */}
      {notas.map((nota) => (
        <View key={nota.version} style={estilos.version}>
          <View>
            <Text style={[estilos.titulo, { color: colores.texto }]} accessibilityRole="header">
              Versión {nota.version} · {nota.titulo}
            </Text>
            <Text style={[estilos.fecha, { color: colores.textoSecundario }]}>{nota.fecha}</Text>
          </View>
          {nota.puntos.map((punto) => (
            <View key={punto} style={estilos.punto}>
              <Text style={secundario}>•</Text>
              <Text style={[texto, estilos.textoPunto]}>{punto}</Text>
            </View>
          ))}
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
  version: { gap: ESPACIO.xs },
  fecha: { fontSize: 13 },
  punto: { flexDirection: 'row', gap: ESPACIO.s },
  texto: { fontSize: 15, lineHeight: 21 },
  textoPunto: { flex: 1 },
  bloque: { gap: ESPACIO.s, padding: ESPACIO.m, borderRadius: RADIO.m },
  titulo: { fontSize: 16, fontWeight: '700' },
});
