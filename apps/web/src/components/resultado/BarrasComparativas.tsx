import { useMemo } from 'react';
import { agruparPorCadena, barrasComparativas, formatPrecio, type ResultadoSucursal } from '../../api';
import { cx, Tarjeta } from '../ui';

/** Totales de las 5 mejores cadenas en barras (CSS puro), con la diferencia contra la mejor. */
export function BarrasComparativas({ ranking }: { ranking: ResultadoSucursal[] }) {
  const barras = useMemo(() => barrasComparativas(agruparPorCadena(ranking), 5), [ranking]);
  if (barras.length < 2) return null;

  return (
    <section aria-labelledby="titulo-barras" className="space-y-3">
      <div>
        <h2 id="titulo-barras" className="text-lg font-bold">
          Comparación por cadena
        </h2>
        <p className="text-sm text-muted">
          La mejor sucursal de cada cadena. Si a una le faltan productos, su total más bajo no es comparable.
        </p>
      </div>
      <Tarjeta className="p-4">
        <ul className="space-y-3.5">
          {barras.map((b) => (
            <li key={b.clave}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 break-words font-semibold">
                  {b.etiqueta}
                  {b.esMejor && <span className="ml-1.5 text-xs font-semibold text-brand-soft-fg">· la mejor</span>}
                </span>
                <span className="tabular shrink-0 font-bold">{formatPrecio(b.total)}</span>
              </div>
              <div className="mt-1 h-3 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                <div
                  className={cx(
                    'h-full rounded-full motion-safe:transition-[width] motion-safe:duration-500',
                    b.esMejor ? 'bg-brand' : 'bg-muted',
                  )}
                  style={{ width: `${b.anchoPct}%` }}
                />
              </div>
              <p className={cx('mt-1 text-xs', b.completa ? 'text-muted' : 'font-semibold text-warn-fg')}>
                {b.esMejor
                  ? 'Es la más barata'
                  : `${formatPrecio(Math.abs(b.diferencia))} ${b.diferencia >= 0 ? 'más' : 'menos'} (${b.diferenciaPct > 0 ? '+' : ''}${b.diferenciaPct}%)`}
                {!b.completa && ` · le ${b.faltantes === 1 ? 'falta 1 producto' : `faltan ${b.faltantes} productos`}`}
              </p>
            </li>
          ))}
        </ul>
      </Tarjeta>
    </section>
  );
}
