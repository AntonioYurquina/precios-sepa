import { estiloCadena } from '../../api';
import { cx } from '../ui';

/** Avatar de la cadena: inicial sobre el color de marca (decorativo, el nombre va al lado). */
export function AvatarCadena({ bandera, className }: { bandera: string; className?: string }) {
  const { color, inicial } = estiloCadena(bandera);
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: color }}
      className={cx('flex size-11 shrink-0 items-center justify-center rounded-xl text-lg font-extrabold text-white', className)}
    >
      {inicial}
    </span>
  );
}
