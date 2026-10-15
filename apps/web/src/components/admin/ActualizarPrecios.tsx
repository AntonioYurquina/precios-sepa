import { etiquetaFase, etiquetaOrigen, porcentajeVisible, textoProgreso, type EstadoAdmin } from '../../api';
import { Boton, Spinner, Tarjeta } from '../ui';

interface Props {
  estado: EstadoAdmin;
  iniciando: boolean;
  onActualizar: () => void;
}

export function ActualizarPrecios({ estado, iniciando, onActualizar }: Props) {
  const { progreso } = estado;
  const ocupado = estado.en_curso || iniciando;
  const pct = porcentajeVisible(progreso);
  const texto = progreso ? textoProgreso(progreso) : 'Iniciando la actualización…';

  return (
    <Tarjeta className="p-4 sm:p-5">
      <Boton
        variante="primario"
        tamano="lg"
        className="min-h-14 w-full text-lg"
        onClick={onActualizar}
        disabled={ocupado}
        aria-describedby="ayuda-actualizar"
      >
        {ocupado && <Spinner className="border-brand-fg/40 border-t-brand-fg" />}
        {ocupado ? 'Actualizando…' : 'Actualizar precios ahora'}
      </Boton>
      <p id="ayuda-actualizar" className="mt-2 text-sm text-muted">
        Vuelve a consultar SEPA y reemplaza los precios actuales. Tarda cerca de un minuto.
      </p>

      {ocupado && (
        <div className="mt-4" aria-live="off">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-semibold">{texto}</span>
            {progreso && (
              <span className="shrink-0 text-muted">{etiquetaOrigen(progreso.origen)}</span>
            )}
          </div>
          <div
            role="progressbar"
            aria-label={progreso ? etiquetaFase(progreso.fase) : 'Actualizando precios'}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct ?? undefined}
            aria-valuetext={texto}
            className="mt-1.5 h-3 overflow-hidden rounded-full bg-surface-2 ring-1 ring-line"
          >
            <div
              className={
                pct === null
                  ? 'h-full w-full animate-pulse rounded-full bg-brand motion-reduce:animate-none'
                  : 'h-full rounded-full bg-brand transition-[width] duration-500 motion-reduce:transition-none'
              }
              style={pct === null ? undefined : { width: `${pct}%` }}
            />
          </div>
          {progreso?.mensaje && <p className="mt-1.5 break-words text-sm text-muted">{progreso.mensaje}</p>}
        </div>
      )}
    </Tarjeta>
  );
}
