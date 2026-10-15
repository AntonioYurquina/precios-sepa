import { CATEGORIAS_RAPIDAS } from '../api';
import { IconoCerrar, IconoReloj } from './icons';
import { cx } from './ui';

const CHIP =
  'inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-sm font-semibold ' +
  'text-fg shadow-card transition-colors hover:border-brand hover:bg-brand-soft hover:text-brand-soft-fg';

/** Categorías rápidas: un toque y ya estás buscando. */
export function ChipsCategorias({ onElegir, className }: { onElegir: (q: string) => void; className?: string }) {
  return (
    <div className={className}>
      <p className="t-kicker mb-2 text-muted" id="titulo-categorias">
        Categorías populares
      </p>
      <ul aria-labelledby="titulo-categorias" className="flex flex-wrap gap-2">
        {CATEGORIAS_RAPIDAS.map((c) => (
          <li key={c.etiqueta}>
            <button type="button" className={CHIP} onClick={() => onElegir(c.q)}>
              {c.etiqueta}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface PropsRecientes {
  recientes: readonly string[];
  onElegir: (q: string) => void;
  onQuitar: (q: string) => void;
  onBorrarTodo: () => void;
  className?: string;
}

/** Búsquedas recientes (guardadas en este dispositivo), cada una con su «x». */
export function BusquedasRecientes({ recientes, onElegir, onQuitar, onBorrarTodo, className }: PropsRecientes) {
  if (recientes.length === 0) return null;
  return (
    <div className={className}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="t-kicker text-muted" id="titulo-recientes">
          Búsquedas recientes
        </p>
        <button
          type="button"
          onClick={onBorrarTodo}
          className="min-h-9 rounded-lg px-2 text-xs font-semibold text-muted underline underline-offset-2 hover:text-fg"
        >
          Borrar todo
        </button>
      </div>
      <ul aria-labelledby="titulo-recientes" className="flex flex-wrap gap-2">
        {recientes.map((q) => (
          <li key={q} className="flex items-stretch overflow-hidden rounded-full border border-line bg-surface shadow-card">
            <button
              type="button"
              onClick={() => onElegir(q)}
              className={cx(
                'inline-flex min-h-11 items-center gap-1.5 pl-3.5 pr-2 text-sm font-semibold text-fg',
                'transition-colors hover:bg-brand-soft hover:text-brand-soft-fg',
              )}
            >
              <IconoReloj width={14} height={14} className="text-muted" />
              {q}
            </button>
            <button
              type="button"
              onClick={() => onQuitar(q)}
              aria-label={`Quitar «${q}» de las búsquedas recientes`}
              className="flex w-9 items-center justify-center text-muted transition-colors hover:bg-surface-2 hover:text-fg"
            >
              <IconoCerrar width={14} height={14} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
