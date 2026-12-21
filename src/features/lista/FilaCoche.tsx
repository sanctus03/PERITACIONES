// =============================================================================
// FILA DE UN COCHE
// -----------------------------------------------------------------------------
// Una fila de la lista, como una fila de la hoja. En pantallas anchas
// (ordenador) se ve como tabla, con columnas; en el móvil, como ficha
// compacta. Al tocarla se abre el coche para editarlo.
// También está aquí la "pastilla" de aviso (pasada 1 semana / pasado 1 mes).
// =============================================================================

// Componentes básicos.
import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

// Cálculos de fechas y avisos.
import { avisoCoche, diasDesdeBase, fechaBase, fechaCorta, textoDiasBase, textoDiasExactos, TEXTO_AVISO, type Aviso } from '@/datos/calculos';
// Tipos.
import type { Coche, Taller } from '@/datos/tipos';
// Tema.
import { ESPACIO, useTema } from '@/compartido/tema';
// Documentos adjuntos.
import { puedeAdjuntar } from '@/datos/documentos';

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

// Texto de la marca «conf. cierre» que sale en las filas marcadas.
const TEXTO_ESPERA = 'Conf. cierre';
// Ancho fijo de la columna del botón «Conf. cierre» en la tabla.
const ANCHO_MARCA = 112;

// Botón pequeño que marca o desmarca el coche como «conf. cierre» (se puede cerrar, a la espera de confirmación).
// Es un Pressable propio dentro de la fila: al tocarlo NO se abre el formulario del coche.
function BotonEspera({ marcado, onPress }: { marcado: boolean; onPress: () => void }) {
  // Colores.
  const { colores } = useTema();
  // Dibujo.
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={marcado ? 'Quitar conf. cierre' : 'Marcar conf. cierre'}
      accessibilityState={{ selected: marcado }}
      hitSlop={6}
      onPress={(e) => {
        // Que el toque no llegue a la fila (no abrir el formulario).
        e.stopPropagation();
        onPress();
      }}
      style={[estilos.botonEspera, marcado ? { backgroundColor: colores.cierreRelleno, borderColor: colores.cierre } : { borderColor: colores.separador, backgroundColor: colores.tarjeta }]}
    >
      <Ionicons name={marcado ? 'checkmark-circle' : 'flag-outline'} size={15} color={marcado ? colores.sobreCierre : colores.cierre} />
      <Text style={[estilos.textoEspera, { color: marcado ? colores.sobreCierre : colores.cierre }]} numberOfLines={1}>
        Conf. cierre
      </Text>
    </Pressable>
  );
}

// Botón del clip: cuenta de documentos y marcas R (rehúse) / P (peritación). Abre la ventana de documentos
// del coche sin abrir el formulario. Solo existe donde se pueden adjuntar archivos (web).
export function BotonDocumentos({ coche, onPress }: { coche: Coche; onPress: () => void }) {
  const { colores } = useTema();
  if (!puedeAdjuntar()) return null;
  const docs = coche.documentos ?? [];
  const marcas = [docs.some((d) => d.tipo === 'rehuse') ? 'R' : '', docs.some((d) => d.tipo === 'peritacion') ? 'P' : ''].filter(Boolean).join(' ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={docs.length ? `Documentos: ${docs.length}` : 'Adjuntar documentos'}
      hitSlop={6}
      onPress={(e) => {
        // Que el toque no llegue a la fila (no abrir el formulario).
        e.stopPropagation();
        onPress();
      }}
      style={[estilos.botonEspera, { borderColor: docs.length ? colores.primario : colores.separador, backgroundColor: colores.tarjeta }]}
    >
      <Ionicons name={docs.length ? 'attach' : 'attach-outline'} size={16} color={docs.length ? colores.primario : colores.textoSecundario} />
      {docs.length ? (
        <Text style={[estilos.textoEspera, { color: colores.primario }]} numberOfLines={1}>
          {docs.length}
          {marcas ? ` · ${marcas}` : ''}
        </Text>
      ) : null}
    </Pressable>
  );
}

// Observaciones editables en la propia lista. Tocar el texto (o «+ nota» si está vacío) lo convierte en un
// campo de texto: Intro o salir del campo guarda, Escape cancela (en web). No abre el formulario del coche.
function Nota({ valor, onGuardar, estilo }: { valor: string; onGuardar: (texto: string) => void; estilo: object }) {
  // Colores.
  const { colores } = useTema();
  // ¿Se está editando y qué se lleva escrito?
  const [editando, setEditando] = useState(false);
  const [borrador, setBorrador] = useState('');
  // Para no guardar dos veces (Intro y luego la salida del campo) ni guardar al cancelar.
  const terminado = useRef(false);

  // Empieza a editar.
  const empezar = () => {
    terminado.current = false;
    setBorrador(valor);
    setEditando(true);
  };
  // Termina: con guardar=true se guarda (solo si cambió); si no, se descarta.
  const terminar = (guardar: boolean) => {
    if (terminado.current) return;
    terminado.current = true;
    setEditando(false);
    if (guardar && borrador.trim() !== valor.trim()) onGuardar(borrador);
  };

  // Editando: campo de una línea. El contenedor Pressable frena los toques para que no lleguen a la fila.
  if (editando) {
    return (
      <Pressable onPress={(e) => e.stopPropagation()} style={estilos.nota}>
        <TextInput
          accessibilityLabel="Observaciones"
          autoFocus
          value={borrador}
          onChangeText={setBorrador}
          onSubmitEditing={() => terminar(true)}
          onBlur={() => terminar(true)}
          onKeyPress={(e) => {
            // Escape cancela (solo hay teclado en la web).
            if (Platform.OS === 'web' && e.nativeEvent.key === 'Escape') terminar(false);
          }}
          returnKeyType="done"
          blurOnSubmit
          placeholder="Observaciones…"
          placeholderTextColor={colores.textoSecundario}
          style={[estilos.campoNota, { color: colores.texto, borderColor: colores.primario, backgroundColor: colores.tarjeta }]}
        />
      </Pressable>
    );
  }
  // Con texto: se ve y, al tocarlo, se edita.
  if (valor) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`Observaciones: ${valor}. Tocar para editar`} onPress={(e) => { e.stopPropagation(); empezar(); }} style={estilos.nota}>
        <Text style={estilo}>{valor}</Text>
      </Pressable>
    );
  }
  // Vacío: pequeño «+ nota».
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Añadir observaciones" hitSlop={6} onPress={(e) => { e.stopPropagation(); empezar(); }} style={estilos.nota}>
      <Text style={[estilos.pequeno, { color: colores.primario, fontWeight: '600' }]}>+ nota</Text>
    </Pressable>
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
      {/* Columna del botón «Conf. cierre». */}
      <Text style={[estilos.textoCabecera, { width: ANCHO_MARCA, color: colores.textoSecundario }]}>Marca</Text>
    </View>
  );
}

// Propiedades de la fila.
interface Props {
  coche: Coche; // El coche.
  taller?: Taller; // Su taller (solo en la vista "Por fecha").
  excedencia?: boolean; // ¿Su taller está en excedencia? No cuenta los días ni da aviso.
  tabla: boolean; // ¿Pantalla ancha (tabla)?
  onPress: () => void; // Al tocarla.
  onAlternarMarca: () => void; // Al pulsar «Conf. cierre» (marca o desmarca).
  onGuardarObservaciones: (texto: string) => void; // Al guardar las observaciones editadas en la propia fila.
  onAbrirDocumentos: () => void; // Al pulsar el clip de documentos.
}

// Fila de un coche.
export function FilaCoche({ coche, taller, excedencia = false, tabla, onPress, onAlternarMarca, onGuardarObservaciones, onAbrirDocumentos }: Props) {
  // Colores.
  const { colores } = useTema();
  // Días y aviso.
  // Los días se cuentan desde la cita si se entiende una fecha en ella; si no, desde la entrada.
  const dias = diasDesdeBase(coche);
  const origen = fechaBase(coche).origen;
  const aviso = avisoCoche(coche, undefined, excedencia);
  // Color de los días exactos (columna «Aviso»): naranja desde 7 días, rojo desde 1 mes o sin fecha; si no, normal.
  const colorDias = aviso === 'semana' ? colores.aviso : aviso ? colores.grave : colores.texto;
  // Fecha de entrada con los días debajo (en «Por fecha» los días van en la columna Aviso, aquí solo la fecha).
  const entrada = (
    <View>
      <Text style={[estilos.texto, { color: colores.texto }]}>{coche.fechaEntrada ? fechaCorta(coche.fechaEntrada) : '—'}</Text>
      {dias !== null && !taller && !excedencia ? <Text style={[estilos.pequeno, { color: colores.textoSecundario }]}>{textoDiasBase(dias, origen)}</Text> : null}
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
  // Marcado «conf. cierre»: fondo amarillo suave y, si no hay aviso, su propia barra (el aviso tiene prioridad en la barra).
  const marcado = !!coche.pendienteTaller;
  const colorBarra = aviso === 'semana' ? colores.aviso : aviso ? colores.grave : marcado ? colores.cierre : 'transparent';
  // Fondo de la fila: normal, pulsada/ratón encima, o marcada.
  const fondo = (activa: boolean) => (activa ? colores.relleno : marcado ? colores.cierreSuave : colores.tarjeta);
  // Etiqueta pequeña de las filas marcadas.
  const etiquetaEspera = marcado ? (
    <Text style={[estilos.pequeno, estilos.etiquetaEspera, { color: colores.cierre }]}>{TEXTO_ESPERA}</Text>
  ) : null;
  // Observaciones editables.
  const estiloNota = [estilos.pequeno, { color: colores.textoSecundario, fontSize: 14 }];
  // Texto de accesibilidad: todo lo importante en una frase.
  const descripcion = `${coche.siniestros.length > 0 ? `Siniestro ${coche.siniestros.join(', ')}, ` : ''}${coche.modelo} ${coche.matricula}${dias !== null && !excedencia ? `, ${origen === 'cita' ? '' : 'entrada '}${textoDiasBase(dias, origen)}` : ''}${aviso ? `, ${TEXTO_AVISO[aviso]}` : ''}${excedencia ? ', Excedencia' : ''}${marcado ? `, ${TEXTO_ESPERA}` : ''}`;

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
          { borderTopColor: colores.separador, borderLeftColor: colorBarra, backgroundColor: fondo(pressed || !!hovered) },
        ]}
      >
        <View style={{ flex: columnas[0][1] }}>{siniestros}</View>
        <View style={{ flex: columnas[1][1] }}>
          <Text style={[estiloTexto, estilos.negrita]}>{coche.modelo}</Text>
          {etiquetaEspera}
        </View>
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
              {excedencia ? (
                <Text style={[estilos.dias, { color: colores.textoSecundario }]}>Excedencia</Text>
              ) : (
                <Text style={[estilos.dias, { color: colorDias }]}>{textoDiasExactos(dias, origen)}</Text>
              )}
              <PastillaAviso aviso={aviso} />
              {coche.estado ? <Text style={estiloSecundario}>{coche.estado}</Text> : null}
            </View>
            <View style={{ flex: columnas[7][1] }}>
              <Nota valor={coche.observaciones} onGuardar={onGuardarObservaciones} estilo={estiloNota} />
            </View>
          </>
        ) : (
          <>
            <View style={{ flex: columnas[3][1] }}>{entrada}</View>
            <Text style={[estiloTexto, { flex: columnas[4][1] }]}>{coche.fechaCita}</Text>
            <View style={{ flex: columnas[5][1] }}>
              <Nota valor={coche.observaciones} onGuardar={onGuardarObservaciones} estilo={estiloNota} />
            </View>
            <Text style={[estiloTexto, { flex: columnas[6][1] }]}>{coche.taxiDiaLibre}</Text>
            <View style={{ flex: columnas[7][1], gap: ESPACIO.xs }}>
              {coche.estado ? <Text style={estiloTexto}>{coche.estado}</Text> : null}
              <PastillaAviso aviso={aviso} />
            </View>
          </>
        )}
        {/* Botón «Conf. cierre» (no abre el formulario). */}
        <View style={{ width: ANCHO_MARCA, gap: ESPACIO.xs }}>
          <BotonEspera marcado={marcado} onPress={onAlternarMarca} />
          <BotonDocumentos coche={coche} onPress={onAbrirDocumentos} />
        </View>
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
        { borderTopColor: colores.separador, borderLeftColor: colorBarra, backgroundColor: fondo(pressed) },
      ]}
    >
      {/* Siniestros arriba del todo, y a la derecha el botón «Conf. cierre» (no abre el formulario). */}
      <View style={estilos.lineaFicha}>
        <Text style={[estiloSecundario, estilos.siniestro, estilos.flexible]}>
          {coche.siniestros.length > 0 ? `Siniestro ${coche.siniestros.join(' · ')}` : ''}
        </Text>
        <BotonDocumentos coche={coche} onPress={onAbrirDocumentos} />
        <BotonEspera marcado={marcado} onPress={onAlternarMarca} />
      </View>
      {etiquetaEspera}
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
          coche.fechaEntrada ? `Entrada ${fechaCorta(coche.fechaEntrada)}${excedencia ? '' : ` (${textoDiasBase(dias, origen)})`}` : excedencia ? '' : 'Sin fecha de entrada',
          taller ? `${taller.nombre}${taller.telefono ? ` · ${taller.telefono}` : ''}` : '',
          coche.taxiDiaLibre ? `Taxi libre ${coche.taxiDiaLibre}` : '',
          coche.fechaCita ? `Cita ${coche.fechaCita}` : '',
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      {/* En «Por fecha», los días exactos con el color del aviso. */}
      {taller ? (
        <Text style={[estilos.dias, { color: excedencia ? colores.textoSecundario : colorDias }]}>{excedencia ? 'Excedencia' : textoDiasExactos(dias, origen)}</Text>
      ) : null}
      {coche.estado ? <Text style={estiloTexto}>{coche.estado}</Text> : null}
      <Nota valor={coche.observaciones} onGuardar={onGuardarObservaciones} estilo={estiloNota} />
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
  botonEspera: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, borderWidth: 1, borderRadius: 14, paddingHorizontal: 8, minHeight: 28 },
  textoEspera: { fontSize: 12, fontWeight: '700' },
  etiquetaEspera: { fontWeight: '700' },
  nota: { alignSelf: 'stretch', minHeight: 24, justifyContent: 'center' },
  campoNota: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, fontSize: 14 },
  pastilla: { alignSelf: 'flex-start', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1 },
  textoPastilla: { fontSize: 12, fontWeight: '700' },
});
