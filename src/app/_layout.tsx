// =============================================================================
// RAÍZ DE LA APP (expo-router)
// -----------------------------------------------------------------------------
// Envuelve todo: zona segura, barra de estado y una sola pantalla sin cabecera.
// Mantiene la pantalla de arranque hasta que los datos guardados se han leído.
// =============================================================================

// Pantalla de arranque.
import * as SplashScreen from 'expo-splash-screen';
// Navegación.
import { Stack } from 'expo-router';
// Barra de estado.
import { StatusBar } from 'expo-status-bar';
// Efectos.
import { useEffect } from 'react';
// Zona segura (muescas y barras del dispositivo).
import { SafeAreaProvider } from 'react-native-safe-area-context';

// Datos y tema.
import { useDatosCargados } from '@/datos/almacen';
import { useTema } from '@/compartido/tema';
// Sincronización por internet (solo si se ha entrado en una cuenta).
import { iniciarSincro } from '@/sincro/control';

// Mantenemos la pantalla de arranque hasta que los datos estén listos (si falla, no pasa nada).
SplashScreen.preventAutoHideAsync().catch(() => {});

// Raíz.
export default function Raiz() {
  // Colores.
  const { colores } = useTema();
  // ¿Datos leídos?
  const cargados = useDatosCargados();

  // Al cargar los datos, quitamos la pantalla de arranque.
  useEffect(() => {
    // Solo cuando están listos.
    if (cargados) SplashScreen.hideAsync().catch(() => {});
  }, [cargados]);

  // La sincronización solo arranca con los datos del dispositivo ya leídos.
  useEffect(() => (cargados ? iniciarSincro() : undefined), [cargados]);

  // Dibujo.
  return (
    <SafeAreaProvider style={{ backgroundColor: colores.fondo }}>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colores.fondo } }} />
    </SafeAreaProvider>
  );
}
