import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api, formatPrecio, promoGanadora, ubicacionSucursal, urlSegura } from '../api';
import { AgregarALista } from '../components/AgregarALista';
import { IconoAlerta } from '../components/icons';
import { PromoDetalle } from '../components/PromoDetalle';
import { SelectorLocalidad } from '../components/SelectorLocalidad';
import { TablaPrecios } from '../components/TablaPrecios';
import {
  CajaError,
  Cargando,
  clasesBoton,
  EnlaceExterno,
  EstadoVacio,
  Insignia,
  Tarjeta,
} from '../components/ui';
import { useLista } from '../context/ListaContext';
import { esNoEncontrado, useFetch } from '../hooks/useFetch';
import { useTitulo } from '../hooks/useTitulo';

export function Producto() {
  const { ean = '' } = useParams();
  // Con `key` se reinicia todo el estado al pasar de un producto a otro.
  return <DetalleProducto key={ean} ean={ean} />;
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
  useTitulo(ficha.data?.descripcion ?? 'Producto');

  if (ficha.cargando && !ficha.data) return <Cargando texto="Buscando el producto…" />;

  if (ficha.error || !ficha.data) {
    if (esNoEncontrado(ficha.errorOriginal)) {
      return (
        <EstadoVacio titulo="No encontramos este producto">
          <p>Puede que el código ({ean}) no esté en la base de datos de Salta.</p>
          <Link to="/" className={clasesBoton('primario', 'md', 'mt-4')}>
            Volver a buscar
          </Link>
        </EstadoVacio>
      );
    }
    return <CajaError titulo="No pudimos cargar el producto" mensaje={ficha.error ?? 'Probá de nuevo.'} onReintentar={ficha.recargar} />;
  }

  const producto = ficha.data;
  const masBarata = precios.data?.[0];
  const urlMasBarata = urlSegura(masBarata?.sucursal.tienda_online_url);
  const promoMasBarata = masBarata ? promoGanadora(masBarata) : null;

  return (
    <div className="space-y-5">
      <div>
        <Link
          to="/"
          onClick={(e) => {
            // Si venimos de otra pantalla de la app, volvemos atrás (conserva la búsqueda).
            if (location.key !== 'default') {
              e.preventDefault();
              navigate(-1);
            }
          }}
          className="text-sm font-semibold text-brand-soft-fg underline underline-offset-2"
        >
          ← Volver
        </Link>
        <h1 className="mt-2 text-2xl font-bold leading-tight tracking-tight break-words">{producto.descripcion}</h1>
        <p className="mt-1 text-muted">
          {[producto.marca, producto.presentacion].filter(Boolean).join(' · ') || 'Sin más datos del producto'}
        </p>
        <p className="mt-1 text-xs text-muted">
          EAN <span className="font-mono">{producto.ean}</span>
        </p>
        {!producto.ean_valido && (
          <p className="mt-2 flex items-start gap-2 rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn-fg">
            <IconoAlerta className="mt-0.5 shrink-0" width={18} height={18} />
            Este código de barras no pasa la verificación (puede ser un código interno del súper), así que el precio
            puede no ser comparable entre cadenas.
          </p>
        )}
      </div>

      <AgregarALista producto={producto} />

      <section aria-labelledby="titulo-precios" className="space-y-3">
        <h2 id="titulo-precios" className="text-lg font-bold">
          Precios por sucursal
        </h2>
        <SelectorLocalidad ayuda="Filtra las sucursales de esta tabla y de tu comparación de Mi lista." />

        {precios.error ? (
          <CajaError titulo="No pudimos cargar los precios" mensaje={precios.error} onReintentar={precios.recargar} />
        ) : precios.cargando && !precios.data ? (
          <Cargando texto="Cargando precios…" />
        ) : precios.data && precios.data.length === 0 ? (
          <EstadoVacio titulo="Sin precios vigentes">
            {localidad
              ? 'Ninguna sucursal de esa localidad tiene precio cargado para este producto. Probá con «Todas las localidades».'
              : 'Ninguna sucursal tiene precio cargado para este producto.'}
          </EstadoVacio>
        ) : precios.data ? (
          <div aria-busy={precios.cargando} className={precios.cargando ? 'opacity-60 transition-opacity' : undefined}>
            {masBarata && (
              <Tarjeta className="mb-3 border-brand/50 bg-brand-soft p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-brand-soft-fg">El más barato</p>
                <p className="tabular mt-0.5 text-2xl font-extrabold text-brand-soft-fg">
                  {formatPrecio(masBarata.mejor_precio)}
                  {masBarata.es_promo && (
                    <Insignia tono="promo" className="ml-2 align-middle">
                      Promo
                    </Insignia>
                  )}
                </p>
                <p className="text-sm">
                  en <strong>{masBarata.sucursal.bandera}</strong>
                  {ubicacionSucursal(masBarata.sucursal) && ` · ${ubicacionSucursal(masBarata.sucursal)}`}
                </p>
                {promoMasBarata && <PromoDetalle desc={promoMasBarata.desc} hasta={promoMasBarata.hasta} />}
                {urlMasBarata && (
                  <EnlaceExterno href={urlMasBarata} tamano="sm" className="mt-3">
                    Ir a la tienda online
                  </EnlaceExterno>
                )}
              </Tarjeta>
            )}
            <TablaPrecios precios={precios.data} nombreProducto={producto.descripcion} />
          </div>
        ) : null}
        {precios.data && precios.data.length > 0 && (
          <p className="text-xs text-muted">
            El «mejor precio» es el menor entre el precio de lista y las promociones vigentes.
          </p>
        )}
      </section>
    </div>
  );
}
