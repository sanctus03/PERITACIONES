// =============================================================================
// APARTADO «PERITAJE» DEL FORMULARIO DE COCHE
// -----------------------------------------------------------------------------
// Plegado por defecto (la ventana sigue compacta); la cabecera cuenta las piezas
// y las horas. Abierto: una fila por pieza (nombre, zona, horas, pintura L/M/F y
// quitar), «Añadir pieza» (Intro) y el total. No guarda nada: las filas viven en
// el formulario hasta pulsar «Guardar».
// =============================================================================

import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Boton, Chip } from '@/compartido/componentes';
import { ESPACIO, RADIO, useTema } from '@/compartido/tema';
import { anadirPiezas, leerHoras, resumenPeritaje, textoHoras, totalHoras, type PiezaLeida } from '@/datos/peritaje';
import { crearId } from '@/datos/calculos';
import { PINTURAS, type PiezaPeritaje } from '@/datos/tipos';

// Una fila mientras se edita: las horas como se escriben («1,»), no como número.
export interface FilaPieza {
  id: string;
  pieza: string;
  zona: string;
  horas: string;
  pintura?: PiezaPeritaje['pintura'];
}

// Lo guardado → filas.
export function filasDePiezas(piezas: PiezaPeritaje[]): FilaPieza[] {
  return piezas.map((p) => ({ id: p.id, pieza: p.pieza, zona: p.zona ?? '', horas: p.horas === undefined ? '' : textoHoras(p.horas), ...(p.pintura ? { pintura: p.pintura } : null) }));
}

// Filas → lo que se guarda (las horas que no se entiendan quedan fuera: se revisan antes de guardar).
export function piezasDeFilas(filas: FilaPieza[]): PiezaPeritaje[] {
  return filas.map(({ id, pieza, zona, horas, pintura }) => {
    const numero = leerHoras(horas);
    return { id, pieza, ...(zona.trim() ? { zona } : null), ...(typeof numero === 'number' ? { horas: numero } : null), ...(pintura ? { pintura } : null) };
  });
}

// Fila nueva escrita a mano.
export const filaNueva = (pieza: string): FilaPieza => ({ id: crearId('p'), pieza: pieza.trim().toUpperCase(), zona: '', horas: '' });

// Añade a las filas las piezas que no estén (lo escrito no se toca).
export function filasConPiezas(filas: FilaPieza[], piezas: PiezaLeida[]): FilaPieza[] {
  const actuales = piezasDeFilas(filas);
  const nuevas = anadirPiezas(actuales, piezas).slice(actuales.length);
  return nuevas.length ? [...filas, ...filasDePiezas(nuevas)] : filas;
}

interface Props {
  filas: FilaPieza[];
  onCambiar: (filas: FilaPieza[]) => void;
  nueva: string; // Lo escrito en «Añadir pieza» (vive en el formulario: al guardar también cuenta).
  onNueva: (texto: string) => void;
  abierto: boolean;
  onAbrir: (abierto: boolean) => void;
}

// Caja de texto pequeña de una fila.
function Celda({ etiqueta, style, ...resto }: React.ComponentProps<typeof TextInput> & { etiqueta: string }) {
  const { colores } = useTema();
  return (
    <TextInput
      accessibilityLabel={etiqueta}
      placeholderTextColor={colores.textoSecundario}
      autoCorrect={false}
      style={[estilos.celda, { backgroundColor: colores.relleno, color: colores.texto }, style]}
      {...resto}
    />
  );
}

export function SeccionPeritaje({ filas, onCambiar, nueva, onNueva, abierto, onAbrir }: Props) {
  const { colores } = useTema();
  // La fila cuyas horas no se entienden se marca en rojo.
  const [enfocada, setEnfocada] = useState('');
  const cambiar = (id: string, cambios: Partial<FilaPieza>) => onCambiar(filas.map((f) => (f.id === id ? { ...f, ...cambios } : f)));
  const anadir = () => {
    if (!nueva.trim()) return;
    onCambiar([...filas, filaNueva(nueva)]);
    onNueva('');
  };
  const piezas = piezasDeFilas(filas);
  const total = totalHoras(piezas);

  return (
    <View style={estilos.seccion}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: abierto }}
        aria-expanded={abierto}
        onPress={() => onAbrir(!abierto)}
        style={[estilos.cabecera, { backgroundColor: colores.relleno }]}
      >
        <Text style={[estilos.titulo, { color: colores.texto }]}>{resumenPeritaje(piezas)}</Text>
        <Ionicons name={abierto ? 'chevron-up' : 'chevron-down'} size={18} color={colores.textoSecundario} />
      </Pressable>
      {abierto ? (
        <>
          {filas.map((f, i) => {
            const nombre = f.pieza.trim() || `pieza ${i + 1}`;
            const mal = f.id !== enfocada && leerHoras(f.horas) === null;
            return (
              <View key={f.id} style={[estilos.fila, { borderBottomColor: colores.separador }]}>
                <Celda etiqueta={`Pieza ${i + 1}`} value={f.pieza} onChangeText={(pieza) => cambiar(f.id, { pieza })} autoCapitalize="characters" style={estilos.pieza} />
                <Celda etiqueta={`Zona de ${nombre}`} value={f.zona} onChangeText={(zona) => cambiar(f.id, { zona })} placeholder="Zona" style={estilos.zona} />
                <Celda
                  etiqueta={`Horas de ${nombre}`}
                  value={f.horas}
                  onChangeText={(horas) => cambiar(f.id, { horas })}
                  onFocus={() => setEnfocada(f.id)}
                  onBlur={() => setEnfocada('')}
                  placeholder="h"
                  keyboardType="decimal-pad"
                  inputMode="decimal"
                  style={[estilos.horas, mal && { color: colores.grave }]}
                />
                <View style={estilos.pintura}>
                  {PINTURAS.map((p) => (
                    <Chip
                      key={p}
                      compacto
                      texto={p[0].toUpperCase()}
                      etiqueta={`Pintura ${p} de ${nombre}`}
                      activo={f.pintura === p}
                      onPress={() => cambiar(f.id, { pintura: f.pintura === p ? undefined : p })}
                    />
                  ))}
                </View>
                <Boton pequeno soloIcono icono="trash-outline" texto="Quitar" etiqueta={`Quitar ${nombre}`} onPress={() => onCambiar(filas.filter((x) => x.id !== f.id))} />
              </View>
            );
          })}
          <Celda
            etiqueta="Añadir pieza"
            placeholder="Añadir pieza (Intro)"
            value={nueva}
            onChangeText={onNueva}
            onSubmitEditing={anadir}
            // Intro añade y deja el cursor listo para la siguiente.
            blurOnSubmit={false}
            returnKeyType="done"
            autoCapitalize="characters"
          />
          {filas.length ? (
            <Text style={[estilos.total, { color: colores.textoSecundario }]}>
              Total: {textoHoras(total)} h · Pintura L = leve, M = media, F = fuerte
            </Text>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  seccion: { gap: ESPACIO.xs },
  cabecera: { minHeight: 38, borderRadius: RADIO.s, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: ESPACIO.m, gap: ESPACIO.s },
  titulo: { fontSize: 15, fontWeight: '600', flexShrink: 1 },
  // En pantallas estrechas la zona, las horas y la pintura bajan de línea.
  fila: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: ESPACIO.xs, paddingBottom: ESPACIO.xs, borderBottomWidth: StyleSheet.hairlineWidth },
  celda: { minHeight: 36, borderRadius: RADIO.s, paddingHorizontal: ESPACIO.s, fontSize: 16 },
  pieza: { flexGrow: 2, flexShrink: 1, flexBasis: 170, minWidth: 0 },
  zona: { flexGrow: 1, flexShrink: 1, flexBasis: 90, minWidth: 0, fontSize: 14 },
  horas: { width: 48, textAlign: 'center' },
  pintura: { flexDirection: 'row', gap: 2 },
  total: { fontSize: 13 },
});
