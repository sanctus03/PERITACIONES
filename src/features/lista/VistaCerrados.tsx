// =============================================================================
// VISTA «CERRADOS» (LA CARPETA DE COCHES CERRADOS)
// -----------------------------------------------------------------------------
// Los coches que se cierran no se pierden: se guardan aquí, del cerrado más
// reciente al más antiguo, por si hace falta recuperarlos. De cada uno se ve lo
// importante (siniestros, modelo, matrícula, taller, fechas y observaciones),
// si no fue un cierre normal, una etiqueta dice el motivo (Devuelto / Visita
// infructuosa); se pueden consultar sus documentos y se puede «Reabrir» (vuelve a la lista) o
// «Borrar definitivamente» (dos pulsaciones; luego sale el aviso «Deshacer»).
// Es de solo consulta: para cambiar algo, primero se reabre.
// =============================================================================

import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { leerFechaEscrita, ordenarCerrados } from '@/datos/calculos';
import { textoMotivoCierre, type Coche, type Taller } from '@/datos/tipos';
import { Boton } from '@/compartido/componentes';
import { ESPACIO, RADIO, useTema } from '@/compartido/tema';
import { BotonesExpediente } from './FilaCoche';

// Fecha AAAA-MM-DD → «dd-mm-aaaa» (vacía si no hay).
function fechaLarga(iso?: string): string {
  return iso ? iso.slice(0, 10).split('-').reverse().join('-') : '';
}

// Fecha de cierre editable en la propia fila. Tocar «Cierre: dd-mm-aaaa» (con el lápiz) lo convierte en un campo:
// Intro o salir del campo guarda, Escape cancela (en web). Acepta dd-mm, dd-mm-aa, dd-mm-aaaa y dd/mm/aaaa;
// si no es una fecha, avisa en rojo y no guarda.
function FechaCierre({ fecha, onGuardar }: { fecha: string; onGuardar: (iso: string) => void }) {
  const { colores } = useTema();
  const [editando, setEditando] = useState(false);
  const [borrador, setBorrador] = useState('');
  const [error, setError] = useState(false);
  // Para no guardar dos veces (Intro y luego la salida del campo) ni guardar al cancelar.
  const terminado = useRef(false);

  const empezar = () => {
    terminado.current = false;
    setBorrador(fechaLarga(fecha));
    setError(false);
    setEditando(true);
  };
  // Termina: con guardar=true se interpreta lo escrito; si no es válido se queda el campo abierto con el aviso.
  const terminar = (guardar: boolean) => {
    if (terminado.current) return;
    if (!guardar) {
      terminado.current = true;
      setEditando(false);
      return;
    }
    const iso = leerFechaEscrita(borrador);
    // Vacío o no entendido: no vale.
    if (!iso) return setError(true);
    terminado.current = true;
    setEditando(false);
    if (iso !== fecha) onGuardar(iso);
  };

  if (editando) {
    return (
      <View style={estilos.fechaEdicion}>
        <Text style={[estilos.pequeno, { color: colores.textoSecundario }]}>Cierre:</Text>
        <TextInput
          accessibilityLabel="Fecha de cierre"
          autoFocus
          value={borrador}
          onChangeText={(t) => { setBorrador(t); setError(false); }}
          onSubmitEditing={() => terminar(true)}
          onBlur={() => terminar(!!leerFechaEscrita(borrador))}
          onKeyPress={(e) => {
            // Escape cancela (solo hay teclado en la web).
            if (Platform.OS === 'web' && e.nativeEvent.key === 'Escape') terminar(false);
          }}
          returnKeyType="done"
          placeholder="dd-mm-aaaa"
          placeholderTextColor={colores.textoSecundario}
          style={[estilos.campoFecha, { color: colores.texto, borderColor: error ? colores.grave : colores.primario, backgroundColor: colores.tarjeta }]}
        />
        {error ? <Text style={[estilos.pequeno, { color: colores.grave }]}>Fecha no válida</Text> : null}
      </View>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Cierre: ${fechaLarga(fecha)}. Tocar para cambiar la fecha`} hitSlop={6} onPress={empezar} style={estilos.fechaVer}>
      <Text style={[estilos.pequeno, { color: colores.textoSecundario }]}>Cierre: {fechaLarga(fecha)}</Text>
      <Ionicons name="pencil-outline" size={12} color={colores.textoSecundario} />
    </Pressable>
  );
}

// Propiedades.
interface Props {
  talleres: Taller[]; // Todos los talleres (para el nombre del taller de cada coche).
  cerrados: Coche[]; // Los coches cerrados.
  busqueda: string; // Texto del buscador.
  onReabrir: (coche: Coche) => void; // Al pulsar «Reabrir».
  onBorrar: (coche: Coche) => void; // Al confirmar «Borrar definitivamente».
  onCambiarFecha: (coche: Coche, fecha: string) => void; // Al guardar una fecha de cierre nueva (AAAA-MM-DD).
  onAbrirDocumentos: (id: string) => void; // Al pulsar el clip de documentos.
}

// Vista «Cerrados».
export function VistaCerrados({ talleres, cerrados, busqueda, onReabrir, onBorrar, onCambiarFecha, onAbrirDocumentos }: Props) {
  const { colores } = useTema();
  // Coche cuyo borrado espera la segunda pulsación.
  const [borrando, setBorrando] = useState<string | null>(null);
  const porId = new Map(talleres.map((t) => [t.id, t]));
  const lista = ordenarCerrados(cerrados, talleres, busqueda);

  // Nada que mostrar.
  if (lista.length === 0) {
    return (
      <View style={estilos.vacioCaja}>
        <Ionicons name={busqueda ? 'search-outline' : 'archive-outline'} size={40} color={colores.textoSecundario} />
        <Text style={[estilos.vacio, { color: colores.textoSecundario }]}>{busqueda ? 'Nada coincide con la búsqueda.' : 'No hay coches cerrados'}</Text>
        {busqueda ? null : <Text style={[estilos.pequeno, { color: colores.textoSecundario }]}>Los coches que cierres aparecerán aquí para poder recuperarlos.</Text>}
      </View>
    );
  }

  return (
    <View style={[estilos.lista, { backgroundColor: colores.tarjeta }]}>
      {lista.map((coche, i) => {
        const taller = porId.get(coche.tallerId);
        const confirmando = borrando === coche.id;
        return (
          <View key={coche.id} style={[estilos.fila, i > 0 && { borderTopColor: colores.separador, borderTopWidth: StyleSheet.hairlineWidth }]}>
            <View style={estilos.cuerpo}>
              {coche.siniestros.length > 0 ? <Text style={[estilos.pequeno, estilos.siniestro, { color: colores.textoSecundario }]}>Siniestro {coche.siniestros.join(' · ')}</Text> : null}
              {/* Carátula y clip, debajo del siniestro (como en la lista). */}
              <BotonesExpediente coche={coche} onPress={() => onAbrirDocumentos(coche.id)} />
              <View style={estilos.linea}>
                <Text style={[estilos.texto, estilos.negrita, { color: colores.texto }]}>{coche.modelo}</Text>
                <Text style={[estilos.texto, estilos.matricula, { color: colores.texto }]}>{coche.matricula}</Text>
              </View>
              <View style={estilos.fechas}>
                <Text style={[estilos.pequeno, { color: colores.textoSecundario }]}>
                  {[taller ? taller.nombre : coche.nombreTaller || '(SIN TALLER)', coche.fechaEntrada ? `Entrada ${fechaLarga(coche.fechaEntrada)}` : 'Sin fecha de entrada'].join(' · ')} ·
                </Text>
                <FechaCierre fecha={coche.fechaCierre ?? ''} onGuardar={(iso) => onCambiarFecha(coche, iso)} />
                {/* Motivo del cierre, solo si no fue un cierre normal. */}
                {coche.motivoCierre ? (
                  <Text style={[estilos.pequeno, estilos.motivo, { color: colores.texto, backgroundColor: colores.avisoSuave, borderColor: colores.aviso }]}>{textoMotivoCierre(coche.motivoCierre)}</Text>
                ) : null}
              </View>
              {coche.observaciones ? <Text style={[estilos.pequeno, { color: colores.textoSecundario, fontSize: 14 }]}>{coche.observaciones}</Text> : null}
            </View>
            <View style={estilos.acciones}>
              <Boton pequeno icono="arrow-undo-outline" texto="Reabrir" etiqueta={`Reabrir ${coche.modelo} ${coche.matricula}`.trim()} onPress={() => onReabrir(coche)} />
              <Boton
                pequeno
                tipo="peligro"
                icono="trash-outline"
                soloIcono={!confirmando}
                texto={confirmando ? '¿Seguro? Pulsa otra vez' : 'Borrar definitivamente'}
                etiqueta={confirmando ? 'Confirmar borrado definitivo' : `Borrar definitivamente ${coche.modelo} ${coche.matricula}`.trim()}
                onPress={() => {
                  if (!confirmando) return setBorrando(coche.id);
                  setBorrando(null);
                  onBorrar(coche);
                }}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

// Estilos.
const estilos = StyleSheet.create({
  lista: { borderRadius: RADIO.m, overflow: 'hidden' },
  fila: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: ESPACIO.s, paddingHorizontal: ESPACIO.m, paddingVertical: ESPACIO.m - 2 },
  cuerpo: { flex: 1, minWidth: 220, gap: 3 },
  linea: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACIO.s, alignItems: 'baseline' },
  fechas: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 4 },
  // Pastilla del motivo: texto del color principal sobre fondo suave (se lee en claro y en oscuro).
  motivo: { fontWeight: '700', borderWidth: 1, borderRadius: RADIO.m, overflow: 'hidden', paddingHorizontal: ESPACIO.s, paddingVertical: 1, marginLeft: ESPACIO.xs },
  fechaVer: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  fechaEdicion: { flexDirection: 'row', alignItems: 'center', gap: ESPACIO.xs },
  campoFecha: { fontSize: 13, borderWidth: 1, borderRadius: RADIO.s, paddingHorizontal: ESPACIO.s, paddingVertical: 2, width: 110 },
  acciones: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: ESPACIO.s },
  texto: { fontSize: 15 },
  pequeno: { fontSize: 12 },
  negrita: { fontWeight: '700' },
  siniestro: { fontWeight: '600', letterSpacing: 0.3 },
  matricula: { fontWeight: '700', letterSpacing: 0.5 },
  vacioCaja: { alignItems: 'center', gap: ESPACIO.s, paddingVertical: ESPACIO.xl * 2, paddingHorizontal: ESPACIO.l },
  vacio: { textAlign: 'center', fontSize: 16, lineHeight: 22 },
});
