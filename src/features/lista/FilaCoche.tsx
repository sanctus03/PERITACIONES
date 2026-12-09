// =============================================================================
// FILA DE UN COCHE
// -----------------------------------------------------------------------------
// Una fila de la lista, como una fila de la hoja. En pantallas anchas
// (ordenador) se ve como tabla, con columnas; en el móvil, como ficha
// compacta. Al tocarla se abre el coche para editarlo.
// También está aquí la "pastilla" de aviso (pasada 1 semana / pasado 1 mes).
// =============================================================================

// Componentes básicos.
import { Pressable, StyleSheet, Text, View } from 'react-native';

// Cálculos de fechas y avisos.
import { avisoCoche, diasDesdeEntrada, fechaCorta, textoDias, textoDiasExactos, TEXTO_AVISO, type Aviso } from '@/datos/calculos';
// Tipos.
import type { Coche, Taller } from '@/datos/tipos';
// Tema.
import { ESPACIO, useTema } from '@/compartido/tema';

// Pastilla de aviso (naranja para la semana, roja para el mes y para "sin fecha").
export function PastillaAviso({ aviso }: { aviso: Aviso }) {
  // Colores.
  const { colores } = useTema();
  // Sin aviso, nada.
  if (!aviso) return null;
  // ¿Grave?
  const grave = aviso !== 'semana';
  // Dibujo.
  return (
    <View style={[estilos.pastilla, { backgroundColor: grave ? colores.graveSuave : colores.avisoSuave }]}>
      <Text style={[estilos.textoPastilla, { color: grave ? colores.grave : colores.aviso }]}>⚠ {TEXTO_AVISO[aviso]}</Text>
    </View>
  );
}

// Columnas de la vista de tabla: [nombre, peso del ancho]. Las de "Por taller" y "Por fecha" cambian un poco.
// El número de siniestro va siempre el primero, a la izquierda del todo.
export const COLUMNAS_TALLER: [string, number][] = [
  ['Nº siniestro', 1],
  ['Modelo', 1.4],
  ['Matrícula', 0.9],
  ['Entrada', 0.9],
  ['Fecha cita', 1.2],
  ['Observaciones', 2],
  ['Taxi día libre', 0.8],
  ['Estado tras semana', 1.3],
];
export const COLUMNAS_FECHA: [string, number][] = [
  ['Nº siniestro', 1],
  ['Modelo', 1.4],
  ['Matrícula', 0.9],
  ['Taller', 1.4],
  ['Entrada', 0.8],
  ['Fecha cita', 1.2],
  ['Aviso', 1.4],
  ['Observaciones', 1.6],
];

// Cabecera de la tabla (solo en pantallas anchas).
export function CabeceraTabla({ columnas }: { columnas: [string, number][] }) {
  // Colores.
  const { colores } = useTema();
  // Dibujo.
  return (
    <View style={[estilos.fila, estilos.cabecera, { borderTopColor: colores.separador, backgroundColor: colores.tarjeta }]}>
      {columnas.map(([nombre, peso]) => (
        <Text key={nombre} style={[estilos.textoCabecera, { flex: peso, color: colores.textoSecundario }]}>
          {nombre}
        </Text>
      ))}
    </View>
  );
}

// Propiedades de la fila.
interface Props {
  coche: Coche; // El coche.
  taller?: Taller; // Su taller (solo en la vista "Por fecha").
  tabla: boolean; // ¿Pantalla ancha (tabla)?
  onPress: () => void; // Al tocarla.
}

// Fila de un coche.
export function FilaCoche({ coche, taller, tabla, onPress }: Props) {
  // Colores.
  const { colores } = useTema();
  // Días y aviso.
  const dias = diasDesdeEntrada(coche);
  const aviso = avisoCoche(coche);
  // Color de los días exactos (columna «Aviso»): naranja desde 7 días, rojo desde 1 mes o sin fecha; si no, normal.
  const colorDias = aviso === 'semana' ? colores.aviso : aviso ? colores.grave : colores.texto;
  // Fecha de entrada con los días debajo (en «Por fecha» los días van en la columna Aviso, aquí solo la fecha).
  const entrada = (
    <View>
      <Text style={[estilos.texto, { color: colores.texto }]}>{coche.fechaEntrada ? fechaCorta(coche.fechaEntrada) : '—'}</Text>
      {dias !== null && !taller ? <Text style={[estilos.pequeno, { color: colores.textoSecundario }]}>{textoDias(dias)}</Text> : null}
    </View>
  );
  // Números de siniestro: uno por línea (si el coche tiene varios, salen todos en columna).
  const siniestros = (
    <View>
      {coche.siniestros.map((numero) => (
        <Text key={numero} style={[estilos.texto, estilos.siniestro, { color: colores.texto }]}>
          {numero}
        </Text>
      ))}
    </View>
  );
  // Columnas comunes.
  const estiloTexto = [estilos.texto, { color: colores.texto }];
  const estiloSecundario = [estilos.pequeno, { color: colores.textoSecundario }];
  // Barra fina de color a la izquierda: naranja (1 semana) o roja (1 mes o sin fecha); sin aviso, transparente.
  const colorBarra = aviso === 'semana' ? colores.aviso : aviso ? colores.grave : 'transparent';
  // Texto de accesibilidad: todo lo importante en una frase.
  const descripcion = `${coche.siniestros.length > 0 ? `Siniestro ${coche.siniestros.join(', ')}, ` : ''}${coche.modelo} ${coche.matricula}${dias !== null ? `, entrada ${textoDias(dias)}` : ''}${aviso ? `, ${TEXTO_AVISO[aviso]}` : ''}`;

  // Vista de tabla (ordenador).
  if (tabla) {
    // Pesos de las columnas.
    const columnas = taller ? COLUMNAS_FECHA : COLUMNAS_TALLER;
    // Dibujo.
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={descripcion}
        onPress={onPress}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
          estilos.fila,
          { borderTopColor: colores.separador, borderLeftColor: colorBarra, backgroundColor: pressed || hovered ? colores.relleno : colores.tarjeta },
        ]}
      >
        <View style={{ flex: columnas[0][1] }}>{siniestros}</View>
        <Text style={[estiloTexto, estilos.negrita, { flex: columnas[1][1] }]}>{coche.modelo}</Text>
        <Text style={[estiloTexto, estilos.matricula, { flex: columnas[2][1] }]}>{coche.matricula}</Text>
        {taller ? (
          <>
            <View style={{ flex: columnas[3][1] }}>
              <Text style={estiloTexto}>{taller.nombre}</Text>
              {taller.telefono ? <Text style={estiloSecundario}>{taller.telefono}</Text> : null}
            </View>
            <View style={{ flex: columnas[4][1] }}>{entrada}</View>
            <Text style={[estiloTexto, { flex: columnas[5][1] }]}>{coche.fechaCita}</Text>
            {/* Aviso: días exactos desde la entrada (grandes y con el color del aviso), la pastilla y, pequeño, el estado si lo hay. */}
            <View style={{ flex: columnas[6][1], gap: ESPACIO.xs }}>
              <Text style={[estilos.dias, { color: colorDias }]}>{textoDiasExactos(dias)}</Text>
              <PastillaAviso aviso={aviso} />
              {coche.estado ? <Text style={estiloSecundario}>{coche.estado}</Text> : null}
            </View>
            <Text style={[estiloSecundario, { flex: columnas[7][1], fontSize: 14 }]}>{coche.observaciones}</Text>
          </>
        ) : (
          <>
            <View style={{ flex: columnas[3][1] }}>{entrada}</View>
            <Text style={[estiloTexto, { flex: columnas[4][1] }]}>{coche.fechaCita}</Text>
            <Text style={[estiloSecundario, { flex: columnas[5][1], fontSize: 14 }]}>{coche.observaciones}</Text>
            <Text style={[estiloTexto, { flex: columnas[6][1] }]}>{coche.taxiDiaLibre}</Text>
            <View style={{ flex: columnas[7][1], gap: ESPACIO.xs }}>
              {coche.estado ? <Text style={estiloTexto}>{coche.estado}</Text> : null}
              <PastillaAviso aviso={aviso} />
            </View>
          </>
        )}
      </Pressable>
    );
  }

  // Vista de ficha (móvil).
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={descripcion}
      onPress={onPress}
      style={({ pressed }) => [
        estilos.ficha,
        { borderTopColor: colores.separador, borderLeftColor: colorBarra, backgroundColor: pressed ? colores.relleno : colores.tarjeta },
      ]}
    >
      {/* Siniestros, en su propia línea arriba del todo. */}
      {coche.siniestros.length > 0 ? (
        <Text style={[estiloSecundario, estilos.siniestro]}>Siniestro {coche.siniestros.join(' · ')}</Text>
      ) : null}
      {/* Primera línea: modelo y matrícula. */}
      <View style={estilos.lineaFicha}>
        <Text style={[estiloTexto, estilos.negrita, estilos.flexible]} numberOfLines={1}>
          {coche.modelo}
        </Text>
        <Text style={[estiloTexto, estilos.matricula]}>{coche.matricula}</Text>
      </View>
      {/* Segunda línea: entrada, taller (en "Por fecha"), taxi y cita. */}
      <Text style={estiloSecundario}>
        {[
          coche.fechaEntrada ? `Entrada ${fechaCorta(coche.fechaEntrada)} (${textoDias(dias)})` : 'Sin fecha de entrada',
          taller ? `${taller.nombre}${taller.telefono ? ` · ${taller.telefono}` : ''}` : '',
          coche.taxiDiaLibre ? `Taxi libre ${coche.taxiDiaLibre}` : '',
          coche.fechaCita ? `Cita ${coche.fechaCita}` : '',
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      {/* En «Por fecha», los días exactos con el color del aviso. */}
      {taller ? <Text style={[estilos.dias, { color: colorDias }]}>{textoDiasExactos(dias)}</Text> : null}
      {coche.estado ? <Text style={estiloTexto}>{coche.estado}</Text> : null}
      {coche.observaciones ? <Text style={[estiloSecundario, { fontSize: 14 }]}>{coche.observaciones}</Text> : null}
      {aviso && aviso !== 'sin-fecha' ? <PastillaAviso aviso={aviso} /> : null}
    </Pressable>
  );
}

// Estilos.
const estilos = StyleSheet.create({
  fila: { flexDirection: 'row', gap: ESPACIO.m, paddingHorizontal: ESPACIO.m, paddingVertical: ESPACIO.m - 2, borderTopWidth: StyleSheet.hairlineWidth, borderLeftWidth: 4, alignItems: 'flex-start' },
  cabecera: { paddingVertical: 6, borderLeftColor: 'transparent' },
  textoCabecera: { fontSize: 12, fontWeight: '600' },
  texto: { fontSize: 15 },
  pequeno: { fontSize: 12 },
  negrita: { fontWeight: '700' },
  siniestro: { fontWeight: '600', letterSpacing: 0.3 },
  dias: { fontSize: 16, fontWeight: '800' },
  matricula: { fontWeight: '700', letterSpacing: 0.5 },
  ficha: { paddingHorizontal: ESPACIO.m, paddingVertical: ESPACIO.m - 2, gap: 3, borderTopWidth: StyleSheet.hairlineWidth, borderLeftWidth: 4 },
  lineaFicha: { flexDirection: 'row', gap: ESPACIO.s, alignItems: 'baseline', justifyContent: 'space-between' },
  flexible: { flex: 1 },
  pastilla: { alignSelf: 'flex-start', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1 },
  textoPastilla: { fontSize: 12, fontWeight: '700' },
});
