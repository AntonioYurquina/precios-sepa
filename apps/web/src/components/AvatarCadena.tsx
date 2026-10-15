import { estiloCadena } from '../api';
import { cx } from './ui';

const TAMANOS = {
  sm: { caja: 'size-7 text-xs', px: 28 },
  md: { caja: 'size-10 text-base', px: 40 },
  lg: { caja: 'size-14 text-2xl', px: 56 },
} as const;

interface Props {
  bandera: string;
  tamano?: keyof typeof TAMANOS;
  className?: string;
}

/** Avatar de una cadena sin assets externos: círculo de color con su inicial (decorativo). */
export function AvatarCadena({ bandera, tamano = 'md', className }: Props) {
  const estilo = estiloCadena(bandera);
  return (
    <span
      aria-hidden="true"
      className={cx(
        'inline-flex shrink-0 select-none items-center justify-center rounded-full font-extrabold text-white shadow-sm ring-1 ring-black/10',
        TAMANOS[tamano].caja,
        className,
      )}
      style={{ backgroundColor: estilo.color }}
    >
      {estilo.inicial}
    </span>
  );
}
