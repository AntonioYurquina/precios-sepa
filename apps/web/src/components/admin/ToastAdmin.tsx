import type { AvisoAdmin } from '../../hooks/useAdmin';
import { cx } from '../ui';

const TONOS: Record<AvisoAdmin['tono'], string> = {
  ok: 'border-brand bg-brand-soft text-brand-soft-fg',
  error: 'border-danger bg-danger-soft text-danger-fg',
  info: 'border-warn-line bg-warn-soft text-warn-fg',
};

/** La región `aria-live` está siempre montada para que los lectores de pantalla anuncien los cambios. */
export function ToastAdmin({ aviso, onCerrar }: { aviso: AvisoAdmin | null; onCerrar: () => void }) {
  const visible = aviso !== null && aviso.texto !== '';
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-30 mx-auto flex max-w-[640px] justify-center px-4"
    >
      {visible && (
        <div
          className={cx(
            'pointer-events-auto flex w-full items-start gap-3 rounded-2xl border p-4 shadow-card',
            TONOS[aviso.tono],
          )}
        >
          <p className="min-w-0 flex-1 break-words text-sm font-semibold">{aviso.texto}</p>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar aviso"
            className="-m-2 flex size-11 shrink-0 items-center justify-center rounded-full text-lg hover:bg-black/10"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      )}
    </div>
  );
}
