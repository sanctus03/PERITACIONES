// =============================================================================
// REGISTRAR LAS VERSIONES EN GITHUB (ETIQUETAS Y RELEASES)
// -----------------------------------------------------------------------------
// Lo ejecuta GitHub (ver .github/workflows/versiones.yml) cada vez que cambia
// CHANGELOG.md o app.json en la rama main. Para cada versión del CHANGELOG:
//   - Si ya tiene su Release (vX.Y), solo actualiza el título y las notas si
//     han cambiado en el CHANGELOG (la etiqueta nunca se mueve).
//   - Si no la tiene, crea la etiqueta vX.Y y su Release con sus notas y el
//     enlace para comparar con la anterior. El commit sale del comentario
//     <!-- commit: … --> de su apartado o, si es la versión actual de app.json,
//     del commit que se acaba de fusionar en main.
// Solo la versión de app.json se marca como "la más reciente".
// Nunca borra nada.
// =============================================================================

// Leer archivos.
import { readFileSync } from 'node:fs';
// Ejecutar la herramienta "gh" de GitHub (sin pasar por una consola: nada se interpreta).
import { execFileSync } from 'node:child_process';

// Repositorio ("dueño/nombre") y commit fusionado, que da GitHub.
const REPO = process.env.REPO;
// Commit que se acaba de subir a main.
const COMMIT = process.env.COMMIT;
// Sin repositorio no hay nada que hacer.
if (!REPO || !COMMIT) throw new Error('Faltan REPO o COMMIT');

// Versión corta como la enseña la app: '1.6.0' → '1.6'; '1.6.5' se queda igual.
const versionCorta = (v) => v.replace(/\.0$/, '');
// Versión actual de la app.
const ACTUAL = versionCorta(JSON.parse(readFileSync('app.json', 'utf8')).expo.version);

// Llama a la API de GitHub; devuelve el JSON o null si no existe (404).
function api(ruta, metodo = 'GET', datos) {
  // Argumentos de gh.
  const args = ['api', '-X', metodo, ruta];
  // Con datos, van por la entrada estándar como JSON.
  if (datos) args.push('--input', '-');
  try {
    // Ejecutamos y devolvemos la respuesta.
    const salida = execFileSync('gh', args, { input: datos ? JSON.stringify(datos) : undefined, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
    // Respuesta en JSON (o null si viene vacía).
    return salida ? JSON.parse(salida) : null;
  } catch (error) {
    // "No encontrado" no es un error: es que no existe.
    if (String(error.stderr ?? error.message).includes('404')) return null;
    // Cualquier otro fallo, sí.
    throw error;
  }
}

// Apartados del CHANGELOG separados por líneas "---".
const apartados = readFileSync('CHANGELOG.md', 'utf8').split(/\n---\n/);
// Versiones encontradas, de la más nueva a la más antigua.
const versiones = [];
// Recorremos los apartados.
for (const apartado of apartados) {
  // Cabecera: "## 1.6.5 · Título" (o "## 1.0 – 1.1 · Título").
  const cabecera = apartado.match(/^## (\d+(?:\.\d+)+)(?: – [\d.]+)? · (.+)$/m);
  // Sin cabecera de versión (la introducción), se salta.
  if (!cabecera) continue;
  // Número de versión ("1.0" para "1.0 – 1.1").
  const numero = cabecera[1];
  // Texto completo de la cabecera sin "## ".
  const titulo = cabecera[0].slice(3).trim();
  // Commit indicado en el comentario invisible (si lo hay).
  const commit = apartado.match(/<!-- commit: ([0-9a-f]{40}) -->/)?.[1] ?? null;
  // Notas: lo que hay debajo de la cabecera, sin el comentario.
  const notas = apartado.slice(apartado.indexOf(cabecera[0]) + cabecera[0].length).replace(/<!-- commit: [0-9a-f]{40} -->\n*/, '').trim();
  // Guardamos.
  versiones.push({ numero, titulo, commit, notas });
}

// Pie común de todas las notas.
const PIE = `\n\n---\n\nRegistro completo de todas las versiones: [CHANGELOG.md](https://github.com/${REPO}/blob/main/CHANGELOG.md) · App: <https://sanctus03.github.io/Coches_Para_Cerrar/>`;

// De la más antigua a la más nueva (así las comparaciones encuentran la etiqueta anterior).
for (const version of versiones.reverse()) {
  // Etiqueta.
  const etiqueta = `v${version.numero}`;
  // Título de la Release.
  const nombre = `Coches para cerrar ${version.titulo}`;
  // Notas con el pie.
  const cuerpo = version.notas + PIE;
  // ¿Es la versión actual?
  const esActual = version.numero === ACTUAL;
  // ¿Ya existe su Release?
  const existente = api(`repos/${REPO}/releases/tags/${etiqueta}`);
  // Si existe, solo actualizamos título y notas si han cambiado.
  if (existente) {
    // ¿Algo distinto?
    if (existente.name !== nombre || existente.body !== cuerpo) {
      // Actualizamos (sin tocar la etiqueta).
      api(`repos/${REPO}/releases/${existente.id}`, 'PATCH', { name: nombre, body: cuerpo });
      // Aviso en el registro.
      console.log(`Actualizada ${etiqueta}`);
    } else {
      // Nada que hacer.
      console.log(`Sin cambios ${etiqueta}`);
    }
    // Siguiente versión.
    continue;
  }
  // Commit de la etiqueta: el del comentario o, si es la actual, el recién fusionado.
  const destino = version.commit ?? (esActual ? COMMIT : null);
  // Sin commit conocido no se puede etiquetar: se avisa y se sigue.
  if (!destino) {
    // Aviso visible en GitHub Actions.
    console.log(`::warning::La versión ${version.numero} no tiene commit (añade <!-- commit: … --> en su apartado)`);
    // Siguiente versión.
    continue;
  }
  // Creamos la etiqueta y la Release a la vez.
  api(`repos/${REPO}/releases`, 'POST', {
    tag_name: etiqueta, // Etiqueta.
    target_commitish: destino, // Commit.
    name: nombre, // Título.
    body: cuerpo, // Notas.
    draft: false, // Publicada.
    prerelease: false, // Versión normal.
    make_latest: esActual ? 'true' : 'false', // Solo la actual es "la más reciente".
  });
  // Aviso en el registro.
  console.log(`Creada ${etiqueta} en ${destino}`);
}
