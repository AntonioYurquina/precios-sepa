import { Suspense, useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useLista } from '../context/ListaContext';
import { ES_DEMO } from '../demo';
import { BannerDemo } from './BannerDemo';
import { ErrorBoundary } from './ErrorBoundary';
import { Footer } from './Footer';
import { IconoBuscar, IconoCarrito } from './icons';
import { CONTENEDOR, cx, Esqueletos, Skeleton } from './ui';

function ScrollAlInicio() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function Insignia({ cantidad }: { cantidad: number }) {
  if (cantidad <= 0) return null;
  return (
    <span
      className="inline-flex min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-xs font-bold text-brand-fg"
      aria-label={`${cantidad} ${cantidad === 1 ? 'producto' : 'productos'} en la lista`}
    >
      {cantidad}
    </span>
  );
}

const claveEnlaceSuperior = ({ isActive }: { isActive: boolean }) =>
  cx(
    'inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors',
    isActive ? 'bg-brand-soft text-brand-soft-fg' : 'text-fg hover:bg-surface-2',
  );

const claveEnlaceInferior = ({ isActive }: { isActive: boolean }) =>
  cx(
    'relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold transition-colors',
    isActive ? 'text-brand-soft-fg' : 'text-muted hover:text-fg',
  );

/** Marca de carga de las pantallas que se cargan bajo demanda. */
function CargandoPantalla() {
  return (
    <div role="status" aria-label="Cargando la pantalla" className="space-y-4">
      <Skeleton className="h-8 w-2/3" />
      <Skeleton className="h-4 w-1/2" />
      <Esqueletos cantidad={3} />
    </div>
  );
}

export function Layout() {
  const { items } = useLista();
  const { pathname } = useLocation();

  return (
    <div className="flex min-h-dvh flex-col">
      <ScrollAlInicio />
      <a
        href="#contenido"
        className="sr-only z-50 rounded-lg bg-brand px-4 py-2 font-semibold text-brand-fg focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Saltar al contenido
      </a>

      {ES_DEMO && <BannerDemo />}

      <header className="sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur">
        <div className={cx(CONTENEDOR, 'flex h-14 items-center justify-between gap-4 lg:h-16')}>
          <Link to="/" className="flex items-center gap-2.5 rounded-lg font-extrabold tracking-tight">
            <span className="flex size-9 items-center justify-center rounded-xl bg-brand text-brand-fg shadow-card">
              <IconoCarrito width={20} height={20} />
            </span>
            <span className="text-xl">
              Precios<span className="text-brand-soft-fg">Ya</span>
            </span>
          </Link>

          {/* Navegación de escritorio; en móvil la reemplaza la barra de pestañas inferior. */}
          <nav aria-label="Principal" className="hidden items-center gap-1 lg:flex">
            <NavLink to="/" end className={claveEnlaceSuperior}>
              <IconoBuscar width={18} height={18} />
              Buscar
            </NavLink>
            <NavLink to="/lista" className={claveEnlaceSuperior}>
              <IconoCarrito width={18} height={18} />
              Mi lista
              <Insignia cantidad={items.length} />
            </NavLink>
          </nav>
        </div>
      </header>

      <main id="contenido" className={cx(CONTENEDOR, 'flex-1 py-5 pb-8 lg:py-8')}>
        <ErrorBoundary key={pathname}>
          <Suspense fallback={<CargandoPantalla />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>

      <Footer />

      {/* Barra de pestañas inferior (móvil y tablet). */}
      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] shadow-bar backdrop-blur lg:hidden"
      >
        <NavLink to="/" end className={claveEnlaceInferior}>
          {({ isActive }) => (
            <>
              <span
                aria-hidden="true"
                className={cx('absolute top-0 h-0.5 w-10 rounded-full', isActive ? 'bg-brand' : 'bg-transparent')}
              />
              <IconoBuscar width={22} height={22} />
              Buscar
            </>
          )}
        </NavLink>
        <NavLink to="/lista" className={claveEnlaceInferior}>
          {({ isActive }) => (
            <>
              <span
                aria-hidden="true"
                className={cx('absolute top-0 h-0.5 w-10 rounded-full', isActive ? 'bg-brand' : 'bg-transparent')}
              />
              <span className="relative">
                <IconoCarrito width={22} height={22} />
                {items.length > 0 && (
                  <span
                    className="absolute -right-3 -top-2 inline-flex min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-[0.7rem] font-bold leading-5 text-brand-fg"
                    aria-label={`${items.length} ${items.length === 1 ? 'producto' : 'productos'} en la lista`}
                  >
                    {items.length}
                  </span>
                )}
              </span>
              Mi lista
            </>
          )}
        </NavLink>
      </nav>
    </div>
  );
}
