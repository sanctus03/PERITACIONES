// =============================================================================
// VENTANA «DOCUMENTOS» (desde la lista)
// -----------------------------------------------------------------------------
// Muestra los documentos de un coche y deja adjuntar más sin abrir su formulario.
// =============================================================================

import { useAlmacen } from '@/datos/almacen';
import { Boton, Ventana } from '@/compartido/componentes';
import { SeccionDocumentos } from './SeccionDocumentos';

interface Props {
  id: string | null; // Coche (null = ventana cerrada).
  onCerrar: () => void;
}

export function VentanaDocumentos({ id, onCerrar }: Props) {
  const coche = useAlmacen((s) => s.coches.find((c) => c.id === id) ?? s.cerrados.find((c) => c.id === id));
  // Un coche cerrado solo se puede consultar (abrir y descargar sus documentos).
  const soloLectura = useAlmacen((s) => !s.coches.some((c) => c.id === id));
  return (
    <Ventana visible={!!id && !!coche} titulo={coche ? `Documentos · ${`${coche.modelo} ${coche.matricula}`.trim()}` : 'Documentos'} onCerrar={onCerrar} pie={<Boton texto="Cerrar" onPress={onCerrar} />}>
      <SeccionDocumentos cocheId={id} soloLectura={soloLectura} />
    </Ventana>
  );
}
