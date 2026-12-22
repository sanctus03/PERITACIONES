// =============================================================================
// FORMULARIO DE TALLER (NUEVO O EDITAR)
// -----------------------------------------------------------------------------
// Nombre y teléfono del taller. Al editar, también se puede borrar el taller
// (si tiene coches, se ofrece borrarlo junto con ellos). Borrar pide pulsar
// dos veces y luego se puede deshacer.
// =============================================================================

// Estado y efectos.
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

// Almacén.
import { useAlmacen } from '@/datos/almacen';
import type { Coche, Taller } from '@/datos/tipos';
// Componentes comunes y tema.
import { Boton, Campo, Chip, Ventana } from '@/compartido/componentes';
import { useTema } from '@/compartido/tema';

// Propiedades.
interface Props {
  visible: boolean; // ¿Se ve?
  id: string | null; // Taller que se edita (null = nuevo).
  onCerrar: () => void; // Al cerrar.
  onBorrado: (taller: Taller) => void; // Tras borrar (para ofrecer "Deshacer").
  onBorradoConCoches: (taller: Taller, coches: Coche[]) => void; // Tras borrar el taller y sus coches.
}

// Formulario de taller.
export function FormularioTaller({ visible, id, onCerrar, onBorrado, onBorradoConCoches }: Props) {
  // Colores.
  const { colores } = useTema();
  // Acciones y datos del almacén.
  const talleres = useAlmacen((s) => s.talleres);
  const coches = useAlmacen((s) => s.coches);
  const guardarTaller = useAlmacen((s) => s.guardarTaller);
  const borrarTaller = useAlmacen((s) => s.borrarTaller);
  const borrarTallerConCoches = useAlmacen((s) => s.borrarTallerConCoches);
  // Campos.
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [excedencia, setExcedencia] = useState(false);
  // Mensaje de error.
  const [error, setError] = useState('');
  // ¿Se ha pulsado "Borrar" una vez?
  const [confirmarBorrar, setConfirmarBorrar] = useState(false);
  // ¿Se ha pulsado "Borrar taller y sus coches" una vez?
  const [confirmarTodo, setConfirmarTodo] = useState(false);

  // Al abrir, rellenamos los campos.
  useEffect(() => {
    // Solo al abrir.
    if (!visible) return;
    // Taller que se edita.
    const taller = id ? talleres.find((t) => t.id === id) : undefined;
    // Campos.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- rellenar los campos al abrir es intencionado.
    setNombre(taller?.nombre ?? '');
    setTelefono(taller?.telefono ?? '');
    setExcedencia(taller?.excedencia === true);
    setError('');
    setConfirmarBorrar(false);
    setConfirmarTodo(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al abrir o cambiar de taller.
  }, [visible, id]);

  // Coches del taller.
  const numCoches = id ? coches.filter((c) => c.tallerId === id).length : 0;

  // Guardar.
  const guardar = () => {
    try {
      // Guardamos en el almacén.
      guardarTaller({ nombre, telefono, excedencia }, id ?? undefined);
      // Cerramos.
      onCerrar();
    } catch (e) {
      // Mostramos el motivo.
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  // Borrar (dos pulsaciones).
  const borrar = () => {
    // Primera pulsación: pedimos confirmación.
    if (!confirmarBorrar) return setConfirmarBorrar(true);
    try {
      // Borramos y avisamos.
      const taller = borrarTaller(id!);
      onCerrar();
      onBorrado(taller);
    } catch (e) {
      // Mostramos el motivo (por ejemplo, que tiene coches).
      setError(e instanceof Error ? e.message : String(e));
      setConfirmarBorrar(false);
    }
  };

  // Borrar el taller con todos sus coches (dos pulsaciones).
  const borrarConCoches = () => {
    // Primera pulsación: pedimos confirmación.
    if (!confirmarTodo) return setConfirmarTodo(true);
    try {
      // Borramos y avisamos.
      const { taller, coches: borrados } = borrarTallerConCoches(id!);
      onCerrar();
      onBorradoConCoches(taller, borrados);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setConfirmarTodo(false);
    }
  };

  // Dibujo.
  return (
    <Ventana
      visible={visible}
      titulo={id ? 'Editar taller' : 'Nuevo taller'}
      onCerrar={onCerrar}
      pie={
        <>
          {id && numCoches === 0 ? (
            <Boton tipo="peligro" texto={confirmarBorrar ? '¿Seguro? Pulsa otra vez' : 'Borrar taller'} onPress={borrar} estilo={{ marginRight: 'auto' }} />
          ) : null}
          {id && numCoches > 0 ? (
            <Boton
              tipo="peligro"
              texto={confirmarTodo ? '¿Seguro? Pulsa otra vez' : `Borrar taller y sus ${numCoches} ${numCoches === 1 ? 'coche' : 'coches'}`}
              onPress={borrarConCoches}
              estilo={{ marginRight: 'auto' }}
            />
          ) : null}
          <Boton texto="Cancelar" onPress={onCerrar} />
          <Boton tipo="primario" texto="Guardar" onPress={guardar} />
        </>
      }
    >
      <Campo etiqueta="Nombre" value={nombre} onChangeText={setNombre} autoFocus autoCapitalize="characters" onSubmitEditing={guardar} returnKeyType="next" />
      <Campo etiqueta="Teléfono" value={telefono} onChangeText={setTelefono} keyboardType="phone-pad" onSubmitEditing={guardar} returnKeyType="done" />
      {/* Excedencia: sus coches no cuentan los días ni dan avisos. */}
      <View style={{ alignSelf: 'flex-start' }}>
        <Chip texto={excedencia ? '✓ Excedencia' : 'Excedencia'} activo={excedencia} onPress={() => setExcedencia((v) => !v)} />
      </View>
      <Text style={{ color: colores.textoSecundario, fontSize: 13 }}>No cuenta los días ni da avisos de 1 semana / 14 días / 1 mes para los coches de este taller.</Text>
      {id ? (
        <Text style={{ color: colores.textoSecundario, fontSize: 13 }}>
          {numCoches} {numCoches === 1 ? 'coche' : 'coches'} en este taller.
        </Text>
      ) : null}
      {error ? <Text style={{ color: colores.grave, fontSize: 14, fontWeight: '600' }}>{error}</Text> : null}
    </Ventana>
  );
}
