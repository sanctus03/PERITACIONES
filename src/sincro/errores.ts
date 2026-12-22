// =============================================================================
// ERRORES DE SUPABASE EN ESPAÑOL CLARO 
// =============================================================================

// Forma común de los errores (de la cuenta, de la base de datos o de la red).
interface ErrorConDatos {
  message?: string;
  code?: string;
  name?: string;
}

// Texto del error, venga como venga.
function datosDe(error: unknown): ErrorConDatos {
  return typeof error === 'object' && error ? (error as ErrorConDatos) : { message: String(error) };
}

// ¿Es un fallo de conexión? (Entonces no es un error: los cambios quedan pendientes.)
export function esSinConexion(error: unknown): boolean {
  const { message = '', name = '' } = datosDe(error);
  return /failed to fetch|fetch failed|network|load failed|timed? ?out|aborted|AuthRetryableFetchError|TimeoutError|AbortError/i.test(`${name} ${message}`);
}

// Frases conocidas → explicación.
const TRADUCCIONES: [RegExp, string][] = [
  [/invalid login credentials/i, 'Correo o contraseña incorrectos. Si creaste la cuenta en otro equipo, usa exactamente la misma contraseña.'],
  [/email not confirmed/i, 'Falta confirmar el correo: abre el mensaje que te llegó al crear la cuenta (mira también el correo no deseado), pulsa su enlace y vuelve aquí a pulsar «Entrar».'],
  [/already registered|already been registered/i, 'Ya hay una cuenta con ese correo: pulsa Entrar.'],
  [/password should be|weak password/i, 'La contraseña es demasiado corta o sencilla (al menos 6 caracteres).'],
  [/unable to validate email|invalid email|email address .* is invalid/i, 'El correo no parece válido.'],
  [/signups? not allowed|signup is disabled/i, 'Ahora mismo no se permite crear cuentas nuevas.'],
  [/rate limit|too many requests|for security purposes/i, 'Demasiados intentos seguidos: espera unos minutos.'],
  [/invalid api key|no api key/i, 'El servicio de sincronización no ha aceptado la app.'],
  [/PGRST205|42P01|could not find the table|relation .* does not exist/i, 'Falta la tabla en el servicio de sincronización (ver supabase/esquema.sql).'],
  [/42501|row-level security|permission denied/i, 'Sin permiso para guardar en internet (ver supabase/esquema.sql).'],
];

// Mensaje para enseñar.
export function textoError(error: unknown): string {
  if (esSinConexion(error)) return 'Sin conexión con internet.';
  const { message = '', code = '' } = datosDe(error);
  const conocido = TRADUCCIONES.find(([patron]) => patron.test(`${code} ${message}`));
  return conocido ? conocido[1] : message || 'Ha fallado algo al hablar con el servidor.';
}
