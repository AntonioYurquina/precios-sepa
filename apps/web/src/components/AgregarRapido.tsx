import { useLista } from '../context/ListaContext';
import { useAvisoTemporal } from '../hooks/useAvisoTemporal';
import { IconoCheck, IconoMas } from './icons';
import { cx } from './ui';

/** Botón «+» para sumar una unidad a la lista sin entrar al detalle. */
export function AgregarRapido({ ean, descripcion }: { ean: string; descripcion: string }) {
  const { agregar } = useLista();
  const [agregado, avisar] = useAvisoTemporal<boolean>(1800);

  return (
    <button
      type="button"
      onClick={() => {
        agregar({ ean, descripcion, cantidad: 1 });
        avisar(true);
      }}
      aria-label={agregado ? `${descripcion}: agregado a mi lista` : `Agregar ${descripcion} a mi lista`}
      title={agregado ? 'Agregado a tu lista' : 'Agregar a mi lista'}
      className={cx(
        'flex size-11 shrink-0 items-center justify-center rounded-xl border transition-colors',
        agregado
          ? 'border-transparent bg-brand text-brand-fg'
          : 'border-line bg-surface text-brand-soft-fg hover:bg-brand-soft',
      )}
    >
      {agregado ? <IconoCheck width={20} height={20} /> : <IconoMas width={20} height={20} />}
    </button>
  );
}
