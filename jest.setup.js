// Configuración que se ejecuta antes de cada prueba automática (tests).
// En las pruebas no hay un móvil real, así que sustituimos el almacenamiento
// del dispositivo (AsyncStorage) por una versión falsa que guarda en memoria.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
