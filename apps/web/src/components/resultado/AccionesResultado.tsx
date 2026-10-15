import { useState } from 'react';
import { resumenParaCompartir, type CompararResponse } from '../../api';
import { useAvisoTemporal } from '../../hooks/useAvisoTemporal';
import { copiarAlPortapapeles } from '../../lib/portapapeles';
import { IconoCheck, IconoCopiar } from '../icons';
import { Boton } from '../ui';

/** «Compartir» el resultado: Web Share API y, si no está o falla, copia el texto. */
export function BotonCompartir({ respuesta }: { respuesta: CompararResponse }) {
  const [aviso, mostrar] = useAvisoTemporal<string>(3000);
  const [ocupado, setOcupado] = useState(false);
  const resumen = resumenParaCompartir(respuesta);
  if (!resumen) return null;

  const compartir = async () => {
    setOcupado(true);
    try {
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ title: resumen.titulo, text: resumen.texto });
          return;
        } catch (e) {
          if (e instanceof DOMException && e.name === 'AbortError') return; // la persona canceló
        }
      }
      mostrar(
        (await copiarAlPortapapeles(resumen.texto))
          ? 'Copiamos el resumen para que lo pegues.'
          : 'No pudimos copiar el resumen.',
      );
    } finally {
      setOcupado(false);
    }
  };

  return (
    <>
      <Boton variante="secundario" onClick={() => void compartir()} disabled={ocupado} className="w-full sm:w-auto">
        {aviso ? <IconoCheck width={18} height={18} /> : <IconoCopiar width={18} height={18} />}
        {aviso ? 'Resumen copiado' : 'Compartir'}
      </Boton>
      <span role="status" className="sr-only">
        {aviso ?? ''}
      </span>
    </>
  );
}

/** Enlace «Cómo llegar» a Google Maps, solo si la sucursal tiene coordenadas. */
export function urlComoLlegar(lat: number | null | undefined, lng: number | null | undefined): string | null {
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}
