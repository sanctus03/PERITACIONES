// =============================================================================
// VISTA «CERRADOS» (LA CARPETA DE COCHES CERRADOS)
// -----------------------------------------------------------------------------
// Los coches que se cierran no se pierden: se guardan aquí, del cerrado más
// reciente al más antiguo, por si hace falta recuperarlos. De cada uno se ve lo
// importante (siniestros, modelo, matrícula, taller, fechas y observaciones),
// se pueden consultar sus documentos y se puede «Reabrir» (vuelve a la lista) o
// «Borrar definitivamente» (dos pulsaciones; luego sale el aviso «Deshacer»).
// Es de solo consulta: para cambiar algo, primero se reabre.
// =============================================================================

import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ordenarCerrados } from '@/datos/calculos';
import type { Coche, Taller } from '@/datos/tipos';
import { Boton } from '@/compartido/componentes';
import { ESPACIO, RADIO, useTema } from '@/compartido/tema';
import { BotonDocumentos } from './FilaCoche';

// Fecha AAAA-MM-DD → «dd-mm-aaaa» (vacía si no hay).
function fechaLarga(iso?: string): string {
  return iso ? iso.slice(0, 10).split('-').reverse().join('-') : '';
}

// Propiedades.
interface Props {
  talleres: Taller[]; // Todos los talleres (para el nombre del taller de cada coche).
  cerrados: Coche[]; // Los coches cerrados.
  busqueda: string; // Texto del buscador.
  onReabrir: (coche: Coche) => void; // Al pulsar «Reabrir».
  onBorrar: (coche: Coche) => void; // Al confirmar «Borrar definitivamente».
  onAbrirDocumentos: (id: string) => void; // Al pulsar el clip de documentos.
}

// Vista «Cerrados».
export function VistaCerrados({ talleres, cerrados, busqueda, onReabrir, onBorrar, onAbrirDocumentos }: Props) {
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
              <View style={estilos.linea}>
                <Text style={[estilos.texto, estilos.negrita, { color: colores.texto }]}>{coche.modelo}</Text>
                <Text style={[estilos.texto, estilos.matricula, { color: colores.texto }]}>{coche.matricula}</Text>
              </View>
              <Text style={[estilos.pequeno, { color: colores.textoSecundario }]}>
                {[
                  taller ? taller.nombre : coche.nombreTaller || '(SIN TALLER)',
                  coche.fechaEntrada ? `Entrada ${fechaLarga(coche.fechaEntrada)}` : 'Sin fecha de entrada',
                  coche.fechaCierre ? `Cerrado ${fechaLarga(coche.fechaCierre)}` : coche.cierreAproximado ? `Cierre: después del ${fechaLarga(coche.cierreAproximado)}` : 'Cierre: sin fecha',
                ].join(' · ')}
              </Text>
              {coche.observaciones ? <Text style={[estilos.pequeno, { color: colores.textoSecundario, fontSize: 14 }]}>{coche.observaciones}</Text> : null}
            </View>
            <View style={estilos.acciones}>
              <BotonDocumentos coche={coche} onPress={() => onAbrirDocumentos(coche.id)} />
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
  acciones: { flexDirection: 'row', alignItems: 'center', gap: ESPACIO.s },
  texto: { fontSize: 15 },
  pequeno: { fontSize: 12 },
  negrita: { fontWeight: '700' },
  siniestro: { fontWeight: '600', letterSpacing: 0.3 },
  matricula: { fontWeight: '700', letterSpacing: 0.5 },
  vacioCaja: { alignItems: 'center', gap: ESPACIO.s, paddingVertical: ESPACIO.xl * 2, paddingHorizontal: ESPACIO.l },
  vacio: { textAlign: 'center', fontSize: 16, lineHeight: 22 },
});
