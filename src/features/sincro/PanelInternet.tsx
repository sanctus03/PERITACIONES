// =============================================================================
// PESTAÑA «INTERNET» DE LA VENTANA DE DATOS
// -----------------------------------------------------------------------------
// Cuenta (correo y contraseña), estado, la pregunta de la primera vez y el botón
// para recuperar la copia de antes de sincronizar. La dirección del servicio va
// escrita en la app (src/sincro/ajustes.ts): aquí no hay que configurar nada.
// =============================================================================

// Estado.
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

// Componentes y tema.
import { Boton, Campo } from '@/compartido/componentes';
import { ESPACIO, RADIO, useTema } from '@/compartido/tema';
// Sincronización.
import { crearCuenta, decidir, entrar, recuperarCopiaPrevia, salir, sincronizarAhora, textoArchivos, textoEstado, useEstadoSincro } from '@/sincro/control';
import { leerCopiaPrevia, type CopiaPrevia } from '@/sincro/copia-previa';

interface Props {
  // Tras recuperar la copia previa (para ofrecer «Deshacer»).
  onRecuperada: (texto: string, deshacer: () => void) => void;
}

export function PanelInternet({ onRecuperada }: Props) {
  const { colores } = useTema();
  const estado = useEstadoSincro();
  const { correo: cuenta, fase } = estado;
  const [correo, setCorreo] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [verContrasena, setVerContrasena] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; error: boolean } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // Copia de antes de sincronizar (se relee cuando cambia el estado, que es cuando puede haberse hecho).
  const [copia, setCopia] = useState<CopiaPrevia | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  useEffect(() => {
    void leerCopiaPrevia().then(setCopia);
  }, [fase, cuenta]);

  // Hace algo enseñando su resultado y sin permitir pulsar dos veces.
  const hacer = async (accion: () => Promise<string | void>) => {
    if (ocupado) return;
    setOcupado(true);
    setAviso(null);
    try {
      const texto = await accion();
      if (texto) setAviso({ texto, error: false });
    } catch (e) {
      setAviso({ texto: e instanceof Error ? e.message : 'No se pudo hacer.', error: true });
    } finally {
      setOcupado(false);
    }
  };

  // Entrar o crear la cuenta: el correo va sin espacios.
  const conCuenta = (accion: (correo: string, contrasena: string) => Promise<string | void>) =>
    hacer(async () => {
      if (!correo.trim() || !contrasena) throw new Error('Escribe el correo y la contraseña.');
      const texto = await accion(correo.trim(), contrasena);
      setContrasena('');
      return texto;
    });

  // Recuperar la copia previa (dos pulsaciones).
  const recuperar = () => {
    if (!copia) return;
    if (!confirmar) return setConfirmar(true);
    setConfirmar(false);
    void hacer(async () => {
      const deshacer = await recuperarCopiaPrevia(copia);
      onRecuperada('Recuperados los datos de antes de sincronizar', deshacer);
      return 'Recuperados. Has salido de la cuenta: lo de internet no se ha tocado.';
    });
  };

  const colorEstado = fase === 'error' ? colores.grave : fase === 'pendiente' || fase === 'preguntar' ? colores.aviso : colores.texto;
  // Cómo van los archivos de los documentos (solo con la cuenta abierta).
  const lineaArchivos = cuenta ? textoArchivos(estado.archivos) : '';
  const diaCopia = copia ? new Date(copia.fecha).toLocaleDateString('es-ES') : '';

  return (
    <View style={estilos.panel}>
      <Text accessibilityLiveRegion="polite" style={[estilos.estado, { color: colorEstado }]}>
        {textoEstado(estado)}
      </Text>
      {lineaArchivos ? (
        <Text accessibilityLiveRegion="polite" style={[estilos.texto, { color: estado.archivos.enCurso ? colores.textoSecundario : colores.aviso }]}>
          {lineaArchivos}
        </Text>
      ) : null}
      {aviso ? <Text style={[estilos.texto, { color: aviso.error ? colores.grave : colores.texto }]}>{aviso.texto}</Text> : null}

      {fase === 'preguntar' ? (
        <View style={[estilos.caja, { backgroundColor: colores.relleno }]}>
          <Text style={[estilos.texto, { color: colores.texto }]}>En este equipo y en internet hay datos distintos. ¿Qué hago?</Text>
          <Boton tipo="primario" texto="Juntar los dos (recomendado)" onPress={() => void decidir('juntar')} />
          <Boton texto="Usar solo los de internet" onPress={() => void decidir('internet')} />
          <Text style={[estilos.pequeno, { color: colores.textoSecundario }]}>Antes de cambiar nada se guarda una copia de lo que hay en este equipo.</Text>
        </View>
      ) : null}

      {cuenta ? (
        <View style={estilos.grupo}>
          <Text style={[estilos.texto, { color: colores.textoSecundario }]}>Has entrado como {cuenta}</Text>
          <Boton tipo="primario" icono="sync-outline" texto="Sincronizar ahora" onPress={() => void sincronizarAhora()} />
          <Boton icono="log-out-outline" texto="Salir" onPress={() => void hacer(salir)} />
        </View>
      ) : (
        <View style={estilos.grupo}>
          {/* Cada campo va en una fila: así su ancho mínimo no se convierte en altura (huecos vacíos). */}
          <View style={estilos.fila}>
            <Campo
              etiqueta="Correo"
              value={correo}
              onChangeText={setCorreo}
              onBlur={() => setCorreo(correo.trim())}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              autoComplete="email"
            />
          </View>
          <View style={estilos.fila}>
            <Campo
              etiqueta="Contraseña"
              value={contrasena}
              onChangeText={setContrasena}
              secureTextEntry={!verContrasena}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="current-password"
              onSubmitEditing={() => void conCuenta(entrar)}
            />
            <Boton
              icono={verContrasena ? 'eye-off-outline' : 'eye-outline'}
              texto={verContrasena ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              soloIcono
              onPress={() => setVerContrasena(!verContrasena)}
            />
          </View>
          <Boton tipo="primario" icono="log-in-outline" texto="Entrar" onPress={() => void conCuenta(entrar)} />
          <Boton icono="person-add-outline" texto="Crear cuenta" onPress={() => void conCuenta(crearCuenta)} />
        </View>
      )}

      {copia ? (
        <View style={estilos.grupo}>
          <Boton
            tipo={confirmar ? 'peligro' : 'secundario'}
            icono="refresh-outline"
            texto={confirmar ? 'Pulsa otra vez para recuperar' : 'Recuperar la copia de antes de sincronizar'}
            onPress={recuperar}
          />
          <Text style={[estilos.pequeno, { color: confirmar ? colores.grave : colores.textoSecundario }]}>
            {confirmar
              ? `Los datos de este equipo se sustituirán por los del ${diaCopia} (coches: ${copia.datos.coches.length}, talleres: ${copia.datos.talleres.length}) y saldrás de la cuenta.`
              : `Copia guardada en este equipo el ${diaCopia}.`}
          </Text>
        </View>
      ) : null}

      <Text style={[estilos.pequeno, { color: colores.textoSecundario }]}>
        Se sincronizan talleres, coches, cerrados y también los archivos de los documentos (guardados de forma privada en tu cuenta: solo se ven entrando con ella).
      </Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  panel: { gap: ESPACIO.m },
  grupo: { gap: ESPACIO.s },
  fila: { flexDirection: 'row', alignItems: 'flex-end', gap: ESPACIO.s },
  caja: { gap: ESPACIO.s, padding: ESPACIO.m, borderRadius: RADIO.m },
  estado: { fontSize: 16, fontWeight: '600' },
  texto: { fontSize: 15, lineHeight: 21 },
  pequeno: { fontSize: 13, lineHeight: 18 },
});
