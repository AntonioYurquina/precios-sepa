import type { AnchorHTMLAttributes, ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';
import { IconoAlerta, IconoExterno, IconoReintentar } from './icons';

/** Ancho de contenido: 640 px en móvil/tablet y hasta 1120 px en escritorio. */
export const CONTENEDOR = 'mx-auto w-full max-w-[640px] px-4 sm:px-6 lg:max-w-[1120px]';

export function cx(...clases: (string | false | null | undefined)[]): string {
  return clases.filter(Boolean).join(' ');
}

// ---------------------------------------------------------------------------
// Botones
// ---------------------------------------------------------------------------

export type VarianteBoton = 'primario' | 'secundario' | 'fantasma' | 'peligro';
export type TamanoBoton = 'md' | 'sm' | 'lg';

const BASE_BOTON =
  'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors ' +
  'disabled:cursor-not-allowed disabled:opacity-50 select-none';

const VARIANTES: Record<VarianteBoton, string> = {
  primario: 'bg-brand text-brand-fg hover:bg-brand-hover shadow-card',
  secundario: 'bg-surface text-fg border border-line hover:bg-surface-2',
  fantasma: 'text-brand-soft-fg hover:bg-brand-soft',
  peligro: 'bg-danger-soft text-danger-fg border border-danger/40 hover:border-danger',
};

const TAMANOS: Record<TamanoBoton, string> = {
  sm: 'min-h-9 px-3 text-sm',
  md: 'min-h-11 px-4 text-[0.95rem]',
  lg: 'min-h-12 px-5 text-base',
};

export function clasesBoton(variante: VarianteBoton = 'secundario', tamano: TamanoBoton = 'md', extra?: string) {
  return cx(BASE_BOTON, VARIANTES[variante], TAMANOS[tamano], extra);
}

interface BotonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: VarianteBoton;
  tamano?: TamanoBoton;
}

export function Boton({ variante = 'secundario', tamano = 'md', className, type = 'button', ...props }: BotonProps) {
  return <button type={type} className={clasesBoton(variante, tamano, className)} {...props} />;
}

interface EnlaceExternoProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  href: string;
  variante?: VarianteBoton;
  tamano?: TamanoBoton;
  conIcono?: boolean;
}

/** Enlace que abre en otra pestaña (tienda online) con aspecto de botón. */
export function EnlaceExterno({
  href,
  variante = 'primario',
  tamano = 'md',
  conIcono = true,
  className,
  children,
  ...props
}: EnlaceExternoProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={clasesBoton(variante, tamano, className)}
      {...props}
    >
      {children}
      {conIcono && <IconoExterno width={18} height={18} />}
      <span className="sr-only"> (se abre en una pestaña nueva)</span>
    </a>
  );
}

// ---------------------------------------------------------------------------
// Contenedores y etiquetas
// ---------------------------------------------------------------------------

export function Tarjeta({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('rounded-2xl border border-line bg-surface shadow-card', className)} {...props} />;
}

type TonoInsignia = 'marca' | 'solida' | 'promo' | 'neutro' | 'alerta' | 'peligro';

const TONOS: Record<TonoInsignia, string> = {
  marca: 'bg-brand-soft text-brand-soft-fg',
  solida: 'bg-brand text-brand-fg',
  promo: 'bg-promo-soft text-promo-fg',
  neutro: 'bg-surface-2 text-muted',
  alerta: 'bg-warn-soft text-warn-fg',
  peligro: 'bg-danger-soft text-danger-fg',
};

export function Insignia({
  tono = 'neutro',
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tono?: TonoInsignia }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold',
        TONOS[tono],
        className,
      )}
      {...props}
    />
  );
}

// ---------------------------------------------------------------------------
// Estados: cargando / error / vacío
// ---------------------------------------------------------------------------

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'inline-block size-5 animate-spin rounded-full border-2 border-line border-t-brand',
        className,
      )}
    />
  );
}

export function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-10 text-muted">
      <Spinner />
      <span>{texto}</span>
    </div>
  );
}

/** Bloque gris con brillo para marcar el lugar de lo que está cargando (sin saltos de layout). */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cx('skeleton rounded-lg', className)} />;
}

/** Lista de tarjetas-esqueleto mientras llegan los datos. */
export function Esqueletos({ cantidad = 4, className }: { cantidad?: number; className?: string }) {
  return (
    <div role="status" aria-label="Cargando resultados" className={cx('grid gap-3', className)}>
      {Array.from({ length: cantidad }, (_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3.5 shadow-card">
          <Skeleton className="size-10 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
          <Skeleton className="h-6 w-16" />
        </div>
      ))}
    </div>
  );
}

export function CajaError({
  mensaje,
  onReintentar,
  titulo = 'Algo salió mal',
}: {
  mensaje: string;
  onReintentar?: () => void;
  titulo?: string;
}) {
  return (
    <div role="alert" className="rounded-2xl border border-danger/40 bg-danger-soft p-4 text-danger-fg">
      <div className="flex items-start gap-3">
        <IconoAlerta className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{titulo}</p>
          <p className="mt-0.5 text-sm break-words">{mensaje}</p>
          {onReintentar && (
            <Boton variante="secundario" tamano="sm" onClick={onReintentar} className="mt-3">
              <IconoReintentar width={16} height={16} />
              Reintentar
            </Boton>
          )}
        </div>
      </div>
    </div>
  );
}

export function EstadoVacio({
  icono,
  titulo,
  children,
}: {
  icono?: ReactNode;
  titulo: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-5 py-8 text-center">
      {icono && <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-brand-soft text-brand-soft-fg">{icono}</div>}
      <p className="font-semibold">{titulo}</p>
      {children && <div className="mt-1.5 text-sm text-muted">{children}</div>}
    </div>
  );
}

export function Titulo({ children, subtitulo }: { children: ReactNode; subtitulo?: ReactNode }) {
  return (
    <div className="mb-4">
      <h1 className="t-title">{children}</h1>
      {subtitulo && <p className="mt-1 text-muted">{subtitulo}</p>}
    </div>
  );
}
