import { useId, useState } from 'react';
import {
  agruparPorCadena,
  formatCantidad,
  formatPrecio,
  totalProductosSucursal,
  ubicacionSucursal,
  urlSegura,
  type ResultadoSucursal,
} from '../api';
import { IconoChevron } from './icons';
import { PromoDetalle } from './PromoDetalle';
import { AvatarCadena } from './resultado/AvatarCadena';
import { cx, EnlaceExterno, Insignia, Tarjeta } from './ui';

interface Props {
  ranking: ResultadoSucursal[];
  recomendadaId: string | null;
  descripciones: Map<string, string>;
}

function FilaSucursal({
  resultado,
  recomendada,
  descripciones,
}: {
  resultado: ResultadoSucursal;
  recomendada: boolean;
  descripciones: Map<string, string>;
}) {
  const [abierta, setAbierta] = useState(false);
  const idPanel = useId();
  const { sucursal } = resultado;
  const total = totalProductosSucursal(resultado);
  const completa = resultado.items_faltantes.length === 0;
  const url = urlSegura(sucursal.tienda_online_url);

  return (
    <li>
      <Tarjeta className={cx('overflow-hidden', recomendada && 'border-brand')}>
        <button
          type="button"
          aria-expanded={abierta}
          aria-controls={idPanel}
          onClick={() => setAbierta((v) => !v)}
          className="flex w-full items-center gap-3 p-3.5 text-left"
        >
          <AvatarCadena bandera={sucursal.bandera} />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-semibold">{sucursal.bandera}</span>
              {recomendada && <Insignia tono="marca">Recomendada</Insignia>}
            </span>
            <span className="block text-sm text-muted break-words">{ubicacionSucursal(sucursal) || 'Sin dirección'}</span>
            <span className={cx('block text-xs', completa ? 'text-muted' : 'font-semibold text-warn-fg')}>
              {completa
                ? `Tiene los ${total} productos`
                : `Tiene ${resultado.items_encontrados} de ${total} · faltan ${resultado.items_faltantes.length}`}
            </span>
          </span>
          <span className="shrink-0 text-right">
            <span className="tabular block text-lg font-bold">{formatPrecio(resultado.total)}</span>
            <span className="sr-only">{abierta ? 'Ocultar detalle' : 'Ver detalle'}</span>
          </span>
          <IconoChevron
            className={cx('shrink-0 text-muted transition-transform', abierta && 'rotate-180')}
            width={20}
            height={20}
          />
        </button>

        <div id={idPanel} hidden={!abierta} className="border-t border-line bg-surface-2/50">
          {abierta && (
            <div className="p-3.5">
              {resultado.detalle.length > 0 && (
                <ul className="divide-y divide-line">
                  {resultado.detalle.map((d) => (
                    <li key={d.ean} className="flex items-start justify-between gap-3 py-2 text-sm">
                      <div className="min-w-0">
                        <p className="break-words">{d.descripcion}</p>
                        <p className="tabular text-xs text-muted">
                          {formatCantidad(d.cantidad)} × {formatPrecio(d.precio_usado)}
                          {d.es_promo && (
                            <Insignia tono="promo" className="ml-1.5">
                              Promo
                            </Insignia>
                          )}
                        </p>
                        {d.es_promo && <PromoDetalle desc={d.promo_desc} hasta={d.promo_hasta} />}
                      </div>
                      <p className="tabular shrink-0 font-semibold">{formatPrecio(d.subtotal)}</p>
                    </li>
                  ))}
                </ul>
              )}

              {resultado.items_faltantes.length > 0 && (
                <div className="mt-2 rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn-fg">
                  <p className="font-semibold">No tiene:</p>
                  <ul className="list-disc pl-5">
                    {resultado.items_faltantes.map((ean) => (
                      <li key={ean}>{descripciones.get(ean) ?? `EAN ${ean}`}</li>
                    ))}
                  </ul>
                </div>
              )}

              {url && (
                <EnlaceExterno href={url} variante="secundario" tamano="sm" className="mt-3">
                  Ir a la tienda online de {sucursal.bandera}
                </EnlaceExterno>
              )}
            </div>
          )}
        </div>
      </Tarjeta>
    </li>
  );
}

/** Ranking agrupado por cadena: la mejor sucursal de cada una y, aparte, «ver las N sucursales». */
export function RankingSucursales({ ranking, recomendadaId, descripciones }: Props) {
  const grupos = agruparPorCadena(ranking);

  return (
    <section aria-labelledby="titulo-ranking" className="space-y-3">
      <div>
        <h2 id="titulo-ranking" className="text-lg font-bold">
          Ranking de sucursales
        </h2>
        <p className="text-sm text-muted">
          Por cadena: primero las que tienen más productos de tu lista y, entre esas, las más baratas. Tocá una para ver
          el detalle.
        </p>
      </div>
      <ol className="space-y-3">
        {grupos.map((g) => (
          <GrupoCadenaRanking key={g.clave} grupo={g} recomendadaId={recomendadaId} descripciones={descripciones} />
        ))}
      </ol>
    </section>
  );
}

function GrupoCadenaRanking({
  grupo,
  recomendadaId,
  descripciones,
}: {
  grupo: ReturnType<typeof agruparPorCadena>[number];
  recomendadaId: string | null;
  descripciones: Map<string, string>;
}) {
  const [verTodas, setVerTodas] = useState(false);
  const idLista = useId();
  const otras = grupo.sucursales.slice(1);

  return (
    <li className="space-y-2">
      <ol className="space-y-2">
        <FilaSucursal
          resultado={grupo.mejor}
          recomendada={grupo.mejor.sucursal.id === recomendadaId}
          descripciones={descripciones}
        />
      </ol>
      {otras.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={verTodas}
            aria-controls={idLista}
            onClick={() => setVerTodas((v) => !v)}
            className="min-h-11 w-full rounded-xl px-3 text-sm font-semibold text-brand-soft-fg underline underline-offset-2 hover:bg-brand-soft"
          >
            {verTodas ? 'Ver menos sucursales' : `Ver las ${grupo.sucursales.length} sucursales`}
            <span className="sr-only"> de {grupo.nombre}</span>
          </button>
          <ol id={idLista} hidden={!verTodas} className="space-y-2 border-l-2 border-line pl-3">
            {verTodas &&
              otras.map((r) => (
                <FilaSucursal
                  key={r.sucursal.id}
                  resultado={r}
                  recomendada={r.sucursal.id === recomendadaId}
                  descripciones={descripciones}
                />
              ))}
          </ol>
        </>
      )}
    </li>
  );
}
