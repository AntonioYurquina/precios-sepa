import { etiquetaOrigen, formatDuracion, formatFechaHora, type Corrida } from '../../api';
import { Tarjeta } from '../ui';
import { EstadoChip, formatFechaDatos, formatNumero } from './EstadoDatos';

export function HistorialCorridas({ corridas }: { corridas: Corrida[] }) {
  const ultimas = corridas.slice(0, 10);

  return (
    <Tarjeta className="p-4 sm:p-5">
      <h2 className="text-lg font-bold">Historial</h2>
      <p className="mt-0.5 text-sm text-muted">Las últimas {ultimas.length || 10} actualizaciones.</p>

      {ultimas.length === 0 ? (
        <p className="mt-3 text-muted">Todavía no hay corridas registradas.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {ultimas.map((c) => (
            <li key={c.id}>
              <details className="group">
                <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 rounded-lg py-2 [&::-webkit-details-marker]:hidden">
                  <span aria-hidden="true" className="text-muted transition-transform group-open:rotate-90">
                    ›
                  </span>
                  <span className="font-semibold">Datos del {formatFechaDatos(c.fecha_datos)}</span>
                  <EstadoChip estado={c.estado} />
                  <span className="text-sm text-muted">
                    {etiquetaOrigen(c.origen)} · {formatNumero(c.filas_precios)} filas · {formatDuracion(c.duracion_s)}
                  </span>
                </summary>
                <div className="space-y-1 pb-3 pl-6 text-sm">
                  <p className="text-muted">Iniciada: {formatFechaHora(c.creado_en)}</p>
                  {c.finalizado_en && <p className="text-muted">Terminada: {formatFechaHora(c.finalizado_en)}</p>}
                  <p className="break-words">{c.detalle ? c.detalle : 'Sin detalle.'}</p>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
    </Tarjeta>
  );
}
