// =============================================================================
// LECTOR DE XML MÍNIMO (SIN DOMParser)
// -----------------------------------------------------------------------------
// Los archivos .xlsx y .ods son ZIP con XML dentro. Para leerlos también en las
// pruebas (jest/node, donde no hay DOMParser) y sin librerías, este lector
// recorre el texto con una expresión regular y construye un árbol sencillo.
// No valida nada: es tolerante y solo entiende lo que necesitamos
// (etiquetas, atributos, texto, comentarios y CDATA).
// =============================================================================

// Un elemento del XML.
export interface Nodo {
  n: string; // Nombre de la etiqueta tal cual ("table:table-cell", "c", "si"...).
  a: Record<string, string>; // Atributos ya decodificados.
  h: (Nodo | string)[]; // Hijos: elementos o trozos de texto (ya decodificados).
}

// Decodifica las entidades XML: &amp; &lt; &gt; &quot; &apos; &#65; &#x41;.
export function decodificar(texto: string): string {
  // Sin "&" no hay nada que cambiar (caso más habitual, y más rápido).
  if (!texto.includes('&')) return texto;
  // Sustituimos cada entidad por su carácter.
  return texto.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (entero, clave: string) => {
    // Entidades con nombre.
    if (clave === 'amp') return '&';
    if (clave === 'lt') return '<';
    if (clave === 'gt') return '>';
    if (clave === 'quot') return '"';
    if (clave === 'apos') return "'";
    // Entidades numéricas (decimales o hexadecimales).
    const codigo = clave[1] === 'x' ? parseInt(clave.slice(2), 16) : parseInt(clave.slice(1), 10);
    // Código válido o la entidad sin tocar.
    return Number.isFinite(codigo) && codigo >= 0 && codigo <= 0x10ffff ? String.fromCodePoint(codigo) : entero;
  });
}

// Una pieza del XML: comentario, CDATA, instrucción (<?...?>), DOCTYPE o etiqueta.
const PIEZAS = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<![A-Za-z][^>]*>|<(\/?)([^\s/>]+)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
// Un atributo: nombre="valor" o nombre='valor'.
const ATRIBUTOS = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

// Convierte un texto XML en un árbol. Devuelve un nodo raíz falso con el elemento real dentro.
export function leerXml(xml: string): Nodo {
  // Raíz falsa que contendrá el elemento principal.
  const raiz: Nodo = { n: '', a: {}, h: [] };
  // Pila de elementos abiertos (el último es donde se añade lo siguiente).
  const pila: Nodo[] = [raiz];
  // Dónde acaba la pieza anterior (lo que hay entre piezas es texto).
  let fin = 0;
  // Recorremos todas las piezas.
  PIEZAS.lastIndex = 0;
  for (let pieza = PIEZAS.exec(xml); pieza; pieza = PIEZAS.exec(xml)) {
    // Elemento actual.
    const actual = pila[pila.length - 1];
    // Texto entre la pieza anterior y esta (se ignora el que son solo saltos de línea entre etiquetas).
    if (pieza.index > fin) {
      // Texto suelto, decodificado.
      const suelto = xml.slice(fin, pieza.index);
      // Lo añadimos si no está vacío (el espacio puede importar dentro de <t>, así que no lo recortamos).
      if (suelto !== '') actual.h.push(decodificar(suelto));
    }
    // Nuevo final.
    fin = pieza.index + pieza[0].length;
    // CDATA: texto literal, sin decodificar.
    if (pieza[1] !== undefined) {
      actual.h.push(pieza[1]);
      continue;
    }
    // Comentarios, instrucciones y DOCTYPE no tienen nombre de etiqueta: se ignoran.
    if (pieza[3] === undefined) continue;
    // Etiqueta de cierre: sacamos el elemento de la pila (si coincide; si no, ignoramos el cierre).
    if (pieza[2] === '/') {
      // Solo cerramos si hay algo abierto aparte de la raíz.
      if (pila.length > 1) pila.pop();
      continue;
    }
    // Etiqueta de apertura: leemos sus atributos.
    const atributos: Record<string, string> = {};
    ATRIBUTOS.lastIndex = 0;
    for (let atributo = ATRIBUTOS.exec(pieza[4]); atributo; atributo = ATRIBUTOS.exec(pieza[4])) {
      atributos[atributo[1]] = decodificar(atributo[2] ?? atributo[3] ?? '');
    }
    // Creamos el elemento y lo colgamos del actual.
    const nodo: Nodo = { n: pieza[3], a: atributos, h: [] };
    actual.h.push(nodo);
    // Si no se cierra solo (<a/>), pasa a ser el actual.
    if (pieza[5] !== '/') pila.push(nodo);
  }
  // Devolvemos la raíz falsa.
  return raiz;
}

// Hijos que son elementos (sin los textos).
export function elementos(nodo: Nodo, nombre?: string): Nodo[] {
  // Filtramos los hijos que no son texto (y, si se pide, por nombre).
  return nodo.h.filter((x): x is Nodo => typeof x !== 'string' && (nombre === undefined || x.n === nombre));
}

// Primer hijo con ese nombre.
export function hijo(nodo: Nodo, nombre: string): Nodo | undefined {
  // Buscamos entre los hijos.
  return elementos(nodo, nombre)[0];
}

// Todos los descendientes con ese nombre (en orden de aparición).
export function descendientes(nodo: Nodo, nombre: string, salida: Nodo[] = []): Nodo[] {
  // Recorremos los hijos elemento.
  for (const x of elementos(nodo)) {
    // Si encaja, lo guardamos.
    if (x.n === nombre) salida.push(x);
    // Seguimos hacia dentro.
    descendientes(x, nombre, salida);
  }
  // Resultado.
  return salida;
}

// Todo el texto de un nodo, sin las etiquetas.
export function textoDe(nodo: Nodo): string {
  // Unimos el texto de los hijos.
  return nodo.h.map((x) => (typeof x === 'string' ? x : textoDe(x))).join('');
}
