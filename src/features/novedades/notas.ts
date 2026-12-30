// =============================================================================
// NOTAS DE LAS VERSIONES (lo que cuenta la ventana «Novedades»)
// -----------------------------------------------------------------------------
// Resumen para quien usa la app de lo que trae cada versión, de la MÁS NUEVA a la
// MÁS ANTIGUA. Cada versión nueva añade aquí su entrada AL PRINCIPIO (lo exige
// una prueba de aviso.test.ts). Frases cortas, sin detalles técnicos.
// =============================================================================

// Una versión con sus novedades.
export interface Nota {
  version: string; // «X.Y.Z», como en package.json.
  fecha: string; // Fecha tal y como se lee, p. ej. «29 de diciembre de 2026».
  titulo: string; // De qué va la versión.
  puntos: string[]; // Lo nuevo, una idea por línea.
}

export const NOTAS: Nota[] = [
  {
    version: '2.11.0',
    fecha: '30 de diciembre de 2026',
    titulo: 'Nuevo coche más compacto y peritaje',
    puntos: [
      'La ventana de coche ocupa mucho menos, con la fecha de entrada y la de cita en la misma fila.',
      'En «Peritaje» apuntas las piezas dañadas, con su zona, las horas y la pintura leve, media o fuerte.',
      'La carátula añade sola sus piezas si el coche aún no tiene ninguna; nunca borra lo que hayas puesto.',
    ],
  },
  {
    version: '2.10.0',
    fecha: '29 de diciembre de 2026',
    titulo: 'Documentos en todos tus equipos',
    puntos: [
      'Si has entrado en tu cuenta, las carátulas, rehúses, peritaciones y demás documentos se abren en todos tus equipos, no solo donde se adjuntaron.',
      'Se guardan de forma privada en tu cuenta: solo se ven entrando con ella.',
      'En Datos › Internet se ve si quedan documentos por subir o bajar.',
    ],
  },
  {
    version: '2.9.1',
    fecha: '29 de diciembre de 2026',
    titulo: 'Botones de la fila más ordenados',
    puntos: [
      'La carátula y los documentos (el clip) están ahora debajo del número de siniestro, también en Cerrados.',
      '«FQ» y «Conf. cierre» van en línea, con «Conf. cierre» a la derecha del todo.',
      'En pantallas de menos de 1100 px de ancho la lista se ve en fichas, para que nada se amontone.',
    ],
  },
  {
    version: '2.9.0',
    fecha: '29 de diciembre de 2026',
    titulo: 'Novedades de todas las versiones desde tu último acceso',
    puntos: [
      'La ventana Novedades reúne lo nuevo de todas las versiones desde la última vez que entraste.',
      'Ahora también sale sola en el programa de Windows al actualizarse.',
    ],
  },
  {
    version: '2.8.1',
    fecha: '29 de diciembre de 2026',
    titulo: 'Ver la carátula desde la lista',
    puntos: ['Los coches con carátula tienen un botón «Carátula» en la lista y en Cerrados: la abre sin entrar en el coche.'],
  },
  {
    version: '2.8.0',
    fecha: '29 de diciembre de 2026',
    titulo: 'Carátula en el expediente del coche',
    puntos: [
      'En «Nuevo coche», el botón «Subir carátula» la guarda con el coche y, si es el PDF de la aseguradora, rellena los campos vacíos.',
      'Al importar un PDF de carátulas en Datos, cada coche se queda con las páginas de la suya.',
      'El archivo se guarda en este equipo: por internet se sincroniza la ficha, no el archivo.',
    ],
  },
  {
    version: '2.7.0',
    fecha: '29 de diciembre de 2026',
    titulo: 'Devolver y visita infructuosa',
    puntos: [
      'En «Editar coche» hay dos botones nuevos, «Devolver» y «Visita infructuosa», que mandan el coche a Cerrados apuntando el motivo.',
      'En Cerrados se ve el motivo y se puede buscar por él.',
    ],
  },
  {
    version: '2.6.0',
    fecha: '29 de diciembre de 2026',
    titulo: 'Franquicia aceptada por cobertura de lunas',
    puntos: [
      'Si en la carátula todos los daños son de lunas, la franquicia queda aceptada y la lista lo dice en verde.',
      'No se aplica a la luna del techo ni a los robos.',
    ],
  },
  {
    version: '2.5.1',
    fecha: '28 de diciembre de 2026',
    titulo: 'Talleres nuevos al leer carátulas',
    puntos: ['Al importar una carátula, si el taller no existe se crea uno nuevo: ya no se une a otro de nombre parecido.'],
  },
  {
    version: '2.5.0',
    fecha: '28 de diciembre de 2026',
    titulo: 'Franquicia aceptada y arreglo de las notas rápidas',
    puntos: [
      'El botón «FQ» de cada coche marca la franquicia como aceptada sin entrar en él.',
      'La franquicia se rellena sola al importar una carátula o adjuntar su PDF.',
      'Arreglado: al escribir una nota rápida ya no se abre el expediente.',
    ],
  },
  {
    version: '2.4.0',
    fecha: '22 de diciembre de 2026',
    titulo: 'Tus datos en todos tus equipos',
    puntos: [
      'En Datos › Internet crea una cuenta con tu correo y una contraseña, y entra con ella en todos tus equipos.',
      'Todo se guarda primero en el equipo: sigue funcionando sin conexión.',
      'Antes de la primera subida se hace una copia de seguridad automática.',
      'Los archivos adjuntos no se suben: cada uno se queda en su equipo.',
    ],
  },
];
