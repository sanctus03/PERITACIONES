// =============================================================================
// CONFIGURACIÓN DINÁMICA DE EXPO
// -----------------------------------------------------------------------------
// Toda la configuración está en app.json. Este archivo solo cambia una cosa al
// publicar en GitHub: la carpeta de la web (experiments.baseUrl). GitHub Pages
// publica la app en https://sanctus03.github.io/<nombre-del-repositorio>/, así
// que el flujo de publicación pasa ese nombre en CARPETA_WEB. Si el repositorio
// cambia de nombre, la web se adapta sola sin tocar nada aquí.
// En el ordenador (sin CARPETA_WEB) se usa la carpeta de app.json.
// =============================================================================

// Expo llama a esta función con la configuración de app.json y usa la que devolvemos.
module.exports = ({ config }) => ({
  ...config, // Todo lo de app.json, igual.
  experiments: {
    ...config.experiments, // El resto de opciones experimentales, igual.
    baseUrl: process.env.CARPETA_WEB || config.experiments?.baseUrl, // Carpeta de la web: la del flujo de GitHub o la de app.json.
  },
});
