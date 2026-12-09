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
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

// Cálculos.
import { agruparPorTaller, ordenarPorFecha } from '@/datos/calculos';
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
function Vacio({ busqueda }: { busqueda: string }) {
  // Colores.
  const { colores } = useTema();
  // Dibujo.
  return (
    <Text style={[estilos.vacio, { color: colores.textoSecundario }]}>
      {busqueda ? 'Nada coincide con la búsqueda.' : 'No hay coches. Pulsa «+ Coche» para apuntar el primero.'}
    </Text>
  );
}

// Propiedades comunes de las dos vistas.
interface Props {
  talleres: Taller[]; // Todos los talleres.
  coches: Coche[]; // Todos los coches.
  busqueda: string; // Texto del buscador.
  tabla: boolean; // ¿Pantalla ancha?
  onAbrirCoche: (id: string) => void; // Al tocar un coche.
}

// Vista "Por taller".
export function VistaPorTaller({ talleres, coches, busqueda, tabla, onAbrirCoche, mostrarVacios, onEditarTaller, onNuevoCoche }: Props & {
  mostrarVacios: boolean; // ¿Se ven los talleres sin coches?
  onEditarTaller: (id: string) => void; // Al pulsar "Editar" en un taller.
  onNuevoCoche: (tallerId: string) => void; // Al pulsar "+ Coche" en un taller.
}) {
  // Colores.
  const { colores } = useTema();
  // Grupos.
  const grupos = agruparPorTaller(talleres, coches, busqueda, mostrarVacios);
  // Nada que mostrar.
  if (grupos.length === 0) return <Vacio busqueda={busqueda} />;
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
            <Text style={[estilos.cuenta, { color: colores.textoSecundario }]}>
              {suyos.length} {suyos.length === 1 ? 'coche' : 'coches'}
            </Text>
            {taller.telefono ? (
              <Pressable accessibilityRole="link" accessibilityLabel={`Llamar a ${taller.nombre}, ${taller.telefono}`} onPress={() => llamar(taller.telefono)}>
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
            <FilaCoche key={coche.id} coche={coche} tabla={tabla} onPress={() => onAbrirCoche(coche.id)} />
          ))}
        </View>
      ))}
    </View>
  );
}

// Vista "Por fecha".
export function VistaPorFecha({ talleres, coches, busqueda, tabla, onAbrirCoche }: Props) {
  // Colores.
  const { colores } = useTema();
  // Talleres por id.
  const porId = new Map(talleres.map((t) => [t.id, t]));
  // Coches ordenados.
  const lista = ordenarPorFecha(coches, talleres, busqueda);
  // Nada que mostrar.
  if (lista.length === 0) return <Vacio busqueda={busqueda} />;
  // Dibujo.
  return (
    <View style={[estilos.lista, { backgroundColor: colores.tarjeta }]}>
      {tabla ? <CabeceraTabla columnas={COLUMNAS_FECHA} /> : null}
      {lista.map((coche) => (
        <FilaCoche
          key={coche.id}
          coche={coche}
          taller={porId.get(coche.tallerId) ?? { id: '', nombre: '(SIN TALLER)', telefono: '' }}
          tabla={tabla}
          onPress={() => onAbrirCoche(coche.id)}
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
  nombreTaller: { fontSize: 15, fontWeight: '700' },
  cuenta: { fontSize: 13 },
  telefono: { fontSize: 14, ...(Platform.OS === 'web' ? { whiteSpace: 'nowrap' } : null) } as object,
  accionesBanda: { flexDirection: 'row', gap: ESPACIO.xs, marginLeft: 'auto' },
  vacio: { textAlign: 'center', padding: ESPACIO.xl, fontSize: 15 },
});
