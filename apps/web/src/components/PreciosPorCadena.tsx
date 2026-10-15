import { useId, useState } from 'react';
import {
  agruparPreciosPorCadena,
  formatearNombre,
  formatPrecio,
  promosDeFila,
  ubicacionSucursal,
  urlComoLlegar,
  urlSegura,
  type GrupoPrecios,
  type PrecioSucursal,
} from '../api';
import { AvatarCadena } from './AvatarCadena';
import { IconoChevron, IconoExterno } from './icons';
import { PromoDetalle } from './PromoDetalle';
import { cx, Insignia, Tarjeta } from './ui';

/** Sucursales que se ven de entrada dentro de una cadena: con 24 locales al mismo precio la lista sería interminable. */
export const SUCURSALES_VISIBLES = 8;

const ENLACE =
  'inline-flex min-h-9 items-center gap-1 rounded-lg px-1 text-xs font-semibold text-brand-soft-fg underline underline-offset-2';

function FilaSucursal({ fila }: { fila: PrecioSucursal }) {
  const ubicacion = ubicacionSucursal(fila.sucursal);
  const comoLlegar = urlComoLlegar(fila.sucursal);
  const promos = promosDeFila(fila);
  const titulo = [fila.sucursal.nombre, ubicacion].filter(Boolean).join(' · ') || fila.sucursal.bandera;

  return (
    <li className="flex items-start justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold break-words">{formatearNombre(titulo)}</p>
        {comoLlegar && (
          <a href={comoLlegar} target="_blank" rel="noopener noreferrer" className={ENLACE}>
            Cómo llegar
            <IconoExterno width={12} height={12} />
            <span className="sr-only"> a {titulo} (se abre en una pestaña nueva)</span>
          </a>
        )}
      </div>
      <div className="shrink-0 text-right">
        <p className="tabular font-bold">{formatPrecio(fila.mejor_precio)}</p>
        {fila.es_promo && fila.precio_lista !== null && (
          <p className="tabular text-xs text-muted">
            Lista <span className="line-through">{formatPrecio(fila.precio_lista)}</span>
          </p>
        )}
        {promos.length > 0 && fila.es_promo && (
          <div className="flex flex-col items-end">
            {promos
              .filter((p) => p.precio === fila.mejor_precio)
              .slice(0, 1)
              .map((p, i) => (
                <PromoDetalle key={i} desc={p.desc} hasta={p.hasta} className="flex flex-col items-end" />
              ))}
          </div>
        )}
      </div>
    </li>
  );
}

function TarjetaCadena({ grupo, esLaMasBarata }: { grupo: GrupoPrecios; esLaMasBarata: boolean }) {
  const idPanel = useId();
  const [abierta, setAbierta] = useState(false);
  const [verTodas, setVerTodas] = useState(false);
  const { mejor } = grupo;
  const cantidad = grupo.filas.length;
  const unica = cantidad === 1;
  const url = urlSegura(mejor.sucursal.tienda_online_url);
  const ubicacion = ubicacionSucursal(mejor.sucursal);
  const hayRango = grupo.precioMax - grupo.precioMin > 0.005;
  const filasVisibles = verTodas ? grupo.filas : grupo.filas.slice(0, SUCURSALES_VISIBLES);
  const hayMasFilas = cantidad > SUCURSALES_VISIBLES;

  const cabecera = (
    <>
      <AvatarCadena bandera={mejor.sucursal.bandera} />
      <span className="min-w-0 flex-1 text-left">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold">{grupo.nombre}</span>
          {esLaMasBarata && <Insignia tono="marca">Más barato</Insignia>}
          {mejor.es_promo && <Insignia tono="promo">Promo</Insignia>}
        </span>
        <span className="block text-sm text-muted break-words">
          {unica ? ubicacion || 'Una sucursal' : `${cantidad} sucursales`}
          {!unica && hayRango && ' · precios distintos'}
          {!unica && !hayRango && ' · mismo precio'}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className="tabular block text-lg font-extrabold leading-tight">{formatPrecio(grupo.precioMin)}</span>
        {hayRango && <span className="block text-xs text-muted">desde</span>}
      </span>
    </>
  );

  return (
    <li>
      <Tarjeta className={cx('overflow-hidden', esLaMasBarata && 'border-brand')}>
        {unica ? (
          <div className="flex items-center gap-3 p-3.5">{cabecera}</div>
        ) : (
          <button
            type="button"
            aria-expanded={abierta}
            aria-controls={idPanel}
            onClick={() => setAbierta((v) => !v)}
            className="flex w-full items-center gap-3 p-3.5 transition-colors hover:bg-surface-2/60"
          >
            {cabecera}
            <IconoChevron
              width={20}
              height={20}
              className={cx('shrink-0 text-muted transition-transform', abierta && 'rotate-180')}
            />
          </button>
        )}

        {/* Una sola sucursal: el detalle va siempre a la vista. Varias: se despliega. */}
        <div id={idPanel} hidden={!unica && !abierta} className="border-t border-line bg-surface-2/40 px-3.5">
          {(unica || abierta) && (
            <>
              <ul className="divide-y divide-line">
                {filasVisibles.map((f) => (
                  <FilaSucursal key={f.sucursal.id} fila={f} />
                ))}
              </ul>
              {hayMasFilas && (
                <div className="border-t border-line py-2 text-center">
                  <button
                    type="button"
                    aria-expanded={verTodas}
                    onClick={() => setVerTodas((v) => !v)}
                    className="min-h-11 rounded-xl px-4 text-sm font-semibold text-brand-soft-fg underline underline-offset-2 hover:bg-brand-soft"
                  >
                    {verTodas ? 'Ver menos' : `Ver las ${cantidad} sucursales`}
                  </button>
                </div>
              )}
              {url && (
                <div className="border-t border-line py-3">
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-soft-fg underline underline-offset-2"
                  >
                    Ir a la tienda online de {grupo.nombre}
                    <IconoExterno width={14} height={14} />
                    <span className="sr-only"> (se abre en una pestaña nueva)</span>
                  </a>
                </div>
              )}
            </>
          )}
        </div>
      </Tarjeta>
    </li>
  );
}

/** Precios de un producto agrupados por cadena: la más barata de cada una, desplegable a sus sucursales. */
export function PreciosPorCadena({ precios, nombreProducto }: { precios: PrecioSucursal[]; nombreProducto: string }) {
  const grupos = agruparPreciosPorCadena(precios);
  const minimo = grupos[0]?.precioMin;

  return (
    <ol aria-label={`Precios de ${nombreProducto} por cadena, de la más barata a la más cara`} className="space-y-3">
      {grupos.map((g) => (
        <TarjetaCadena key={g.clave} grupo={g} esLaMasBarata={g.precioMin === minimo} />
      ))}
    </ol>
  );
}
