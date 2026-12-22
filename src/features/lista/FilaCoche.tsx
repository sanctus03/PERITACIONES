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
import { avisoCoche, diasDesdeBase, fechaBase, fechaCorta, textoDiasBase, textoDiasExactos, TEXTO_AVISO, type Aviso, type ColumnaOrden, type Orden } from '@/datos/calculos';
// Tipos.
import type { Coche, Taller } from '@/datos/tipos';
// Tema.
import { ESPACIO, useTema, type Colores } from '@/compartido/tema';
// Documentos adjuntos.
import { puedeAdjuntar } from '@/datos/documentos';

// Color (y fondo suave) de cada aviso: naranja la semana, naranja rojizo los 14 días, rojo el mes y "sin fecha".
function coloresAviso(aviso: NonNullable<Aviso>, colores: Colores): { color: string; suave: string } {
  if (aviso === 'semana') return { color: colores.aviso, suave: colores.avisoSuave };
  if (aviso === 'quincena') return { color: colores.quincena, suave: colores.quincenaSuave };
  return { color: colores.grave, suave: colores.graveSuave };
}

// Pastilla de aviso con su color.
export function PastillaAviso({ aviso }: { aviso: Aviso }) {
  // Colores.
  const { colores } = useTema();
  // Sin aviso, nada.
  if (!aviso) return null;
  const { color, suave } = coloresAviso(aviso, colores);
  // Dibujo.
  return (
    <View style={[estilos.pastilla, { backgroundColor: suave }]}>
      <Text style={[estilos.textoPastilla, { color }]}>⚠ {TEXTO_AVISO[aviso]}</Text>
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

// Columnas de la tabla: clave de orden, nombre y peso del ancho. Todas se pueden ordenar pulsando su cabecera.
// El número de siniestro va siempre el primero, a la izquierda del todo.
export const COLUMNAS: { clave: ColumnaOrden; nombre: string; peso: number }[] = [
  { clave: 'siniestro', nombre: 'Nº siniestro', peso: 1 },
  { clave: 'taller', nombre: 'Taller', peso: 1.4 },
  { clave: 'modelo', nombre: 'Modelo', peso: 1.2 },
  { clave: 'matricula', nombre: 'Matrícula', peso: 0.9 },
  { clave: 'taxi', nombre: 'Taxi día libre', peso: 0.8 },
  { clave: 'entrada', nombre: 'F. entrada', peso: 0.9 },
  { clave: 'cita', nombre: 'F. cita', peso: 1.1 },
  { clave: 'aviso', nombre: 'Aviso', peso: 1.3 },
  { clave: 'observaciones', nombre: 'Observaciones', peso: 1.6 },
];
// Peso de una columna por su clave.
const peso = (clave: ColumnaOrden) => COLUMNAS.find((c) => c.clave === clave)?.peso ?? 1;

// Cabecera de la tabla (solo en pantallas anchas). Cada título es un botón que ordena por esa columna:
// una pulsación ordena de menor a mayor y otra, de mayor a menor. La columna activa muestra ▲ o ▼.
export function CabeceraTabla({ orden, onOrdenar, sinTaller = false }: { orden?: Orden; onOrdenar?: (columna: ColumnaOrden) => void; sinTaller?: boolean }) {
  // Colores.
  const { colores } = useTema();
  // Un título pulsable.
  const titulo = (clave: ColumnaOrden, nombre: string, estilo: object) => {
    // Sin orden (vista «Por taller»): títulos fijos, sin botón.
    if (!orden || !onOrdenar) {
      return (
        <View key={clave} style={[estilos.tituloCabecera, estilo]}>
          <Text style={[estilos.textoCabecera, { color: colores.textoSecundario }]} numberOfLines={1}>
            {nombre}
          </Text>
        </View>
      );
    }
    const activa = orden.columna === clave;
    return (
      <Pressable
        key={clave}
        accessibilityRole="button"
        accessibilityLabel={`Ordenar por ${nombre}`}
        accessibilityState={{ selected: activa }}
        accessibilityHint={activa ? (orden.sentido === 'asc' ? 'Ahora de menor a mayor' : 'Ahora de mayor a menor') : undefined}
        onPress={() => onOrdenar(clave)}
        style={[estilos.tituloCabecera, estilo]}
      >
        <Text style={[estilos.textoCabecera, { color: activa ? colores.primario : colores.textoSecundario }]} numberOfLines={1}>
          {nombre}
          {activa ? (orden.sentido === 'asc' ? ' ▲' : ' ▼') : ''}
        </Text>
      </Pressable>
    );
  };
  // Dibujo.
  return (
    <View style={[estilos.fila, estilos.cabecera, { borderTopColor: colores.separador, backgroundColor: colores.tarjeta }]}>
      {COLUMNAS.filter((c) => !(sinTaller && c.clave === 'taller')).map((c) => titulo(c.clave, c.nombre, { flex: c.peso }))}
      {/* Columna del botón «Conf. cierre» (marcados primero al ordenar). */}
      {titulo('marca', orden ? 'Marca' : '', { width: ANCHO_MARCA })}
    </View>
  );
}

// Propiedades de la fila.
interface Props {
  coche: Coche; // El coche.
  taller: Taller; // Su taller (nombre y teléfono salen en la propia fila).
  onAbrirTaller?: () => void; // Al tocar el nombre del taller (abre su formulario sin abrir el coche).
  sinTaller?: boolean; // No mostrar el taller (en «Por taller» es la banda).
  excedencia?: boolean; // ¿Su taller está en excedencia? No cuenta los días ni da aviso.
  tabla: boolean; // ¿Pantalla ancha (tabla)?
  onPress: () => void; // Al tocarla.
  onAlternarMarca: () => void; // Al pulsar «Conf. cierre» (marca o desmarca).
  onGuardarObservaciones: (texto: string) => void; // Al guardar las observaciones editadas en la propia fila.
  onAbrirDocumentos: () => void; // Al pulsar el clip de documentos.
}

// Fila de un coche.
export function FilaCoche({ coche, taller, onAbrirTaller, sinTaller = false, excedencia = false, tabla, onPress, onAlternarMarca, onGuardarObservaciones, onAbrirDocumentos }: Props) {
  // Colores.
  const { colores } = useTema();
  // Días y aviso.
  // Los días se cuentan desde la cita si se entiende una fecha en ella; si no, desde la entrada.
  const dias = diasDesdeBase(coche);
  const origen = fechaBase(coche).origen;
  const aviso = avisoCoche(coche, undefined, excedencia);
  // Color de los días exactos (columna «Aviso»): naranja desde 7 días, naranja rojizo desde 14, rojo desde 1 mes o sin fecha; si no, normal.
  const colorDias = aviso ? coloresAviso(aviso, colores).color : colores.texto;
  // Fecha de entrada (los días van en la columna Aviso).
  const entrada = (
    <View>
      <Text style={[estilos.texto, { color: colores.texto }]}>{coche.fechaEntrada ? fechaCorta(coche.fechaEntrada) : '—'}</Text>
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
  // Taller: nombre (se puede pulsar para editar el taller), teléfono pequeño debajo y etiqueta si está en excedencia.
  const celdaTaller = (
    <View>
      {taller.id && onAbrirTaller ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Editar taller ${taller.nombre}`}
          hitSlop={4}
          onPress={(e) => {
            // Que el toque no llegue a la fila (no abrir el coche).
            e.stopPropagation();
            onAbrirTaller();
          }}
        >
          <Text style={[estilos.texto, estilos.enlaceTaller, { color: colores.primario }]}>{taller.nombre}</Text>
        </Pressable>
      ) : (
        <Text style={[estilos.texto, { color: colores.texto }]}>{taller.nombre}</Text>
      )}
      {taller.telefono ? <Text style={[estilos.pequeno, { color: colores.textoSecundario }]}>{taller.telefono}</Text> : null}
      {excedencia ? (
        <View style={[estilos.etiquetaExcedencia, { backgroundColor: colores.relleno }]}>
          <Text style={[estilos.pequeno, estilos.etiquetaEspera, { color: colores.textoSecundario }]}>Excedencia</Text>
        </View>
      ) : null}
    </View>
  );
  // Columnas comunes.
  const estiloTexto = [estilos.texto, { color: colores.texto }];
  const estiloSecundario = [estilos.pequeno, { color: colores.textoSecundario }];
  // Barra fina de color a la izquierda: naranja (1 semana), naranja rojiza (14 días) o roja (1 mes o sin fecha); sin aviso, transparente.
  // Marcado «conf. cierre»: fondo amarillo suave y, si no hay aviso, su propia barra (el aviso tiene prioridad en la barra).
  const marcado = !!coche.pendienteTaller;
  const colorBarra = aviso ? coloresAviso(aviso, colores).color : marcado ? colores.cierre : 'transparent';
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
        <View style={{ flex: peso('siniestro') }}>{siniestros}</View>
        {sinTaller ? null : <View style={{ flex: peso('taller') }}>{celdaTaller}</View>}
        <View style={{ flex: peso('modelo') }}>
          <Text style={[estiloTexto, estilos.negrita]}>{coche.modelo}</Text>
          {etiquetaEspera}
        </View>
        <Text style={[estiloTexto, estilos.matricula, { flex: peso('matricula') }]}>{coche.matricula}</Text>
        <Text style={[estiloTexto, { flex: peso('taxi') }]}>{coche.taxiDiaLibre}</Text>
        <View style={{ flex: peso('entrada') }}>{entrada}</View>
        <Text style={[estiloTexto, { flex: peso('cita') }]}>{coche.fechaCita}</Text>
        {/* Aviso: días exactos (grandes y con el color del aviso), la pastilla y, pequeño, el estado si lo hay. */}
        <View style={{ flex: peso('aviso'), gap: ESPACIO.xs }}>
          {excedencia ? (
            <Text style={[estilos.dias, { color: colores.textoSecundario }]}>Excedencia</Text>
          ) : (
            <Text style={[estilos.dias, { color: colorDias }]}>{textoDiasExactos(dias, origen)}</Text>
          )}
          <PastillaAviso aviso={aviso} />
          {coche.estado ? <Text style={estiloSecundario}>{coche.estado}</Text> : null}
        </View>
        <View style={{ flex: peso('observaciones') }}>
          <Nota valor={coche.observaciones} onGuardar={onGuardarObservaciones} estilo={estiloNota} />
        </View>
        {/* Botón «Conf. cierre» y clip de documentos (no abren el formulario). */}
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
      {/* Taller (se puede pulsar para editarlo) con su teléfono. */}
      {sinTaller ? null : (
      <View style={estilos.lineaTaller}>
        {taller.id && onAbrirTaller ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Editar taller ${taller.nombre}`}
            hitSlop={6}
            onPress={(e) => {
              e.stopPropagation();
              onAbrirTaller();
            }}
          >
            <Text style={[estilos.texto, estilos.enlaceTaller, { color: colores.primario }]}>{taller.nombre}</Text>
          </Pressable>
        ) : (
          <Text style={[estilos.texto, { color: colores.texto }]}>{taller.nombre}</Text>
        )}
        {taller.telefono ? <Text style={estiloSecundario}>{taller.telefono}</Text> : null}
        {excedencia ? <Text style={[estilos.pequeno, estilos.etiquetaEspera, { color: colores.textoSecundario }]}>Excedencia</Text> : null}
      </View>
      )}
      {/* Segunda línea: entrada, taxi y cita. */}
      <Text style={estiloSecundario}>
        {[
          coche.fechaEntrada ? `Entrada ${fechaCorta(coche.fechaEntrada)}${excedencia ? '' : ` (${textoDiasBase(dias, origen)})`}` : excedencia ? '' : 'Sin fecha de entrada',
          coche.taxiDiaLibre ? `Taxi libre ${coche.taxiDiaLibre}` : '',
          coche.fechaCita ? `Cita ${coche.fechaCita}` : '',
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      {/* Días exactos con el color del aviso. */}
      <Text style={[estilos.dias, { color: excedencia ? colores.textoSecundario : colorDias }]}>{excedencia ? 'Excedencia' : textoDiasExactos(dias, origen)}</Text>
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
  tituloCabecera: { minHeight: 32, justifyContent: 'center' },
  textoCabecera: { fontSize: 12, fontWeight: '600' },
  enlaceTaller: { fontWeight: '600' },
  lineaTaller: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: ESPACIO.s },
  etiquetaExcedencia: { alignSelf: 'flex-start', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1, marginTop: 2 },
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
