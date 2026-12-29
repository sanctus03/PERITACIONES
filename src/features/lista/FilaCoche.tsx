// =============================================================================
// FILA DE UN COCHE
// -----------------------------------------------------------------------------
// Una fila de la lista, como una fila de la hoja. En pantallas anchas
// (ordenador) se ve como tabla, con columnas; en el móvil, como ficha
// compacta. Al tocarla se abre el coche para editarlo (salvo mientras se
// escribe una nota).
// También está aquí la "pastilla" de aviso (pasada 1 semana / pasado 1 mes).
// =============================================================================

// Componentes básicos.
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

// Cálculos de fechas y avisos.
import { avisoCoche, diasDesdeBase, fechaBase, fechaCorta, textoDiasBase, textoDiasExactos, TEXTO_AVISO, type Aviso, type ColumnaOrden, type Orden } from '@/datos/calculos';
// Tipos.
import type { Coche, Taller } from '@/datos/tipos';
// Tema.
import { ESPACIO, useTema, VERDE_FQ, type Colores } from '@/compartido/tema';
// Documentos adjuntos.
import { abrirDocumento, puedeAdjuntar } from '@/datos/documentos';
// Franquicia.
import { textoImporte } from '@/datos/franquicia';
// Nota que se está escribiendo (vive fuera de la fila).
import { apuntarNota, empezarNota, escribirNota, filaBloqueada, terminarNota, useNotaEnEdicion } from './notaEnEdicion';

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
// Ancho fijo de la última columna de la tabla: caben en línea los botones «FQ» y «Conf. cierre».
const ANCHO_MARCA = 240;
// Ancho mínimo de la columna del siniestro: que quepa debajo el botón «Carátula» sin pisar la columna de al lado.
const ANCHO_MIN_SINIESTRO = 96;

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

// Botón del clip: cuenta de documentos y marcas C (carátula) / R (rehúse) / P (peritación). Abre la ventana de documentos
// del coche sin abrir el formulario. Solo existe donde se pueden adjuntar archivos (web).
export function BotonDocumentos({ coche, onPress }: { coche: Coche; onPress: () => void }) {
  const { colores } = useTema();
  if (!puedeAdjuntar()) return null;
  const docs = coche.documentos ?? [];
  const marcas = [docs.some((d) => d.tipo === 'caratula') ? 'C' : '', docs.some((d) => d.tipo === 'rehuse') ? 'R' : '', docs.some((d) => d.tipo === 'peritacion') ? 'P' : ''].filter(Boolean).join(' ');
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

// Botón «Carátula»: abre la carátula en una pestaña nueva sin entrar en el coche. Solo sale si el coche tiene una
// (y donde se pueden adjuntar archivos). Con varias (varios siniestros) abre la más reciente.
export function BotonCaratula({ coche }: { coche: Coche }) {
  const { colores } = useTema();
  // Mensaje si no se puede abrir (el archivo se guardó en otro equipo o navegador).
  const [error, setError] = useState('');
  // La más reciente por su fecha (AAAA-MM-DDTHH:MM..., se puede comparar como texto).
  const caratula = (coche.documentos ?? []).filter((d) => d.tipo === 'caratula').sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
  if (!caratula || !puedeAdjuntar()) return null;
  return (
    <View style={estilos.cajaCaratula}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={caratula.siniestro ? `Ver carátula del siniestro ${caratula.siniestro}` : 'Ver carátula'}
        hitSlop={6}
        onPress={(e) => {
          // Que el toque no llegue a la fila (no abrir el formulario).
          e.stopPropagation();
          setError('');
          // Sin esperar nada antes: la pestaña se tiene que abrir con el propio toque o el navegador la bloquea.
          abrirDocumento(caratula).catch(() => setError('No está en este equipo'));
        }}
        style={[estilos.botonEspera, { borderColor: colores.primario, backgroundColor: colores.tarjeta }]}
      >
        <Ionicons name="document-text-outline" size={15} color={colores.primario} />
        <Text style={[estilos.textoEspera, { color: colores.primario }]} numberOfLines={1}>
          Carátula
        </Text>
      </Pressable>
      {error ? (
        <Text style={[estilos.pequeno, { color: colores.grave }]} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

// Línea del expediente: «Carátula» y, a su lado, el clip de documentos (si no caben, uno debajo del otro).
// Va debajo del número de siniestro. Donde no se pueden adjuntar archivos no se pinta nada.
export function BotonesExpediente({ coche, onPress }: { coche: Coche; onPress: () => void }) {
  if (!puedeAdjuntar()) return null;
  return (
    <View style={estilos.expediente}>
      <BotonCaratula coche={coche} />
      <BotonDocumentos coche={coche} onPress={onPress} />
    </View>
  );
}

// Botón «FQ» (franquicia): se pulsa sin abrir el coche y marca o desmarca «aceptada».
// «Sin FQ» es solo un rótulo discreto.
function BotonFranquicia({ coche, onPress }: { coche: Coche; onPress: () => void }) {
  const { colores } = useTema();
  const marcada = !!coche.franquiciaAceptada || !!coche.franquiciaNoAplica;
  if (coche.franquicia === 'sin' && !marcada) return <Text style={[estilos.pequeno, { color: colores.textoSecundario }]}>Sin FQ</Text>;
  const importe = typeof coche.franquicia === 'number' ? textoImporte(coche.franquicia) : '';
  // Aceptada por la cobertura de lunas: se dice entero (en dos o tres líneas, sin ensanchar la columna).
  const lunas = !!coche.franquiciaAceptada && !!coche.franquiciaCoberturaLunas;
  const texto = lunas
    ? '✓ Franquicia aceptada por cobertura lunas'
    : coche.franquiciaAceptada
      ? '✓ FQ aceptada'
      : coche.franquiciaNoAplica
        ? '✓ FQ no aplica'
        : `FQ ${importe}`.trim();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={marcada ? `Quitar la marca: ${texto.replace('✓ ', '')}` : `Marcar franquicia aceptada${importe ? ` (${importe})` : ''}`}
      accessibilityState={{ selected: marcada }}
      hitSlop={6}
      onPress={(e) => {
        // Que el toque no llegue a la fila (no abrir el formulario).
        e.stopPropagation();
        onPress();
      }}
      style={[estilos.botonEspera, lunas && estilos.botonLunas, marcada ? { backgroundColor: VERDE_FQ, borderColor: VERDE_FQ } : { borderColor: colores.separador, backgroundColor: colores.tarjeta }]}
    >
      <Text style={[estilos.textoEspera, lunas && estilos.textoLunas, { color: marcada ? '#FFFFFF' : colores.textoSecundario }]} numberOfLines={lunas ? undefined : 1}>
        {texto}
      </Text>
    </Pressable>
  );
}

// Filas cuya nota está en pantalla (para saber si, al rehacerse la lista, alguna sigue mostrando el campo).
const notasMontadas = new Map<string, number>();

// Observaciones editables en la propia lista. Tocar el texto (o «+ nota» si está vacío) lo convierte en un
// campo de texto: Intro o salir del campo guarda, Escape cancela (en web). No abre el formulario del coche.
// Lo que se escribe vive fuera de la fila (notaEnEdicion.ts): si la fila se vuelve a crear, no se pierde.
function Nota({ cocheId, valor, onGuardar, estilo }: { cocheId: string; valor: string; onGuardar: (texto: string) => void; estilo: object }) {
  // Colores.
  const { colores } = useTema();
  // ¿Se está editando ESTA nota? (las demás filas no se redibujan al teclear).
  const editando = useNotaEnEdicion((s) => s.cocheId === cocheId);
  const borrador = useNotaEnEdicion((s) => (s.cocheId === cocheId ? s.borrador : ''));
  // Última forma de guardar (para usarla si la fila desaparece).
  const guardarRef = useRef(onGuardar);
  useEffect(() => {
    guardarRef.current = onGuardar;
  });

  // Si la nota se queda sin fila (el coche sale de la lista), se guarda lo escrito.
  useEffect(() => {
    notasMontadas.set(cocheId, (notasMontadas.get(cocheId) ?? 0) + 1);
    return () => {
      notasMontadas.set(cocheId, (notasMontadas.get(cocheId) ?? 1) - 1);
      // Se espera un instante: al moverse de grupo, la fila nueva aparece enseguida.
      setTimeout(() => {
        if (notasMontadas.get(cocheId)) return;
        const texto = terminarNota(cocheId, true);
        if (texto !== null) guardarRef.current(texto);
      }, 0);
    };
  }, [cocheId]);

  // Termina: con guardar=true se guarda (solo si cambió); si no, se descarta.
  const terminar = (guardar: boolean) => {
    const texto = terminarNota(cocheId, guardar);
    if (texto !== null) onGuardar(texto);
  };

  // El campo pierde el foco.
  const alSalir = (e: { target?: unknown }) => {
    if (Platform.OS === 'web') {
      const campo = e.target as HTMLElement | undefined;
      // La fila se está rehaciendo: el campo nuevo sigue con lo escrito.
      if (campo && campo.isConnected === false) return;
      // Se ha cambiado de ventana (el campo sigue siendo el activo): se guarda, pero se sigue editando,
      // y al volver el cursor está donde estaba (antes, las teclas caían en la app).
      if (campo && document.activeElement === campo) {
        const texto = apuntarNota(cocheId);
        if (texto !== null) onGuardar(texto);
        return;
      }
    }
    terminar(true);
  };

  // Editando: campo de una línea. El contenedor Pressable frena los toques para que no lleguen a la fila.
  if (editando) {
    return (
      <Pressable onPress={(e) => e.stopPropagation()} style={estilos.nota}>
        <TextInput
          accessibilityLabel="Observaciones"
          autoFocus
          value={borrador}
          onChangeText={escribirNota}
          onSubmitEditing={() => terminar(true)}
          onBlur={alSalir}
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
      <Pressable accessibilityRole="button" accessibilityLabel={`Observaciones: ${valor}. Tocar para editar`} onPress={(e) => { e.stopPropagation(); empezarNota(cocheId, valor); }} style={estilos.nota}>
        <Text style={estilo}>{valor}</Text>
      </Pressable>
    );
  }
  // Vacío: pequeño «+ nota».
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Añadir observaciones" hitSlop={6} onPress={(e) => { e.stopPropagation(); empezarNota(cocheId, valor); }} style={estilos.nota}>
      <Text style={[estilos.pequeno, { color: colores.primario, fontWeight: '600' }]}>+ nota</Text>
    </Pressable>
  );
}

// Columnas de la tabla: clave de orden, nombre y peso del ancho. Todas se pueden ordenar pulsando su cabecera.
// El número de siniestro va siempre el primero, a la izquierda del todo.
export const COLUMNAS: { clave: ColumnaOrden; nombre: string; peso: number }[] = [
  { clave: 'siniestro', nombre: 'Nº siniestro', peso: 1.25 },
  { clave: 'taller', nombre: 'Taller', peso: 1.4 },
  { clave: 'modelo', nombre: 'Modelo', peso: 1.2 },
  { clave: 'matricula', nombre: 'Matrícula', peso: 0.9 },
  { clave: 'taxi', nombre: 'Taxi día libre', peso: 0.8 },
  { clave: 'entrada', nombre: 'F. entrada', peso: 0.9 },
  { clave: 'cita', nombre: 'F. cita', peso: 1.1 },
  { clave: 'aviso', nombre: 'Aviso', peso: 1.3 },
  { clave: 'observaciones', nombre: 'Observaciones', peso: 1.4 },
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
      {COLUMNAS.filter((c) => !(sinTaller && c.clave === 'taller')).map((c) => titulo(c.clave, c.nombre, { flex: c.peso, minWidth: c.clave === 'siniestro' ? ANCHO_MIN_SINIESTRO : 0 }))}
      {/* Columna de los botones «FQ» y «Conf. cierre» (marcados primero al ordenar), alineada a la derecha como ellos. */}
      {titulo('marca', orden ? 'Marca' : '', { width: ANCHO_MARCA, alignItems: 'flex-end' })}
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
  onAlternarFranquicia: () => void; // Al pulsar el botón «FQ».
  onGuardarObservaciones: (texto: string) => void; // Al guardar las observaciones editadas en la propia fila.
  onAbrirDocumentos: () => void; // Al pulsar el clip de documentos.
}

// Fila de un coche.
export function FilaCoche({ coche, taller, onAbrirTaller, sinTaller = false, excedencia = false, tabla, onPress, onAlternarMarca, onAlternarFranquicia, onGuardarObservaciones, onAbrirDocumentos }: Props) {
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

  // Tocar la fila abre el coche, salvo si el clic era para salir de una nota (o seleccionando su texto se
  // ha soltado fuera del campo): entonces solo se guarda la nota.
  const abrir = () => {
    if (!filaBloqueada()) return onPress();
    // La fila se ha quedado con el foco: se le quita, para que un espacio o un Intro de quien sigue
    // escribiendo no abra el coche. (Si el foco sigue en el campo de la nota, no se toca.)
    if (Platform.OS === 'web') {
      const activo = document.activeElement as HTMLElement | null;
      if (activo && activo.tagName !== 'INPUT') activo.blur();
    }
  };

  // Vista de tabla (ordenador).
  if (tabla) {
    // Dibujo.
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={descripcion}
        onPress={abrir}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
          estilos.fila,
          { borderTopColor: colores.separador, borderLeftColor: colorBarra, backgroundColor: fondo(pressed || !!hovered) },
        ]}
      >
        {/* Siniestros y, debajo, la carátula y el clip (no abren el formulario). */}
        <View style={{ flex: peso('siniestro'), minWidth: ANCHO_MIN_SINIESTRO }}>
          {siniestros}
          <BotonesExpediente coche={coche} onPress={onAbrirDocumentos} />
        </View>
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
          <Nota cocheId={coche.id} valor={coche.observaciones} onGuardar={onGuardarObservaciones} estilo={estiloNota} />
        </View>
        {/* «FQ» y, a la derecha del todo, «Conf. cierre» (no abren el formulario). */}
        <View style={[estilos.marcas, { width: ANCHO_MARCA }]}>
          <BotonFranquicia coche={coche} onPress={onAlternarFranquicia} />
          <BotonEspera marcado={marcado} onPress={onAlternarMarca} />
        </View>
      </Pressable>
    );
  }

  // Vista de ficha (móvil).
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={descripcion}
      onPress={abrir}
      style={({ pressed }) => [
        estilos.ficha,
        { borderTopColor: colores.separador, borderLeftColor: colorBarra, backgroundColor: fondo(pressed) },
      ]}
    >
      {/* Siniestros arriba del todo; a la derecha «FQ» y, el último, «Conf. cierre» (no abren el formulario). */}
      <View style={[estilos.lineaFicha, estilos.lineaBotones]}>
        <Text style={[estiloSecundario, estilos.siniestro, estilos.flexible, estilos.siniestrosFicha]}>
          {coche.siniestros.length > 0 ? `Siniestro ${coche.siniestros.join(' · ')}` : ''}
        </Text>
        {/* Los dos juntos: si no caben al lado del siniestro, bajan a la vez y siguen a la derecha. */}
        <View style={[estilos.marcas, estilos.marcasFicha]}>
          <BotonFranquicia coche={coche} onPress={onAlternarFranquicia} />
          <BotonEspera marcado={marcado} onPress={onAlternarMarca} />
        </View>
      </View>
      {/* Justo debajo del siniestro: carátula y clip. */}
      <BotonesExpediente coche={coche} onPress={onAbrirDocumentos} />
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
      <Nota cocheId={coche.id} valor={coche.observaciones} onGuardar={onGuardarObservaciones} estilo={estiloNota} />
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
  // Primera línea de la ficha del móvil: si los botones no caben, pasan a la línea siguiente.
  lineaBotones: { flexWrap: 'wrap' },
  siniestrosFicha: { minWidth: 88 },
  cajaCaratula: { alignItems: 'flex-start', gap: 2 },
  botonEspera: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, borderWidth: 1, borderRadius: 15, paddingHorizontal: 10, minHeight: 30 },
  // «Carátula» y clip, debajo del número de siniestro.
  expediente: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: ESPACIO.xs, marginTop: ESPACIO.xs },
  // «FQ» y «Conf. cierre» en línea, pegados a la derecha.
  marcas: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'flex-start', gap: ESPACIO.s },
  marcasFicha: { flexShrink: 1, marginLeft: 'auto' },
  textoEspera: { fontSize: 12, fontWeight: '700' },
  // Botón de «aceptada por cobertura lunas»: texto largo que se parte en varias líneas.
  botonLunas: { maxWidth: 122, flexShrink: 1, paddingVertical: ESPACIO.xs },
  textoLunas: { flexShrink: 1 },
  etiquetaEspera: { fontWeight: '700' },
  nota: { alignSelf: 'stretch', minHeight: 24, justifyContent: 'center' },
  campoNota: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, fontSize: 14 },
  pastilla: { alignSelf: 'flex-start', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1 },
  textoPastilla: { fontSize: 12, fontWeight: '700' },
});
