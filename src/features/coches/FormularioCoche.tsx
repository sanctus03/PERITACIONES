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
//   - En un coche nuevo, «Subir carátula» deja el archivo preparado para su
//     expediente y, si es un PDF legible, rellena los campos vacíos (y el peritaje).
//   - «Peritaje» (plegado): las piezas dañadas para la valoración.
//   - Compacto: los campos cortos van de dos en dos (en pantallas estrechas, uno debajo de otro).
//   - "Cerrar coche" lo quita de la lista (dos pulsaciones y se puede deshacer).
//     "Devolver" y "Visita infructuosa" hacen lo mismo, pero en «Cerrados»
//     queda apuntado ese motivo.
// =============================================================================

// Estado y efectos.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

// Almacén y cálculos.
import { useAlmacen } from '@/datos/almacen';
import { buscarMatriculaRepetida, compararTexto, diasDesdeEntrada, fechaCorta, fechaIso, hoy, leerFechaCita, leerFechaEscrita, leerSiniestros, normalizar, textoDias, textoDiasBase, textoSiniestros } from '@/datos/calculos';
import { DIAS_SEMANA, type Coche, type MotivoCierre } from '@/datos/tipos';
import { leerImporte } from '@/datos/franquicia';
// Carátula que se sube al crear el coche (archivo y lectura del PDF).
import { almacenBlobs, crearIdDocumento, elegirArchivos, pedirAlmacenamientoPersistente, puedeAdjuntar, TAMANO_MAXIMO_DOCUMENTO, textoTamano } from '@/datos/documentos';
import { rellenarDesdeCaratula, type CamposCaratula } from '@/features/importar/caratulasDocumento';
import { franquiciaDeLineas, piezasDeLineas } from '@/features/importar/franquiciaPdf';
import { esCaratula, interpretarCaratulas, lineasDeTexto } from '@/features/importar/interpretarCaratula';
import { leerPdfBytes } from '@/features/importar/leerPdf';
// Componentes comunes y tema.
import { Boton, Campo, Chip, Ventana } from '@/compartido/componentes';
import { filaNueva, filasConPiezas, filasDePiezas, piezasDeFilas, SeccionPeritaje, type FilaPieza } from './SeccionPeritaje';
import { leerHoras } from '@/datos/peritaje';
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

// Líneas de texto de un PDF, o null si no es un PDF o no se puede leer (escaneado, con clave...).
async function lineasDelPdf(archivo: File): Promise<string[] | null> {
  if (archivo.type !== 'application/pdf' && !/\.pdf$/i.test(archivo.name)) return null;
  try {
    return lineasDeTexto(await leerPdfBytes(new Uint8Array(await archivo.arrayBuffer())));
  } catch {
    return null;
  }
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
  const anadirDocumento = useAlmacen((s) => s.anadirDocumento);
  const aplicarFranquicia = useAlmacen((s) => s.aplicarFranquicia);
  const anadirPiezasPeritaje = useAlmacen((s) => s.anadirPiezasPeritaje);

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
  // Peritaje: filas en edición, lo escrito en «Añadir pieza» y si el apartado está desplegado.
  const [filas, setFilas] = useState<FilaPieza[]>([]);
  const [piezaNueva, setPiezaNueva] = useState('');
  const [verPeritaje, setVerPeritaje] = useState(false);
  // El peritaje guardado la última vez que se miró (para saber si ha cambiado mientras se edita).
  const peritajeVisto = useRef('[]');
  // ¿Ya se ha leído la carátula elegida? (si se guarda antes, las piezas se añaden al guardar).
  const caratulaLeida = useRef(false);
  // Error y confirmación de cerrar: qué botón espera la segunda pulsación (null = ninguno).
  const [error, setError] = useState('');
  const [confirmar, setConfirmar] = useState<'normal' | MotivoCierre | null>(null);
  // Carátula pendiente de guardar (solo en un coche nuevo), con las líneas de su PDF, y qué se ha rellenado con ella.
  const [caratula, setCaratula] = useState<{ archivo: File; lineas: Promise<string[] | null> } | null>(null);
  const [rellenado, setRellenado] = useState('');
  // Turno de lectura: al abrir, quitar o cambiar de archivo, lo que aún se estaba leyendo ya no cuenta.
  const turno = useRef(0);
  // ¿Se está guardando? (para no crear el coche dos veces).
  const guardando = useRef(false);
  // Lo escrito ahora mismo, para mirarlo cuando termine de leerse el PDF.
  const campos = useRef<CamposCaratula>({ matricula: '', modelo: '', siniestros: '', fecha: '', tallerId: '', buscaTaller: '' });
  useEffect(() => {
    campos.current = { matricula, modelo, siniestros, fecha, tallerId, buscaTaller, peritaje: piezasDeFilas(filas) };
  });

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
    setCaratula(null);
    setRellenado('');
    setFilas(filasDePiezas(coche?.peritaje ?? []));
    setPiezaNueva('');
    setVerPeritaje(false);
    peritajeVisto.current = JSON.stringify(coche?.peritaje ?? []);
    caratulaLeida.current = false;
    turno.current++;
    guardando.current = false;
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

  // El peritaje también puede cambiar mientras tanto (carátula adjuntada desde aquí o sincronización).
  // Si no se había tocado, se copia lo guardado; si se estaba editando, solo se suman las piezas nuevas.
  const peritajeGuardado = JSON.stringify(actual?.peritaje ?? []);
  useEffect(() => {
    const anterior = peritajeVisto.current;
    if (!visible || anterior === peritajeGuardado) return;
    peritajeVisto.current = peritajeGuardado;
    const antes = JSON.stringify(filasDePiezas(JSON.parse(anterior)));
    const guardadas = JSON.parse(peritajeGuardado);
    setFilas((mias) => (JSON.stringify(mias) === antes ? filasDePiezas(guardadas) : filasConPiezas(mias, guardadas)));
  }, [visible, peritajeGuardado]);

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

  // Elige la carátula del coche nuevo y, si es un PDF de carátula legible, rellena lo que esté vacío.
  const subirCaratula = async () => {
    const [archivo] = await elegirArchivos({ varios: false, acepta: 'application/pdf,image/*' });
    if (!archivo) return;
    setError('');
    if (archivo.size > TAMANO_MAXIMO_DOCUMENTO) return setError(`La carátula pasa de ${textoTamano(TAMANO_MAXIMO_DOCUMENTO)}.`);
    const miTurno = ++turno.current;
    const lineas = lineasDelPdf(archivo);
    setCaratula({ archivo, lineas });
    setRellenado('');
    caratulaLeida.current = false;
    const leidas = await lineas;
    if (miTurno !== turno.current || !leidas || !esCaratula(leidas)) return;
    // La fecha de hoy que se pone sola al abrir cuenta como vacía.
    caratulaLeida.current = true;
    const { cambios, texto } = rellenarDesdeCaratula(campos.current, interpretarCaratulas(leidas, hoy()), talleres, diaRelativo(0));
    if (cambios.matricula !== undefined) setMatricula(cambios.matricula);
    if (cambios.modelo !== undefined) setModelo(cambios.modelo);
    if (cambios.siniestros !== undefined) setSiniestros(cambios.siniestros);
    if (cambios.fecha !== undefined) setFecha(cambios.fecha);
    if (cambios.tallerId !== undefined) setTallerId(cambios.tallerId);
    if (cambios.buscaTaller !== undefined) {
      // Taller que aún no existe: queda preparado como taller nuevo (se crea al guardar).
      setBuscaTaller(cambios.buscaTaller);
      setNuevoTaller(true);
    }
    if (cambios.telefonoTaller !== undefined) setTelefonoNuevo(cambios.telefonoTaller);
    if (cambios.peritaje) setFilas(filasDePiezas(cambios.peritaje));
    setRellenado(texto);
  };

  // Quita la carátula pendiente (lo ya rellenado se queda).
  const quitarCaratula = () => {
    turno.current++;
    setCaratula(null);
    setRellenado('');
  };

  // Guardar.
  const guardar = async () => {
    if (guardando.current) return;
    // La fecha debe entenderse.
    if (fechaLeida === null) return setError('Revisa la fecha de entrada.');
    // Franquicia: vacío, «sin» o un importe.
    const fqTexto = franquicia.trim();
    const fq = !fqTexto ? undefined : /^sin/i.test(fqTexto) ? ('sin' as const) : leerImporte(fqTexto);
    if (fq === null) return setError('Revisa la franquicia: un importe (300), «sin» o nada.');
    // Peritaje: las horas deben entenderse. Lo que quede escrito en «Añadir pieza» también cuenta.
    const mala = filas.find((f) => leerHoras(f.horas) === null);
    if (mala) {
      setVerPeritaje(true);
      return setError(`Revisa las horas de «${mala.pieza || 'una pieza'}»: un número como 2 o 1,5.`);
    }
    const peritaje = piezasDeFilas(piezaNueva.trim() ? [...filas, filaNueva(piezaNueva)] : filas);
    const leidaAlPulsar = caratulaLeida.current;
    // El archivo de la carátula se guarda antes que el coche: si no cabe, no se crea un coche a medias.
    const almacen = caratula ? almacenBlobs() : null;
    const idDocumento = crearIdDocumento();
    let lineas: string[] | null = null;
    if (caratula && almacen) {
      guardando.current = true;
      const miTurno = turno.current;
      try {
        await almacen.guardar(idDocumento, caratula.archivo);
        lineas = await caratula.lineas;
      } catch (e) {
        guardando.current = false;
        return setError(`No se pudo guardar la carátula${e instanceof Error && e.message ? `: ${e.message}` : ''}. Quítala para guardar el coche sin ella.`);
      }
      guardando.current = false;
      // Se ha cancelado o quitado mientras tanto: no se guarda nada.
      if (miTurno !== turno.current) return void almacen.borrar(idDocumento).catch(() => {});
    }
    // El archivo ya guardado sobra si al final el coche no se crea.
    const descartar = () => void almacen?.borrar(idDocumento).catch(() => {});
    try {
      // Taller: el elegido o uno nuevo.
      let idTaller = tallerId;
      if (!idTaller && nuevoTaller) idTaller = guardarTaller({ nombre: buscaTaller, telefono: telefonoNuevo });
      // Sin taller no se puede.
      if (!idTaller) {
        descartar();
        return setError('Elige el taller.');
      }
      // Guardamos el coche.
      const idCoche = guardarCoche(
        { tallerId: idTaller, siniestros: leerSiniestros(siniestros), modelo, matricula, taxiDiaLibre: taxi, fechaEntrada: fechaLeida, fechaCita: cita, estado, observaciones, franquicia: fq, franquiciaAceptada: aceptada, franquiciaNoAplica: noAplica, franquiciaCoberturaLunas: aceptada && lunas ? true : undefined, peritaje },
        id ?? undefined,
      );
      // La carátula, a su expediente, y la franquicia que diga.
      if (caratula && almacen) {
        const { archivo } = caratula;
        // Con su siniestro (el primero), para que una importación posterior del mismo PDF la sustituya y no la duplique.
        const siniestro = leerSiniestros(siniestros)[0];
        anadirDocumento(idCoche, { id: idDocumento, tipo: 'caratula', nombre: archivo.name, mime: archivo.type, tamano: archivo.size, fecha: new Date().toISOString(), ...(siniestro ? { siniestro } : null) });
        pedirAlmacenamientoPersistente();
        const nuevo = useAlmacen.getState().coches.find((c) => c.id === idCoche);
        const lectura = lineas && nuevo ? franquiciaDeLineas(lineas, nuevo) : null;
        if (lectura) aplicarFranquicia(idCoche, lectura);
        // Se ha guardado antes de terminar de leer el PDF: las piezas se añaden ahora.
        if (!leidaAlPulsar && !peritaje.length && lineas && nuevo) anadirPiezasPeritaje(idCoche, piezasDeLineas(lineas, nuevo));
        setCaratula(null);
      }
      // Si se creó el taller pero falló algo después, al menos queda elegido.
      setTallerId(idTaller);
      // Cerramos.
      onCerrar();
    } catch (e) {
      descartar();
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
          <Boton
            texto="Cancelar"
            onPress={() => {
              // Si se estaba guardando la carátula, ya no se crea el coche.
              turno.current++;
              onCerrar();
            }}
          />
          <Boton tipo="primario" texto="Guardar" onPress={guardar} />
        </>
      }
    >
      {/* ---------- Carátula (solo en un coche nuevo y donde se pueden adjuntar archivos) ---------- */}
      {!id && puedeAdjuntar() ? (
        <View style={estilos.bloque}>
          <View style={estilos.caratula}>
            <Boton pequeno icono="add" texto={caratula ? 'Cambiar carátula' : 'Subir carátula'} onPress={subirCaratula} />
            {caratula ? (
              <>
                <Text numberOfLines={2} style={[estilos.nombreCaratula, { color: colores.texto }]}>
                  {caratula.archivo.name}
                </Text>
                <Boton pequeno soloIcono icono="trash-outline" etiqueta={`Quitar ${caratula.archivo.name}`} texto="Quitar" onPress={quitarCaratula} />
              </>
            ) : null}
          </View>
          {rellenado ? (
            <Text style={[estilos.rellenado, { color: colores.primario }]} accessibilityLiveRegion="polite">
              {rellenado}
            </Text>
          ) : null}
        </View>
      ) : null}

      {/* ---------- Nº de siniestro (varios: separados por comas, espacios, "/" o líneas) ---------- */}
      <Campo compacto etiqueta="Nº siniestro" value={siniestros} onChangeText={setSiniestros} autoCorrect={false} placeholder="26030316, 26032758 (varios, con comas)" />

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
            compacto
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
            <Campo compacto etiqueta="Teléfono del taller nuevo" value={telefonoNuevo} onChangeText={setTelefonoNuevo} keyboardType="phone-pad" autoFocus />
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
        <View style={estilos.columna}>
          <Campo compacto etiqueta="Modelo" value={modelo} onChangeText={setModelo} autoCapitalize="characters" autoFocus={!!taller && !id} />
        </View>
        <View style={estilos.columna}>
          <Campo
            compacto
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
      </View>
      {/* ---------- Fechas, en la misma fila ---------- */}
      <View style={estilos.dosColumnas}>
        <View style={estilos.columna}>
          <Campo compacto etiqueta="Fecha de entrada" value={fecha} onChangeText={setFecha} placeholder="dd-mm" ayuda={ayudaFecha} colorAyuda={fechaLeida === null ? colores.grave : undefined} />
          <View style={estilos.chips}>
            <Chip compacto texto="Hoy" activo={fecha === diaRelativo(0)} onPress={() => setFecha(diaRelativo(0))} />
            <Chip compacto texto="Ayer" activo={fecha === diaRelativo(1)} onPress={() => setFecha(diaRelativo(1))} />
            <Chip compacto texto="Sin fecha" activo={fecha.trim() === ''} onPress={() => setFecha('')} />
          </View>
        </View>
        <View style={estilos.columna}>
          <Campo compacto etiqueta="Fecha cita" value={cita} onChangeText={setCita} ayuda={ayudaCita} placeholder="LUNES 14-12, PEND. ACEPTAR…" autoCapitalize="characters" />
        </View>
      </View>
      <View style={estilos.junto}>
        <Text style={[estilos.etiqueta, { color: colores.textoSecundario }]}>Taxi día libre</Text>
        <View style={estilos.chips}>
          {DIAS_SEMANA.map((dia) => (
            <Chip compacto key={dia} texto={dia.slice(0, 3)} activo={taxi === dia} onPress={() => setTaxi(taxi === dia ? '' : dia)} />
          ))}
        </View>
      </View>
      {/* ---------- Estado y franquicia (la franquicia se rellena sola con la carátula) ---------- */}
      <View style={estilos.junto}>
        <View style={estilos.dosColumnas}>
          <View style={estilos.columna}>
            <Campo compacto etiqueta="Estado tras semana" value={estado} onChangeText={setEstado} autoCapitalize="characters" />
          </View>
          <View style={estilos.columna}>
            <Campo compacto etiqueta="Franquicia (€)" value={franquicia} onChangeText={setFranquicia} placeholder="300, sin…" />
          </View>
        </View>
        <View style={estilos.chips}>
          <Chip compacto texto="Sin franquicia" activo={/^sin/i.test(franquicia.trim())} onPress={() => setFranquicia(/^sin/i.test(franquicia.trim()) ? '' : 'sin')} />
          <Chip
            compacto
            texto="Aceptada"
            activo={aceptada}
            onPress={() => {
              // Al desmarcar «Aceptada» se quita también la cobertura de lunas.
              if (aceptada) setLunas(false);
              setAceptada(!aceptada);
            }}
          />
          <Chip compacto texto="No se aplica" activo={noAplica} onPress={() => setNoAplica(!noAplica)} />
        </View>
        {aceptada && lunas ? <Text style={estilos.coberturaLunas}>✓ Franquicia aceptada por cobertura lunas</Text> : null}
      </View>
      <Campo compacto etiqueta="Observaciones" value={observaciones} onChangeText={setObservaciones} multiline />
      {/* ---------- Peritaje (piezas dañadas) ---------- */}
      <SeccionPeritaje filas={filas} onCambiar={setFilas} nueva={piezaNueva} onNueva={setPiezaNueva} abierto={verPeritaje} onAbrir={setVerPeritaje} />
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
  caratula: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: ESPACIO.s },
  nombreCaratula: { flex: 1, minWidth: 0, fontSize: 14 },
  rellenado: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  tallerElegido: { flexDirection: 'row', alignItems: 'center', gap: ESPACIO.s, borderRadius: RADIO.s, padding: ESPACIO.s, paddingLeft: ESPACIO.m },
  sugerencias: { borderWidth: StyleSheet.hairlineWidth, borderRadius: RADIO.s, overflow: 'hidden' },
  sugerencia: { minHeight: 40, justifyContent: 'center', paddingHorizontal: ESPACIO.m, borderTopWidth: StyleSheet.hairlineWidth, marginTop: -StyleSheet.hairlineWidth },
  // Dos campos en la misma fila; si no caben (pantalla estrecha), uno debajo del otro.
  dosColumnas: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACIO.m },
  columna: { flexGrow: 1, flexShrink: 1, flexBasis: 200, gap: ESPACIO.xs },
  junto: { gap: ESPACIO.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACIO.xs },
  // Etiqueta verde (texto blanco: se lee en claro y en oscuro).
  coberturaLunas: { alignSelf: 'flex-start', backgroundColor: VERDE_FQ, color: '#FFFFFF', fontSize: 13, fontWeight: '700', borderRadius: RADIO.s, overflow: 'hidden', paddingHorizontal: ESPACIO.s, paddingVertical: ESPACIO.xs },
});
