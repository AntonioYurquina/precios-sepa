import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  api,
  formatearNombre,
  formatPrecio,
  formatPresentacion,
  nombreCadena,
  promoGanadora,
  rangoDePrecios,
  textoRangoPrecios,
  ubicacionSucursal,
  urlComoLlegar,
  urlSegura,
  type PrecioSucursal,
  type Producto as ProductoApi,
} from '../api';
import { AgregarALista } from '../components/AgregarALista';
import { AvatarCadena } from '../components/AvatarCadena';
import { IconoAlerta, IconoExterno } from '../components/icons';
import { PreciosPorCadena } from '../components/PreciosPorCadena';
import { PromoDetalle } from '../components/PromoDetalle';
import { SelectorLocalidad } from '../components/SelectorLocalidad';
import {
  CajaError,
  clasesBoton,
  EstadoVacio,
  Insignia,
  Skeleton,
} from '../components/ui';
import { useLista } from '../context/ListaContext';
import { esNoEncontrado, useFetch } from '../hooks/useFetch';
import { useTitulo } from '../hooks/useTitulo';

export function Producto() {
  const { ean = '' } = useParams();
  // Con `key` se reinicia todo el estado al pasar de un producto a otro.
  return <DetalleProducto key={ean} ean={ean} />;
}

function EsqueletoDetalle() {
  return (
    <div role="status" aria-label="Cargando el producto" className="space-y-4">
      <Skeleton className="h-4 w-20" />
      <div className="rounded-3xl border border-line bg-surface p-5 shadow-card">
        <Skeleton className="h-7 w-3/4" />
        <Skeleton className="mt-3 h-4 w-1/3" />
        <Skeleton className="mt-6 h-12 w-1/2" />
        <Skeleton className="mt-4 h-4 w-2/3" />
      </div>
      <Skeleton className="h-16 w-full rounded-2xl" />
      <Skeleton className="h-16 w-full rounded-2xl" />
    </div>
  );
}

/** Tarjeta principal: mejor precio, en qué cadena, rango y acciones. */
function HeroProducto({
  producto,
  precios,
}: {
  producto: ProductoApi;
  precios: PrecioSucursal[] | null;
}) {
  const nombre = formatearNombre(producto.descripcion);
  const detalle = [formatearNombre(producto.marca), formatPresentacion(producto.presentacion)]
    .filter(Boolean)
    .join(' · ');
  const masBarata = precios?.[0];
  const rango = precios ? rangoDePrecios(precios) : null;
  const promo = masBarata ? promoGanadora(masBarata) : null;
  const url = urlSegura(masBarata?.sucursal.tienda_online_url);
  const comoLlegar = urlComoLlegar(masBarata?.sucursal);
  const cadenas = precios ? new Set(precios.map((p) => nombreCadena(p.sucursal.bandera))).size : 0;

  return (
    <section
      aria-labelledby="titulo-producto"
      className="rounded-3xl bg-linear-to-br from-hero-from to-hero-to p-5 text-hero-fg shadow-pop sm:p-6"
    >
      <h1 id="titulo-producto" className="t-title break-words">
        {nombre}
      </h1>
      <p className="mt-1 text-hero-muted">{detalle || 'Sin más datos del producto'}</p>
      <p className="mt-0.5 text-xs text-hero-muted">
        EAN <span className="font-mono">{producto.ean}</span>
      </p>

      {masBarata ? (
        <div className="mt-5">
          <p className="t-kicker text-hero-muted">Mejor precio</p>
          <div className="mt-1 flex items-center gap-3">
            <AvatarCadena bandera={masBarata.sucursal.bandera} tamano="lg" className="ring-2 ring-white/40" />
            <div className="min-w-0">
              <p className="tabular text-4xl font-extrabold leading-none tracking-tight">
                {formatPrecio(masBarata.mejor_precio)}
              </p>
              <p className="mt-1 text-sm">
                en <strong>{nombreCadena(masBarata.sucursal.bandera)}</strong>
                {ubicacionSucursal(masBarata.sucursal) && (
                  <span className="text-hero-muted"> · {ubicacionSucursal(masBarata.sucursal)}</span>
                )}
              </p>
            </div>
          </div>

          {(masBarata.es_promo || promo) && (
            <div className="mt-3 rounded-xl bg-surface p-3 text-fg shadow-card">
              <Insignia tono="promo">Promo</Insignia>
              {promo && <PromoDetalle desc={promo.desc} hasta={promo.hasta} />}
            </div>
          )}

          {rango && (
            <p className="mt-4 flex items-center gap-2 text-sm text-hero-muted">
              {rango.hayRango ? (
                <span>
                  Entre sucursales: <strong className="text-hero-fg">{textoRangoPrecios(rango)}</strong>
                </span>
              ) : (
                <span>{textoRangoPrecios(rango)}</span>
              )}
              {cadenas > 1 && <span className="hidden sm:inline">· {cadenas} cadenas</span>}
            </p>
          )}

          {(url || comoLlegar) && (
            <div className="mt-5 flex flex-wrap gap-2">
              {url && (
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white px-5 text-base font-semibold text-[#064f38] shadow-card transition-colors hover:bg-white/90"
                >
                  Ir a la tienda online
                  <IconoExterno width={18} height={18} />
                  <span className="sr-only"> de {nombreCadena(masBarata.sucursal.bandera)} (se abre en una pestaña nueva)</span>
                </a>
              )}
              {comoLlegar && (
                <a
                  href={comoLlegar}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/50 px-5 text-base font-semibold text-hero-fg transition-colors hover:bg-white/10"
                >
                  Cómo llegar
                  <IconoExterno width={18} height={18} />
                  <span className="sr-only"> a la sucursal más barata (se abre en una pestaña nueva)</span>
                </a>
              )}
            </div>
          )}
        </div>
      ) : precios ? (
        <p className="mt-5 text-lg font-semibold">Sin precio vigente</p>
      ) : (
        <div className="mt-5 space-y-2" aria-hidden="true">
          <Skeleton className="h-4 w-24 !bg-white/20" />
          <Skeleton className="h-10 w-48 !bg-white/20" />
        </div>
      )}

      {!producto.ean_valido && (
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn-fg">
          <IconoAlerta className="mt-0.5 shrink-0" width={18} height={18} />
          Este código de barras no pasa la verificación (puede ser un código interno del súper), así que el precio puede
          no ser comparable entre cadenas.
        </p>
      )}
    </section>
  );
}

function DetalleProducto({ ean }: { ean: string }) {
  const { localidad } = useLista();
  const location = useLocation();
  const navigate = useNavigate();
  const ficha = useFetch((signal) => api.obtenerProducto(ean, { signal }), [ean]);
  const precios = useFetch(
    (signal) => api.preciosDeProducto(ean, { localidad, signal }),
    [ean, localidad],
  );
  useTitulo(ficha.data ? formatearNombre(ficha.data.descripcion) : 'Producto');

  if (ficha.cargando && !ficha.data) return <EsqueletoDetalle />;

  if (ficha.error || !ficha.data) {
    if (esNoEncontrado(ficha.errorOriginal)) {
      return (
        <div className="mx-auto max-w-lg">
          <EstadoVacio titulo="No encontramos este producto">
            <p>Puede que el código ({ean}) no esté en la base de datos de Salta.</p>
            <Link to="/" className={clasesBoton('primario', 'md', 'mt-4')}>
              Volver a buscar
            </Link>
          </EstadoVacio>
        </div>
      );
    }
    return (
      <div className="mx-auto max-w-lg">
        <CajaError
          titulo="No pudimos cargar el producto"
          mensaje={ficha.error ?? 'Probá de nuevo.'}
          onReintentar={ficha.recargar}
        />
      </div>
    );
  }

  const producto = ficha.data;
  const nombre = formatearNombre(producto.descripcion);

  return (
    // En móvil dejamos aire abajo para la barra fija «Agregar a mi lista».
    <div className="pb-28 lg:pb-0">
      <Link
        to="/"
        onClick={(e) => {
          // Si venimos de otra pantalla de la app, volvemos atrás (conserva la búsqueda).
          if (location.key !== 'default') {
            e.preventDefault();
            navigate(-1);
          }
        }}
        className="mb-3 inline-flex min-h-11 items-center text-sm font-semibold text-brand-soft-fg underline underline-offset-2"
      >
        ← Volver
      </Link>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-8">
        <div className="space-y-5">
          <HeroProducto producto={producto} precios={precios.data} />

          <section aria-labelledby="titulo-precios" className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id="titulo-precios" className="t-section">
                Precios por cadena
              </h2>
            </div>
            <SelectorLocalidad ayuda="Filtra las sucursales de esta pantalla y de tu comparación de Mi lista." />

            {precios.error ? (
              <CajaError titulo="No pudimos cargar los precios" mensaje={precios.error} onReintentar={precios.recargar} />
            ) : precios.cargando && !precios.data ? (
              <div role="status" aria-label="Cargando precios" className="space-y-3">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-[4.5rem] w-full rounded-2xl" />
                ))}
              </div>
            ) : precios.data && precios.data.length === 0 ? (
              <EstadoVacio titulo="Sin precios vigentes">
                {localidad
                  ? 'Ninguna sucursal de esa localidad tiene precio cargado para este producto. Probá con «Todas las localidades».'
                  : 'Ninguna sucursal tiene precio cargado para este producto.'}
              </EstadoVacio>
            ) : precios.data ? (
              <div aria-busy={precios.cargando} className={precios.cargando ? 'opacity-60 transition-opacity' : undefined}>
                <PreciosPorCadena precios={precios.data} nombreProducto={nombre} />
              </div>
            ) : null}

            {precios.data && precios.data.length > 0 && (
              <p className="text-xs text-muted">
                El «mejor precio» es el menor entre el precio de lista y las promociones vigentes. Son precios de góndola
                informados a SEPA; la tienda online puede mostrar otros.
              </p>
            )}
          </section>
        </div>

        {/* Escritorio: panel pegajoso a la derecha. Móvil: barra fija inferior (más abajo). */}
        <aside className="hidden lg:sticky lg:top-24 lg:block" aria-label="Agregar a tu lista">
          <AgregarALista producto={producto} variante="tarjeta" />
        </aside>
      </div>

      <AgregarALista producto={producto} variante="barra" />
    </div>
  );
}
