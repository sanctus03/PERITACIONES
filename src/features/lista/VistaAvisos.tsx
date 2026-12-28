// =============================================================================
// VISTA «AVISOS» (LOS COCHES QUE HAN LLEGADO A 1 SEMANA)
// -----------------------------------------------------------------------------
// Tres apartados: «+1 mes» (rojo), «+14 días» (naranja rojizo) y «+1 semana»
// (naranja); cada coche sale solo en el más alto que le toca. Cada apartado
// dice su rango de días y su número de coches, y dentro los coches van
// separados por número exacto de días («23 días · 2 coches»), de más a menos.
// Los días se cuentan desde la cita (si se entiende) o desde la entrada. Las
// filas son las mismas que en «Coches» (se abren, se marcan «Conf. cierre»,
// documentos y observaciones). No tiene ordenación ni le afectan las fichas de
// totales.
// =============================================================================

import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { agruparPorDias, cocheCoincide, cochesConAviso, idsExcedencia } from '@/datos/calculos';
import type { Coche, Taller } from '@/datos/tipos';
import { ESPACIO, RADIO, useTema } from '@/compartido/tema';
import { CabeceraTabla, FilaCoche } from './FilaCoche';

// Propiedades.
interface Props {
  talleres: Taller[]; // Todos los talleres.
  coches: Coche[]; // Todos los coches abiertos (sin el filtro de las fichas).
  busqueda: string; // Texto del buscador.
  tabla: boolean; // ¿Pantalla ancha?
  onAbrirCoche: (id: string) => void; // Al tocar un coche.
  onAbrirTaller: (id: string) => void; // Al tocar el nombre de un taller.
  onAlternarMarca: (id: string) => void; // Al pulsar «Conf. cierre» en una fila.
  onAlternarFranquicia: (id: string) => void; // Al pulsar «FQ» en una fila.
  onGuardarObservaciones: (id: string, texto: string) => void; // Al guardar observaciones editadas en una fila.
  onAbrirDocumentos: (id: string) => void; // Al pulsar el clip de documentos de una fila.
}

// Vista «Avisos».
export function VistaAvisos({ talleres, coches, busqueda, tabla, onAbrirCoche, onAbrirTaller, onAlternarMarca, onAlternarFranquicia, onGuardarObservaciones, onAbrirDocumentos }: Props) {
  const { colores } = useTema();
  const porId = new Map(talleres.map((t) => [t.id, t]));
  const enExcedencia = idsExcedencia(talleres);
  // Primero el buscador y luego se reparten en los tres apartados.
  const { mes, quincena, semana } = cochesConAviso(
    coches.filter((c) => cocheCoincide(c, porId.get(c.tallerId), busqueda)),
    talleres,
  );

  // Nada que mostrar.
  if (mes.length === 0 && quincena.length === 0 && semana.length === 0) {
    return (
      <View style={estilos.vacioCaja}>
        <Ionicons name={busqueda ? 'search-outline' : 'checkmark-circle-outline'} size={40} color={colores.textoSecundario} />
        <Text style={[estilos.vacio, { color: colores.textoSecundario }]}>{busqueda ? 'Nada coincide con la búsqueda.' : 'Ningún coche con avisos.'}</Text>
      </View>
    );
  }

  // Los apartados, del más grave al menos (los vacíos no salen).
  const apartados = [
    { titulo: '+1 mes', rango: '1 mes o más', lista: mes, color: colores.grave, suave: colores.graveSuave },
    { titulo: '+14 días', rango: '14 días – 1 mes', lista: quincena, color: colores.quincena, suave: colores.quincenaSuave },
    { titulo: '+1 semana', rango: '7 – 13 días', lista: semana, color: colores.aviso, suave: colores.avisoSuave },
  ].filter((a) => a.lista.length > 0);

  return (
    <View style={estilos.contenedor}>
      {apartados.map(({ titulo, rango, lista, color, suave }) => (
        <View key={titulo} style={[estilos.lista, { backgroundColor: colores.tarjeta }]}>
          <View style={[estilos.banda, { backgroundColor: suave }]}>
            <Ionicons name="alert-circle" size={18} color={color} />
            <Text style={[estilos.titulo, { color }]} accessibilityRole="header">
              {titulo}
            </Text>
            <Text style={[estilos.titulo, { color }]} accessibilityLabel={`${lista.length} ${lista.length === 1 ? 'coche' : 'coches'}`}>
              ({lista.length})
            </Text>
            <Text style={[estilos.rango, { color: colores.textoSecundario }]}>{rango}</Text>
          </View>
          {tabla ? <CabeceraTabla /> : null}
          {/* Dentro del apartado, una separación por cada número de días. */}
          {agruparPorDias(lista, undefined, enExcedencia).map(({ dias, coches: delDia }) => (
            <View key={dias}>
              <View style={[estilos.separadorDias, { backgroundColor: colores.relleno, borderLeftColor: color }]}>
                <Text style={[estilos.textoDias, { color: colores.texto }]} accessibilityRole="header">
                  {dias === 1 ? '1 día' : `${dias} días`} · {delDia.length === 1 ? '1 coche' : `${delDia.length} coches`}
                </Text>
              </View>
              {delDia.map((coche) => {
                const taller = porId.get(coche.tallerId);
                return (
                  <FilaCoche
                    key={coche.id}
                    coche={coche}
                    taller={taller ?? { id: '', nombre: coche.nombreTaller || '(SIN TALLER)', telefono: '' }}
                    onAbrirTaller={taller ? () => onAbrirTaller(taller.id) : undefined}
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
          ))}
        </View>
      ))}
    </View>
  );
}

// Estilos.
const estilos = StyleSheet.create({
  contenedor: { gap: ESPACIO.m },
  lista: { borderRadius: RADIO.m, overflow: 'hidden' },
  banda: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: ESPACIO.s, paddingHorizontal: ESPACIO.m, paddingVertical: ESPACIO.s },
  titulo: { fontSize: 16, fontWeight: '800' },
  rango: { fontSize: 13 },
  separadorDias: { borderLeftWidth: 4, paddingHorizontal: ESPACIO.m, paddingVertical: ESPACIO.xs },
  textoDias: { fontSize: 13, fontWeight: '700' },
  vacioCaja: { alignItems: 'center', gap: ESPACIO.s, paddingVertical: ESPACIO.xl * 2, paddingHorizontal: ESPACIO.l },
  vacio: { textAlign: 'center', fontSize: 16, lineHeight: 22 },
});
