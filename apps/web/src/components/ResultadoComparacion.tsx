import { forwardRef, useMemo } from 'react';
import {
  claveItem,
  descripcionesPorEan,
  incluyoPromos,
  normalizarTexto,
  sucursalRecomendada,
  type Candidato,
  type CompararResponse,
  type ItemAmbiguo,
  type ItemNoEncontrado,
  type Lista,
} from '../api';
import { Ambiguos } from './Ambiguos';
import { MejorCombinacion } from './MejorCombinacion';
import { NoEncontrados } from './NoEncontrados';
import { RankingSucursales } from './RankingSucursales';
import { Recomendacion } from './Recomendacion';
import { EstadoVacio } from './ui';

interface Props {
  respuesta: CompararResponse;
  /** Lista actual, para ponerle nombre a los ítems que el servidor solo devuelve como EAN. */
  lista: Lista;
  ocupado: boolean;
  onAplicarAmbiguos: (elecciones: { ambiguo: ItemAmbiguo; candidato: Candidato }[]) => void;
  onQuitarAmbiguo: (ambiguo: ItemAmbiguo) => void;
  onQuitarNoEncontrado: (item: ItemNoEncontrado) => void;
}

/** Todo lo que se muestra después de «Comparar». */
export const ResultadoComparacion = forwardRef<HTMLHeadingElement, Props>(function ResultadoComparacion(
  { respuesta, lista, ocupado, onAplicarAmbiguos, onQuitarAmbiguo, onQuitarNoEncontrado },
  refTitulo,
) {
  const descripciones = useMemo(() => descripcionesPorEan(respuesta), [respuesta]);
  const recomendada = sucursalRecomendada(respuesta);
  const combinacion = respuesta.mejor_combinacion;
  const incluyePromos = incluyoPromos(respuesta);

  const descripcionDeNoEncontrado = (item: ItemNoEncontrado): string | null => {
    if (item.ean) {
      const enLista = lista.find((i) => i.ean === item.ean);
      return enLista?.descripcion || descripciones.get(item.ean) || null;
    }
    return item.q ? (lista.find((i) => claveItem(i) === `q:${normalizarTexto(item.q!)}`)?.descripcion ?? null) : null;
  };

  const faltantesDeRecomendada = (recomendada?.items_faltantes ?? []).map((ean) => descripciones.get(ean) ?? `EAN ${ean}`);
  const sinNada = !recomendada && respuesta.ambiguos.length === 0 && respuesta.no_encontrados.length === 0;

  return (
    <div className="space-y-6">
      <h2 ref={refTitulo} tabIndex={-1} className="sr-only">
        Resultado de la comparación
      </h2>

      {respuesta.ambiguos.length > 0 && (
        <Ambiguos
          key={respuesta.ambiguos.map((a) => normalizarTexto(a.q)).join('|')}
          ambiguos={respuesta.ambiguos}
          ocupado={ocupado}
          onAplicar={onAplicarAmbiguos}
          onQuitar={onQuitarAmbiguo}
        />
      )}

      {recomendada ? (
        <Recomendacion
          resultado={recomendada}
          recomendacion={respuesta.recomendacion}
          fecha={respuesta.fecha}
          faltantes={faltantesDeRecomendada}
          incluyePromos={incluyePromos}
        />
      ) : (
        !sinNada && (
          <EstadoVacio titulo="Todavía no hay precios para comparar">
            Resolvé los productos pendientes de arriba y volvé a comparar.
          </EstadoVacio>
        )
      )}
      {sinNada && (
        <EstadoVacio titulo="No encontramos precios para tu lista">
          Probá con otra localidad o revisá los productos.
        </EstadoVacio>
      )}

      {respuesta.por_sucursal.length > 0 && (
        <p className="-mt-3 px-1 text-xs text-muted">
          Los precios son los de góndola que cada cadena informa a SEPA; la tienda online puede mostrar otros. Confirmá
          el total antes de comprar.
        </p>
      )}

      {respuesta.por_sucursal.length > 0 && (
        <RankingSucursales
          ranking={respuesta.por_sucursal}
          recomendadaId={recomendada?.sucursal.id ?? null}
          descripciones={descripciones}
        />
      )}

      {combinacion && combinacion.por_bandera.length > 0 && (
        <MejorCombinacion
          combinacion={combinacion}
          banderaRecomendada={recomendada?.sucursal.bandera ?? null}
          descripciones={descripciones}
          incluyePromos={incluyePromos}
        />
      )}

      {respuesta.no_encontrados.length > 0 && (
        <NoEncontrados
          items={respuesta.no_encontrados}
          descripcionDe={descripcionDeNoEncontrado}
          ocupado={ocupado}
          onQuitar={onQuitarNoEncontrado}
        />
      )}
    </div>
  );
});
