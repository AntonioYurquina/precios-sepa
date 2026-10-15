import { useId } from 'react';
import { cx } from './ui';

interface Props {
  activado: boolean;
  onCambio: (activado: boolean) => void;
  etiqueta: string;
  ayuda?: string;
  disabled?: boolean;
}

/** Interruptor accesible (role="switch") con texto de ayuda. */
export function Interruptor({ activado, onCambio, etiqueta, ayuda, disabled }: Props) {
  const idAyuda = useId();
  const idEtiqueta = useId();

  return (
    <div className="flex items-start gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={activado}
        aria-labelledby={idEtiqueta}
        aria-describedby={ayuda ? idAyuda : undefined}
        disabled={disabled}
        onClick={() => onCambio(!activado)}
        className={cx(
          'relative mt-0.5 inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors',
          'disabled:cursor-not-allowed disabled:opacity-50',
          activado ? 'border-brand bg-brand' : 'border-line bg-surface-2',
        )}
      >
        <span
          aria-hidden="true"
          className={cx(
            'inline-block size-5 rounded-full shadow transition-transform',
            activado ? 'translate-x-6 bg-brand-fg' : 'translate-x-1 bg-muted',
          )}
        />
      </button>
      <div className="min-w-0">
        <p
          id={idEtiqueta}
          onClick={() => !disabled && onCambio(!activado)}
          className="cursor-pointer font-semibold leading-7"
        >
          {etiqueta}
        </p>
        {ayuda && (
          <p id={idAyuda} className="text-xs text-muted">
            {ayuda}
          </p>
        )}
      </div>
    </div>
  );
}
