import { useEffect, useRef, useState } from 'react';
import {
  ahorroSignificativo,
  formatCantidad,
  formatPrecio,
  textoCopiarLista,
  urlSegura,
  type GrupoBandera,
  type MejorCombinacion as MejorCombinacionApi,
} from '../api';
import { copiarAlPortapapeles } from '../lib/portapapeles';
import { useAvisoTemporal } from '../hooks/useAvisoTemporal';
import { AvisoPromos } from './AvisoPromos';
import { IconoAlerta, IconoCheck, IconoCopiar } from './icons';
import { PromoDetalle } from './PromoDetalle';
import { Boton, EnlaceExterno, Insignia, Tarjeta } from './ui';

interface Props {
  combinacion: MejorCombinacionApi;
  /** Bandera de la sucursal recomendada (para el texto de ahorro). */
  banderaRecomendada: string | null;
  descripciones: Map<string, string>;
  /** La comparación incluyó promociones. */
  incluyePromos: boolean;
}

function GrupoDeBandera({ grupo }: { grupo: GrupoBandera }) {
  const [copiada, avisarCopiada] = useAvisoTemporal<boolean>(2500);
  const [textoManual, setTextoManual] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const url = urlSegura(grupo.tienda_online_url);

  // Si el navegador no deja copiar, mostramos el texto ya seleccionado para copiarlo a mano.
  useEffect(() => {
    if (textoManual !== null) area.current?.select();
  }, [textoManual]);

  const copiar = async () => {
    const texto = textoCopiarLista(grupo.items);
    if (await copiarAlPortapapeles(texto)) {
      setTextoManual(null);
      avisarCopiada(true);
    } else {
      setTextoManual(texto);
    }
  };

  return (
    <li>
      <Tarjeta className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 bg-surface-2 px-4 py-3">
          <h3 className="text-base font-bold">{grupo.bandera}</h3>
          <p className="tabular font-bold">
            <span className="mr-1.5 text-xs font-semibold uppercase tracking-wide text-muted">Subtotal</span>
            {formatPrecio(grupo.subtotal)}
          </p>
        </div>

        <ul className="divide-y divide-line px-4">
          {grupo.items.map((it) => (
            <li key={it.ean} className="flex items-start justify-between gap-3 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="break-words">{it.descripcion}</p>
                <p className="tabular text-xs text-muted">
                  {formatCantidad(it.cantidad)} × {formatPrecio(it.precio_usado)}
                  {it.es_promo && (
                    <Insignia tono="promo" className="ml-1.5">
                      Promo
                    </Insignia>
                  )}
                </p>
                {it.es_promo && <PromoDetalle desc={it.promo_desc} hasta={it.promo_hasta} />}
              </div>
              <p className="tabular shrink-0 font-semibold">{formatPrecio(it.subtotal)}</p>
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap items-center gap-2 border-t border-line p-3">
          <Boton variante={copiada ? 'primario' : 'secundario'} tamano="sm" onClick={copiar}>
            {copiada ? <IconoCheck width={16} height={16} /> : <IconoCopiar width={16} height={16} />}
            {copiada ? '¡Lista copiada!' : 'Copiar lista'}
          </Boton>
          {url ? (
            <EnlaceExterno href={url} variante="secundario" tamano="sm">
              Ir a la tienda online
            </EnlaceExterno>
          ) : (
            <span className="text-xs text-muted">Sin tienda online cargada</span>
          )}
          <span role="status" className="sr-only">
            {copiada ? `Lista de ${grupo.bandera} copiada al portapapeles` : ''}
          </span>
        </div>

        {textoManual !== null && (
          <div className="border-t border-line p-3">
            <label htmlFor={`manual-${grupo.bandera}`} className="mb-1 block text-xs font-semibold text-danger-fg">
              No pudimos copiarla solos. Copiá este texto a mano:
            </label>
            <textarea
              id={`manual-${grupo.bandera}`}
              ref={area}
              readOnly
              rows={Math.min(8, grupo.items.length + 1)}
              value={textoManual}
              className="w-full rounded-xl border border-line bg-surface p-2 font-mono text-sm"
            />
          </div>
        )}
      </Tarjeta>
    </li>
  );
}

/** «Mejor combinación»: cada producto en la bandera más barata, agrupado por bandera. */
export function MejorCombinacion({ combinacion, banderaRecomendada, descripciones, incluyePromos }: Props) {
  const ahorro = ahorroSignificativo(combinacion.ahorro_vs_recomendada);
  const todosLosItems = combinacion.por_bandera.flatMap((g) => g.items);

  return (
    <section aria-labelledby="titulo-combinacion" className="space-y-3">
      <div>
        <h2 id="titulo-combinacion" className="text-lg font-bold">
          Mejor combinación
        </h2>
        <p className="text-sm text-muted">
          Comprando cada producto en la cadena donde sale más barato. Copiá la lista de cada una y pegala en su tienda
          online.
        </p>
      </div>

      <Tarjeta className="flex flex-wrap items-end justify-between gap-3 border-brand/50 bg-brand-soft p-4 text-brand-soft-fg">
        <div>
          <p className="text-sm font-semibold">Total de la combinación</p>
          <p className="tabular text-3xl font-extrabold leading-none text-fg">{formatPrecio(combinacion.total)}</p>
        </div>
        {ahorro !== null && (
          <span className="mt-2 inline-block max-w-full rounded-2xl bg-brand px-3 py-1 text-sm font-semibold text-brand-fg">
            Ahorrás {formatPrecio(ahorro)} más
            {banderaRecomendada ? ` que comprando todo en ${banderaRecomendada}` : ' que en la sucursal recomendada'}
          </span>
        )}
      </Tarjeta>

      {incluyePromos && <AvisoPromos items={todosLosItems} />}

      <ul className="space-y-3">
        {combinacion.por_bandera.map((g) => (
          <GrupoDeBandera key={g.bandera} grupo={g} />
        ))}
      </ul>

      {combinacion.items_faltantes.length > 0 && (
        <p className="flex items-start gap-2 rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn-fg">
          <IconoAlerta className="mt-0.5 shrink-0" width={18} height={18} />
          <span>
            Ningún súper tiene precio para:{' '}
            {combinacion.items_faltantes.map((ean) => descripciones.get(ean) ?? `EAN ${ean}`).join(', ')}.
          </span>
        </p>
      )}
    </section>
  );
}
