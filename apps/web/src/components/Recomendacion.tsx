import {
  ahorroSignificativo,
  formatFecha,
  formatPrecio,
  totalProductosSucursal,
  ubicacionSucursal,
  urlSegura,
  type CompararResponse,
  type Recomendacion as RecomendacionApi,
  type ResultadoSucursal,
} from '../api';
import { AvisoPromos } from './AvisoPromos';
import { IconoAlerta, IconoEtiqueta } from './icons';
import { AvatarCadena } from './resultado/AvatarCadena';
import { BotonCompartir, urlComoLlegar } from './resultado/AccionesResultado';
import { EnlaceExterno, Insignia } from './ui';

interface Props {
  resultado: ResultadoSucursal;
  recomendacion: RecomendacionApi | null;
  fecha: string;
  /** Descripciones de los EAN que esta sucursal no tiene. */
  faltantes: string[];
  /** La comparación incluyó promociones. */
  incluyePromos: boolean;
  /** Respuesta completa, para armar el resumen a compartir. */
  respuestaCompleta: CompararResponse;
}

/** Tarjeta principal: «Te conviene comprar en …». */
export function Recomendacion({ resultado, recomendacion, fecha, faltantes, incluyePromos, respuestaCompleta }: Props) {
  const { sucursal } = resultado;
  const ubicacion = ubicacionSucursal(sucursal);
  const url = urlSegura(sucursal.tienda_online_url);
  const ahorroMasCara = ahorroSignificativo(recomendacion?.ahorro_vs_mas_cara);
  const ahorroSegunda = ahorroSignificativo(recomendacion?.ahorro_vs_segunda);
  const total = totalProductosSucursal(resultado);
  const mapa = urlComoLlegar(sucursal.lat, sucursal.lng);

  return (
    <section
      aria-labelledby="titulo-recomendacion"
      className="rounded-2xl border-2 border-brand bg-brand-soft p-5 text-brand-soft-fg shadow-card"
    >
      <p className="text-sm font-semibold uppercase tracking-wide">Te conviene comprar en</p>
      <div className="mt-2 flex items-center gap-3">
        <AvatarCadena bandera={sucursal.bandera} className="size-14 text-2xl" />
        <div className="min-w-0">
          <h2 id="titulo-recomendacion" className="text-3xl font-extrabold leading-tight tracking-tight text-fg">
            {sucursal.bandera}
          </h2>
          {(ubicacion || sucursal.nombre) && (
            <p className="text-fg">
              {[sucursal.nombre && sucursal.nombre !== sucursal.bandera ? sucursal.nombre : null, ubicacion]
                .filter(Boolean)
                .join(' — ')}
            </p>
          )}
        </div>
      </div>

      <dl className="mt-4 flex flex-wrap items-end gap-x-6 gap-y-3">
        <div>
          <dt className="text-sm font-semibold">Total de tu lista</dt>
          <dd className="tabular text-4xl font-extrabold leading-none text-fg">{formatPrecio(resultado.total)}</dd>
        </div>
        {ahorroMasCara !== null && (
          <div>
            <dt className="sr-only">Ahorro</dt>
            <dd>
              <Insignia tono="solida" className="px-3 py-1 text-base">
                <IconoEtiqueta width={16} height={16} />
                Ahorrás {formatPrecio(ahorroMasCara)}
              </Insignia>
            </dd>
          </div>
        )}
      </dl>

      {(ahorroMasCara !== null || ahorroSegunda !== null) && (
        <p className="mt-2 text-sm text-fg">
          {ahorroMasCara !== null && <>Es lo que te ahorrás frente a la opción más cara. </>}
          {ahorroSegunda !== null && <>Son {formatPrecio(ahorroSegunda)} menos que la segunda mejor.</>}
        </p>
      )}

      <p className="mt-2 text-sm text-fg">
        Tiene {resultado.items_encontrados} de {total} productos de tu lista
        {fecha ? ` · precios al ${formatFecha(fecha)}` : ''}.
      </p>

      {incluyePromos && (
        <div className="mt-3">
          <AvisoPromos items={resultado.detalle} />
        </div>
      )}

      {faltantes.length > 0 && (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn-fg">
          <IconoAlerta className="mt-0.5 shrink-0" width={18} height={18} />
          <span>
            Acá no encontramos: {faltantes.join(', ')}. Mirá abajo la «Mejor combinación» para cubrir todo.
          </span>
        </p>
      )}

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {url ? (
          <EnlaceExterno href={url} tamano="lg" className="w-full sm:w-auto">
            Ir a la tienda online
          </EnlaceExterno>
        ) : (
          <p className="text-sm text-fg">Esta cadena no tiene tienda online cargada en nuestros datos.</p>
        )}
        {mapa && (
          <EnlaceExterno href={mapa} variante="secundario" tamano="lg" className="w-full sm:w-auto">
            Cómo llegar
          </EnlaceExterno>
        )}
        <BotonCompartir respuesta={respuestaCompleta} />
      </div>
      <p className="mt-3 text-xs text-fg/80">
        Precios de góndola informados a SEPA: la tienda online puede mostrar otros. Confirmá el total antes de comprar.
      </p>
    </section>
  );
}
