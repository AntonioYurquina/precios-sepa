import { Link } from 'react-router-dom';
import { IconoBuscar } from '../components/icons';
import { clasesBoton } from '../components/ui';
import { useTitulo } from '../hooks/useTitulo';

export function NoEncontrada() {
  useTitulo('Página no encontrada');
  return (
    <div className="mx-auto max-w-md py-12 text-center">
      <div className="mx-auto flex size-20 items-center justify-center rounded-full bg-brand-soft text-brand-soft-fg">
        <IconoBuscar width={36} height={36} />
      </div>
      <p className="t-kicker mt-5 text-muted">Error 404</p>
      <h1 className="t-title mt-1">No encontramos esa página</h1>
      <p className="mt-2 text-muted">Puede que el enlace esté roto o que ya no exista. Volvé a buscar y listo.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link to="/" className={clasesBoton('primario', 'lg')}>
          Ir a buscar
        </Link>
        <Link to="/lista" className={clasesBoton('secundario', 'lg')}>
          Ver mi lista
        </Link>
      </div>
    </div>
  );
}
