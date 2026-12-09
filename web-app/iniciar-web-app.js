// =============================================================================
// ARRANQUE DE LA WEB APP (SE CARGA ANTES QUE LA APP)
// -----------------------------------------------------------------------------
// Este pequeño programa se copia tal cual a la web publicada. Está en un
// archivo aparte (y no dentro de index.html) para que la política de seguridad
// (CSP) pueda prohibir cualquier código escrito dentro de la página: así, si
// alguien consiguiera colar un <script> en la página, el navegador no lo
// ejecutaría.
//
// Hace cuatro cosas:
//   0. Prepara los "tipos de confianza" (Trusted Types, desde la 1.7.5): la
//      política de seguridad (CSP) prohíbe meter HTML o código escrito como
//      texto en la página (innerHTML, document.write, eval...), que es la vía
//      típica de los ataques XSS. Solo se permite cargar código desde archivos
//      de ESTA web (los trozos de la app que se cargan al abrir cada pantalla y
//      el service worker); cualquier otra cosa la rechaza el navegador.
//   1. Impide que otra web meta esta app dentro de un marco (iframe) para
//      engañarte con botones invisibles encima ("clickjacking"): si detecta que
//      está dentro de un marco, no se muestra.
//   2. Instala el service worker (sw.js) para que la app abra rápido y funcione
//      sin conexión.
//   3. Pide al navegador que no borre los datos guardados para liberar espacio.
// =============================================================================

// 0. Tipos de confianza: una única política, "default", que el navegador consulta cada vez que algo intenta
//    cargar código. Solo deja pasar direcciones de esta misma web. No sabe convertir HTML ni código escrito
//    como texto (no tiene createHTML ni createScript), así que esos intentos fallan siempre.
if (window.trustedTypes && window.trustedTypes.createPolicy) {
  // Creamos la política (la CSP solo permite una que se llame "default").
  window.trustedTypes.createPolicy('default', {
    // Dirección de un archivo de código (los trozos de la app, el service worker...).
    createScriptURL: function (direccion) {
      // Dirección completa (las relativas se completan con la de la página).
      var completa = new URL(direccion, document.baseURI);
      // Si es de esta misma web, adelante.
      if (completa.origin === window.location.origin) return completa.href;
      // Si no, se rechaza: la app nunca carga código de otras webs.
      throw new TypeError('Coches para cerrar: código de otra web bloqueado');
    },
  });
}

// 1. Si la página está dentro de un marco de otra web, la ocultamos por completo.
if (window.top !== window.self) {
  // Ocultamos todo el documento (no se puede pulsar lo que no se ve).
  document.documentElement.style.display = 'none';
}

// 2. Si el navegador admite service workers...
if ('serviceWorker' in navigator) {
  // Carpeta de la app, sacada de la dirección de este mismo archivo (por ejemplo "/Coches_Para_Cerrar/").
  var carpeta = new URL('./', document.currentScript.src).pathname;
  // ...cuando la página termine de cargar, instalamos sw.js (si falla, la app sigue funcionando).
  window.addEventListener('load', function () {
    // Registro del service worker para toda la carpeta de la app.
    navigator.serviceWorker.register(carpeta + 'sw.js', { scope: carpeta }).catch(function () {});
  });
}

// 3. Pedimos que los datos guardados se consideren "persistentes" (el navegador no los borrará para liberar espacio).
if (navigator.storage && navigator.storage.persist) {
  // Si el navegador dice que no, no pasa nada.
  navigator.storage.persist().catch(function () {});
}
