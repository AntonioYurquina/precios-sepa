import { useId, useState } from 'react';
import { formatPrecio, promosDeFila, urlSegura, ubicacionSucursal, type PrecioSucursal } from '../api';
import { IconoChevron, IconoExterno } from './icons';
import { PromoDetalle } from './PromoDetalle';
import { cx, Insignia } from './ui';

/** Filas que se ven de entrada: con muchas sucursales al mismo precio la tabla sería interminable. */
export const FILAS_VISIBLES = 8;

/** Tabla comparativa de un producto por sucursal; resalta las filas más baratas. */
export function TablaPrecios({ precios, nombreProducto }: { precios: PrecioSucursal[]; nombreProducto: string }) {
  const idTabla = useId();
  const [verTodas, setVerTodas] = useState(false);
  const minimo = Math.min(...precios.map((p) => p.mejor_precio));
  const hayMas = precios.length > FILAS_VISIBLES;
  // Ya vienen ordenadas por mejor precio: las primeras son las más convenientes.
  const filas = verTodas || !hayMas ? precios : precios.slice(0, FILAS_VISIBLES);

  return (
    <div>
      <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
        <table id={idTabla} className="w-full border-collapse text-sm">
          <caption className="sr-only">Precios de {nombreProducto} por sucursal, del más barato al más caro</caption>
          <thead>
            <tr className="bg-surface-2 text-left text-xs uppercase tracking-wide text-muted">
              <th scope="col" className="px-3 py-2.5 font-semibold">
                Sucursal
              </th>
              <th scope="col" className="px-2 py-2.5 text-right font-semibold">
                Lista
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                Promo
              </th>
            </tr>
          </thead>
          <tbody>
            {filas.map((p) => {
              const esMasBarata = p.mejor_precio === minimo;
              const url = urlSegura(p.sucursal.tienda_online_url);
              const promos = promosDeFila(p);
              const ubicacion = ubicacionSucursal(p.sucursal);

              return (
                <tr
                  key={p.sucursal.id}
                  className={cx(
                    'border-t border-line align-top',
                    esMasBarata && 'bg-brand-soft shadow-[inset_4px_0_0_var(--brand)]',
                  )}
                >
                  <th scope="row" className="px-3 py-3 text-left font-normal">
                    <p className="font-semibold">{p.sucursal.bandera}</p>
                    {(p.sucursal.nombre || ubicacion) && (
                      <p className="mt-0.5 text-xs text-muted break-words">
                        {[p.sucursal.nombre, ubicacion].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                      {esMasBarata && <Insignia tono="marca">Más barato</Insignia>}
                      {url && (
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-brand-soft-fg underline underline-offset-2"
                        >
                          Tienda online
                          <IconoExterno width={12} height={12} />
                          <span className="sr-only"> de {p.sucursal.bandera} (se abre en una pestaña nueva)</span>
                        </a>
                      )}
                    </div>
                  </th>
                  <td className="tabular px-2 py-3 text-right">
                    <span className={cx(!p.es_promo && 'font-bold')}>{formatPrecio(p.precio_lista)}</span>
                  </td>
                  <td className="px-3 py-3 text-right">
                    {promos.length === 0 ? (
                      <span className="text-muted" aria-label="Sin promoción">
                        —
                      </span>
                    ) : (
                      <ul className="space-y-1.5">
                        {promos.map((promo, i) => (
                          <li key={i}>
                            <span className={cx('tabular', p.es_promo && promo.precio === p.mejor_precio && 'font-bold')}>
                              {formatPrecio(promo.precio)}
                            </span>
                            <PromoDetalle desc={promo.desc} hasta={promo.hasta} className="flex flex-col items-end" />
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {hayMas && (
        <div className="mt-2 text-center">
          <p className="text-xs text-muted" aria-live="polite">
            {verTodas
              ? `Mostrando las ${precios.length} sucursales`
              : `Mostrando ${FILAS_VISIBLES} de ${precios.length} sucursales`}
          </p>
          <button
            type="button"
            aria-expanded={verTodas}
            aria-controls={idTabla}
            onClick={() => setVerTodas((v) => !v)}
            className="mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-brand-soft-fg underline underline-offset-2 hover:bg-brand-soft"
          >
            {verTodas ? 'Ver menos' : `Ver las ${precios.length} sucursales`}
            <IconoChevron width={16} height={16} className={cx('transition-transform', verTodas && 'rotate-180')} />
          </button>
        </div>
      )}
    </div>
  );
}
