// =============================================================================
// FORMULARIO DE COCHE (NUEVO O EDITAR)
// -----------------------------------------------------------------------------
// Todas las columnas de la hoja: nº de siniestro (varios, separados por comas), taller, modelo, matrícula, taxi día libre,
// fecha de entrada, fecha de cita, estado tras semana y observaciones.
// Pensado para ir rápido:
//   - El taller se elige escribiendo unas letras de su nombre; si no existe,
//     se crea ahí mismo con su teléfono.
//   - La fecha de entrada se escribe como en la hoja ("04-12") o con los
//     botones Hoy / Ayer; debajo se ve la fecha entendida.
//   - Avisa si la matrícula ya está apuntada en otro coche.
//   - "Cerrar coche" lo quita de la lista (dos pulsaciones y se puede deshacer).
//     "Devolver" y "Visita infructuosa" hacen lo mismo, pero en «Cerrados»
//     queda apuntado ese motivo.
// =============================================================================

// Estado y efectos.
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

// Almacén y cálculos.
import { useAlmacen } from '@/datos/almacen';
import { buscarMatriculaRepetida, compararTexto, diasDesdeEntrada, fechaCorta, fechaIso, hoy, leerFechaCita, leerFechaEscrita, leerSiniestros, normalizar, textoDias, textoDiasBase, textoSiniestros } from '@/datos/calculos';
import { DIAS_SEMANA, type Coche, type MotivoCierre } from '@/datos/tipos';
import { leerImporte } from '@/datos/franquicia';
// Componentes comunes y tema.
import { Boton, Campo, Chip, Ventana } from '@/compartido/componentes';
import { SeccionDocumentos } from '@/features/documentos/SeccionDocumentos';
import { ESPACIO, RADIO, useTema, VERDE_FQ } from '@/compartido/tema';

// Propiedades.
interface Props {
  visible: boolean; // ¿Se ve?
  id: string | null; // Coche que se edita (null = nuevo).
  tallerInicial: string | null; // Taller ya elegido al abrir (desde el "+ Coche" de una banda).
  onCerrar: () => void; // Al cerrar.
  onCerrado: (coche: Coche, motivo?: MotivoCierre) => void; // Tras cerrar el coche (para ofrecer "Deshacer"), con su motivo si lo tiene.
}

// Fecha de hoy menos n días, como "dd-mm".
function diaRelativo(n: number): string {
  // Hoy.
  const fecha = hoy();
  // Restamos los días.
  fecha.setDate(fecha.getDate() - n);
  // Formato corto.
  return fechaCorta(fechaIso(fecha));
}

// Formulario de coche.
export function FormularioCoche({ visible, id, tallerInicial, onCerrar, onCerrado }: Props) {
  // Colores.
  const { colores } = useTema();
  // Datos y acciones del almacén.
  const talleres = useAlmacen((s) => s.talleres);
  const coches = useAlmacen((s) => s.coches);
  const guardarCoche = useAlmacen((s) => s.guardarCoche);
  const guardarTaller = useAlmacen((s) => s.guardarTaller);
  const cerrarCoche = useAlmacen((s) => s.cerrarCoche);
  const cerrados = useAlmacen((s) => s.cerrados);

  // Campos.
  const [tallerId, setTallerId] = useState('');
  const [buscaTaller, setBuscaTaller] = useState('');
  const [nuevoTaller, setNuevoTaller] = useState(false);
  const [telefonoNuevo, setTelefonoNuevo] = useState('');
  const [siniestros, setSiniestros] = useState('');
  const [modelo, setModelo] = useState('');
  const [matricula, setMatricula] = useState('');
  const [fecha, setFecha] = useState('');
  const [taxi, setTaxi] = useState('');
  const [cita, setCita] = useState('');
  const [estado, setEstado] = useState('');
  const [observaciones, setObservaciones] = useState('');
  // Franquicia: texto (importe, «sin» o vacío) y marcas.
  const [franquicia, setFranquicia] = useState('');
  const [aceptada, setAceptada] = useState(false);
  const [noAplica, setNoAplica] = useState(false);
  const [lunas, setLunas] = useState(false); // Aceptada por cobertura de lunas (solo la pone una carátula).
  // Error y confirmación de cerrar: qué botón espera la segunda pulsación (null = ninguno).
  const [error, setError] = useState('');
  const [confirmar, setConfirmar] = useState<'normal' | MotivoCierre | null>(null);

  // Al abrir, rellenamos los campos.
  useEffect(() => {
    // Solo al abrir.
    if (!visible) return;
    // Coche que se edita.
    const coche = id ? coches.find((c) => c.id === id) : undefined;
    // Campos.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- rellenar los campos al abrir es intencionado.
    setTallerId(coche?.tallerId ?? tallerInicial ?? '');
    setBuscaTaller('');
    setNuevoTaller(false);
    setTelefonoNuevo('');
    setSiniestros(textoSiniestros(coche?.siniestros ?? []));
    setModelo(coche?.modelo ?? '');
    setMatricula(coche?.matricula ?? '');
    setFecha(coche ? fechaCorta(coche.fechaEntrada) : diaRelativo(0));
    setTaxi(coche?.taxiDiaLibre ?? '');
    setCita(coche?.fechaCita ?? '');
    setEstado(coche?.estado ?? '');
    setObservaciones(coche?.observaciones ?? '');
    setError('');
    setConfirmar(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al abrir.
  }, [visible, id, tallerInicial]);

  // La franquicia se rellena al abrir y también si cambia mientras tanto (al adjuntar un PDF desde aquí).
  const actual = id ? coches.find((c) => c.id === id) : undefined;
  const fqValor = actual?.franquicia;
  const fqAceptada = !!actual?.franquiciaAceptada;
  const fqNoAplica = !!actual?.franquiciaNoAplica;
  const fqLunas = !!actual?.franquiciaCoberturaLunas;
  useEffect(() => {
    if (!visible) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- copiar lo guardado en los campos es intencionado.
    setFranquicia(fqValor === undefined ? '' : String(fqValor).replace('.', ','));
    setAceptada(fqAceptada);
    setNoAplica(fqNoAplica);
    setLunas(fqLunas);
  }, [visible, id, fqValor, fqAceptada, fqNoAplica, fqLunas]);

  // Taller elegido.
  const taller = talleres.find((t) => t.id === tallerId);
  // Talleres que coinciden con lo escrito (como mucho 8).
  const sugerencias = useMemo(() => {
    // Lo escrito.
    const buscado = normalizar(buscaTaller);
    // Filtramos y ordenamos.
    return talleres
      .filter((t) => !buscado || normalizar(t.nombre).includes(buscado))
      .sort((a, b) => compararTexto(a.nombre, b.nombre))
      .slice(0, 8);
  }, [talleres, buscaTaller]);
  // ¿Lo escrito es exactamente un taller existente?
  const existeExacto = talleres.some((t) => normalizar(t.nombre) === normalizar(buscaTaller));

  // Fecha entendida.
  const fechaLeida = leerFechaEscrita(fecha);
  // Texto de ayuda de la fecha.
  const ayudaFecha =
    fechaLeida === null
      ? 'No entiendo la fecha. Escríbela como 04-12 o 04-12-2026.'
      : fechaLeida === ''
        ? 'Sin fecha de entrada.'
        : taller?.excedencia
          ? `${fechaLeida.split('-').reverse().join('-')} · Taller en excedencia (no se cuentan los días)`
          : `${fechaLeida.split('-').reverse().join('-')} · ${textoDias(diasDesdeEntrada({ fechaEntrada: fechaLeida }))}`;
  // Ayuda de la cita (texto libre: nunca bloquea el guardado). Si se entiende una fecha, de ahí se cuentan los días.
  const fechaCitaLeida = cita.trim() ? leerFechaCita(cita, fechaLeida ?? '') : null;
  const ayudaCita = !cita.trim()
    ? undefined
    : fechaCitaLeida && taller?.excedencia
      ? `${fechaCitaLeida.split('-').reverse().join('-')} · Taller en excedencia (no se cuentan los días)`
      : fechaCitaLeida
      ? `${fechaCitaLeida.split('-').reverse().join('-')} · ${textoDiasBase(diasDesdeEntrada({ fechaEntrada: fechaCitaLeida }), 'cita')} (se cuenta desde la cita)`
      : 'No se reconoce una fecha; se cuenta desde la entrada.';
  // Matrícula repetida.
  const repetido = buscarMatriculaRepetida(coches, matricula, id);
  // Misma matrícula en «Cerrados» (solo avisa, no bloquea nada).
  const cerradoRepetido = !repetido ? buscarMatriculaRepetida(cerrados, matricula, null) : undefined;
  const tallerRepetido = repetido ? talleres.find((t) => t.id === repetido.tallerId) : undefined;

  // Guardar.
  const guardar = () => {
    // La fecha debe entenderse.
    if (fechaLeida === null) return setError('Revisa la fecha de entrada.');
    // Franquicia: vacío, «sin» o un importe.
    const fqTexto = franquicia.trim();
    const fq = !fqTexto ? undefined : /^sin/i.test(fqTexto) ? ('sin' as const) : leerImporte(fqTexto);
    if (fq === null) return setError('Revisa la franquicia: un importe (300), «sin» o nada.');
    try {
      // Taller: el elegido o uno nuevo.
      let idTaller = tallerId;
      if (!idTaller && nuevoTaller) idTaller = guardarTaller({ nombre: buscaTaller, telefono: telefonoNuevo });
      // Sin taller no se puede.
      if (!idTaller) return setError('Elige el taller.');
      // Guardamos el coche.
      guardarCoche(
        { tallerId: idTaller, siniestros: leerSiniestros(siniestros), modelo, matricula, taxiDiaLibre: taxi, fechaEntrada: fechaLeida, fechaCita: cita, estado, observaciones, franquicia: fq, franquiciaAceptada: aceptada, franquiciaNoAplica: noAplica, franquiciaCoberturaLunas: aceptada && lunas ? true : undefined },
        id ?? undefined,
      );
      // Si se creó el taller pero falló algo después, al menos queda elegido.
      setTallerId(idTaller);
      // Cerramos.
      onCerrar();
    } catch (e) {
      // Mostramos el motivo.
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  // Cerrar el coche (dos pulsaciones en el mismo botón). Sin motivo es un cierre normal.
  const cerrar = (motivo?: MotivoCierre) => {
    // Primera pulsación: solo ese botón pide confirmación.
    const boton = motivo ?? 'normal';
    if (confirmar !== boton) return setConfirmar(boton);
    // Lo quitamos de la lista.
    const coche = cerrarCoche(id!, motivo);
    onCerrar();
    if (coche) onCerrado(coche, motivo);
  };
  // Texto de un botón de cierre: el suyo o, si espera la segunda pulsación, la pregunta.
  const textoCierre = (boton: 'normal' | MotivoCierre, normal: string) => (confirmar === boton ? '¿Seguro? Pulsa otra vez' : normal);

  // Dibujo.
  return (
    <Ventana
      visible={visible}
      titulo={id ? 'Editar coche' : 'Nuevo coche'}
      onCerrar={onCerrar}
      pie={
        <>
          {/* Las tres formas de mandarlo a «Cerrados», juntas a la izquierda (bajan de línea si no caben). */}
          {id ? (
            <View style={estilos.cierres}>
              <Boton tipo="peligro" texto={textoCierre('normal', 'Cerrar coche')} onPress={() => cerrar()} />
              <Boton texto={textoCierre('devuelto', 'Devolver')} onPress={() => cerrar('devuelto')} />
              <Boton texto={textoCierre('infructuosa', 'Visita infructuosa')} onPress={() => cerrar('infructuosa')} />
            </View>
          ) : null}
          <Boton texto="Cancelar" onPress={onCerrar} />
          <Boton tipo="primario" texto="Guardar" onPress={guardar} />
        </>
      }
    >
      {/* ---------- Nº de siniestro (varios: separados por comas, espacios, "/" o líneas) ---------- */}
      <Campo
        etiqueta="Nº siniestro"
        value={siniestros}
        onChangeText={setSiniestros}
        autoCorrect={false}
        placeholder="26030316, 26032758"
        ayuda="Si el coche tiene varios, sepáralos con comas, espacios o «/»."
      />

      {/* ---------- Taller ---------- */}
      {taller ? (
        <View style={estilos.bloque}>
          <Text style={[estilos.etiqueta, { color: colores.textoSecundario }]}>Taller</Text>
          <View style={[estilos.tallerElegido, { backgroundColor: colores.banda }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colores.texto, fontWeight: '700', fontSize: 15 }}>{taller.nombre}</Text>
              {taller.telefono ? <Text style={{ color: colores.textoSecundario, fontSize: 13 }}>{taller.telefono}</Text> : null}
            </View>
            <Boton pequeno texto="Cambiar" onPress={() => setTallerId('')} />
          </View>
        </View>
      ) : (
        <View style={estilos.bloque}>
          <Campo
            etiqueta={nuevoTaller ? 'Nombre del taller nuevo' : 'Taller (escribe para buscar)'}
            value={buscaTaller}
            onChangeText={(texto) => {
              setBuscaTaller(texto);
              setNuevoTaller(false);
            }}
            autoFocus={!id}
            autoCapitalize="characters"
            onSubmitEditing={() => {
              // Intro elige la primera sugerencia.
              if (!nuevoTaller && sugerencias[0] && buscaTaller) setTallerId(sugerencias[0].id);
            }}
          />
          {nuevoTaller ? (
            <Campo etiqueta="Teléfono del taller nuevo" value={telefonoNuevo} onChangeText={setTelefonoNuevo} keyboardType="phone-pad" autoFocus />
          ) : (
            <View style={[estilos.sugerencias, { borderColor: colores.separador }]}>
              {sugerencias.map((t) => (
                <Pressable
                  key={t.id}
                  accessibilityRole="button"
                  onPress={() => setTallerId(t.id)}
                  style={({ pressed }) => [estilos.sugerencia, { backgroundColor: pressed ? colores.relleno : 'transparent', borderTopColor: colores.separador }]}
                >
                  <Text style={{ color: colores.texto, fontSize: 15 }}>{t.nombre}</Text>
                </Pressable>
              ))}
              {buscaTaller.trim() && !existeExacto ? (
                <Pressable accessibilityRole="button" onPress={() => setNuevoTaller(true)} style={[estilos.sugerencia, { borderTopColor: colores.separador }]}>
                  <Text style={{ color: colores.primario, fontSize: 15, fontWeight: '600' }}>+ Crear taller «{buscaTaller.trim().toUpperCase()}»</Text>
                </Pressable>
              ) : null}
            </View>
          )}
        </View>
      )}

      {/* ---------- Coche ---------- */}
      <View style={estilos.dosColumnas}>
        <Campo etiqueta="Modelo" value={modelo} onChangeText={setModelo} autoCapitalize="characters" autoFocus={!!taller && !id} />
        <Campo
          etiqueta="Matrícula"
          value={matricula}
          onChangeText={setMatricula}
          autoCapitalize="characters"
          autoCorrect={false}
          ayuda={
            repetido
              ? `Ojo: ya está apuntada en ${tallerRepetido?.nombre ?? 'otro taller'} (${repetido.modelo}).`
              : cerradoRepetido
                ? `Esta matrícula está en Cerrados${cerradoRepetido.fechaCierre ? ` (cerrado el ${cerradoRepetido.fechaCierre.split('-').reverse().join('-')})` : ''}.`
                : undefined
          }
          colorAyuda={colores.aviso}
        />
      </View>
      <View style={estilos.bloque}>
        <Campo etiqueta="Fecha de entrada" value={fecha} onChangeText={setFecha} placeholder="dd-mm" ayuda={ayudaFecha} colorAyuda={fechaLeida === null ? colores.grave : undefined} />
        <View style={estilos.chips}>
          <Chip texto="Hoy" activo={fecha === diaRelativo(0)} onPress={() => setFecha(diaRelativo(0))} />
          <Chip texto="Ayer" activo={fecha === diaRelativo(1)} onPress={() => setFecha(diaRelativo(1))} />
          <Chip texto="Sin fecha" activo={fecha.trim() === ''} onPress={() => setFecha('')} />
        </View>
      </View>
      <View style={estilos.bloque}>
        <Text style={[estilos.etiqueta, { color: colores.textoSecundario }]}>Taxi día libre</Text>
        <View style={estilos.chips}>
          {DIAS_SEMANA.map((dia) => (
            <Chip key={dia} texto={dia.slice(0, 3)} activo={taxi === dia} onPress={() => setTaxi(taxi === dia ? '' : dia)} />
          ))}
        </View>
      </View>
      <View style={estilos.dosColumnas}>
        <Campo etiqueta="Fecha cita" value={cita} onChangeText={setCita} ayuda={ayudaCita} placeholder="LUNES 14-12, PEND. ACEPTAR FRANQUICIA…" autoCapitalize="characters" />
        <Campo etiqueta="Estado tras semana" value={estado} onChangeText={setEstado} autoCapitalize="characters" />
      </View>
      {/* ---------- Franquicia (se rellena sola al importar o adjuntar la carátula) ---------- */}
      <View style={estilos.bloque}>
        <Campo etiqueta="Franquicia (€)" value={franquicia} onChangeText={setFranquicia} placeholder="300, sin…" />
        <View style={estilos.chips}>
          <Chip texto="Sin franquicia" activo={/^sin/i.test(franquicia.trim())} onPress={() => setFranquicia(/^sin/i.test(franquicia.trim()) ? '' : 'sin')} />
          <Chip
            texto="Aceptada"
            activo={aceptada}
            onPress={() => {
              // Al desmarcar «Aceptada» se quita también la cobertura de lunas.
              if (aceptada) setLunas(false);
              setAceptada(!aceptada);
            }}
          />
          <Chip texto="No se aplica" activo={noAplica} onPress={() => setNoAplica(!noAplica)} />
        </View>
        {aceptada && lunas ? <Text style={estilos.coberturaLunas}>✓ Franquicia aceptada por cobertura lunas</Text> : null}
      </View>
      <Campo etiqueta="Observaciones" value={observaciones} onChangeText={setObservaciones} multiline />
      {/* ---------- Documentos (rehúse, peritación...). Solo en la web; en un coche nuevo, tras guardarlo. ---------- */}
      <SeccionDocumentos cocheId={id} />
      {error ? <Text style={{ color: colores.grave, fontSize: 14, fontWeight: '600' }}>{error}</Text> : null}
    </Ventana>
  );
}

// Estilos.
const estilos = StyleSheet.create({
  bloque: { gap: ESPACIO.s },
  // Botones de cierre del pie: a la izquierda y, en pantallas estrechas, en varias líneas.
  cierres: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACIO.s, marginRight: 'auto', flexShrink: 1 },
  etiqueta: { fontSize: 13, fontWeight: '500' },
  tallerElegido: { flexDirection: 'row', alignItems: 'center', gap: ESPACIO.s, borderRadius: RADIO.s, padding: ESPACIO.s, paddingLeft: ESPACIO.m },
  sugerencias: { borderWidth: StyleSheet.hairlineWidth, borderRadius: RADIO.s, overflow: 'hidden' },
  sugerencia: { minHeight: 40, justifyContent: 'center', paddingHorizontal: ESPACIO.m, borderTopWidth: StyleSheet.hairlineWidth, marginTop: -StyleSheet.hairlineWidth },
  dosColumnas: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACIO.m },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACIO.xs },
  // Etiqueta verde (texto blanco: se lee en claro y en oscuro).
  coberturaLunas: { alignSelf: 'flex-start', backgroundColor: VERDE_FQ, color: '#FFFFFF', fontSize: 13, fontWeight: '700', borderRadius: RADIO.s, overflow: 'hidden', paddingHorizontal: ESPACIO.s, paddingVertical: ESPACIO.xs },
});
