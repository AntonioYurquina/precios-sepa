import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useLista } from '../context/ListaContext';
import { Footer } from './Footer';
import { IconoBuscar, IconoCarrito } from './icons';
import { cx } from './ui';

function ScrollAlInicio() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

const claseEnlace = ({ isActive }: { isActive: boolean }) =>
  cx(
    'relative inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors sm:px-3.5',
    isActive ? 'bg-brand text-brand-fg' : 'text-fg hover:bg-surface-2',
  );

export function Layout() {
  const { items } = useLista();

  return (
    <div className="flex min-h-dvh flex-col">
      <ScrollAlInicio />
      <a
        href="#contenido"
        className="sr-only z-50 rounded-lg bg-brand px-4 py-2 font-semibold text-brand-fg focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Saltar al contenido
      </a>

      <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[640px] items-center justify-between gap-3 px-4">
          <Link to="/" className="flex items-center gap-2 rounded-lg font-extrabold tracking-tight">
            <span className="flex size-8 items-center justify-center rounded-lg bg-brand text-brand-fg">
              <IconoCarrito width={18} height={18} />
            </span>
            <span className="hidden text-lg min-[350px]:inline">
              Precios<span className="text-brand">Ya</span>
            </span>
            <span className="sr-only min-[350px]:hidden">PreciosYa</span>
          </Link>

          <nav aria-label="Principal" className="flex items-center gap-1">
            <NavLink to="/" end className={claseEnlace}>
              <IconoBuscar width={18} height={18} className="hidden sm:block" />
              Buscar
            </NavLink>
            <NavLink to="/lista" className={claseEnlace}>
              <IconoCarrito width={18} height={18} className="hidden sm:block" />
              Mi lista
              {items.length > 0 && (
                <span
                  className="ml-0.5 inline-flex min-w-5 items-center justify-center rounded-full bg-brand-soft px-1.5 text-xs font-bold text-brand-soft-fg"
                  aria-label={`${items.length} ${items.length === 1 ? 'producto' : 'productos'} en la lista`}
                >
                  {items.length}
                </span>
              )}
            </NavLink>
          </nav>
        </div>
      </header>

      <main id="contenido" className="mx-auto w-full max-w-[640px] flex-1 px-4 py-5">
        <Outlet />
      </main>

      <Footer />
    </div>
  );
}
