import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  api,
  claveItem,
  construirRequestComparar,
  firmaRequest,
  mensajeDeError,
  esErrorDeAbort,
  quitarItem,
  resolverAmbiguo,
  type Candidato,
  type ItemAmbiguo,
  type ItemNoEncontrado,
  type Lista,
  normalizarTexto,
} from '../api';
import { IconoAlerta, IconoReintentar } from '../components/icons';
import { ImportarCsv } from '../components/ImportarCsv';
import { Interruptor } from '../components/Interruptor';
import { ListaEditable } from '../components/ListaEditable';
import { ResultadoComparacion } from '../components/ResultadoComparacion';
import { SelectorLocalidad } from '../components/SelectorLocalidad';
import { Boton, CajaError, clasesBoton, Spinner, Tarjeta, Titulo } from '../components/ui';
import { useLista } from '../context/ListaContext';
import { useTitulo } from '../hooks/useTitulo';

export function MiLista() {
  useTitulo('Mi lista');
  const { items, localidad, incluirPromos, setIncluirPromos, comparacion, guardarComparacion, reemplazarLista, aplicarResueltos } =
    useLista();
  const [comparando, setComparando] = useState(false);
  const [errorComparar, setErrorComparar] = useState<string | null>(null);

  const controlador = useRef<AbortController | null>(null);
  const tituloResultado = useRef<HTMLHeadingElement>(null);
  const enfocarResultado = useRef(false);

  // Si salimos de la pantalla con un pedido en vuelo, lo cancelamos.
  useEffect(() => () => controlador.current?.abort(), []);

  const comparar = useCallback(
    async (lista: Lista) => {
      if (lista.length === 0) return;
      controlador.current?.abort();
      const ac = new AbortController();
      controlador.current = ac;

      const request = construirRequestComparar(lista, localidad, incluirPromos);
      setComparando(true);
      setErrorComparar(null);
      try {
        const respuesta = await api.compararLista(request, { signal: ac.signal });
        if (ac.signal.aborted) return;
        enfocarResultado.current = true;
        guardarComparacion({ respuesta, firma: firmaRequest(request) });
        aplicarResueltos(respuesta);
      } catch (error) {
        if (ac.signal.aborted || esErrorDeAbort(error)) return;
        setErrorComparar(mensajeDeError(error));
      } finally {
        if (!ac.signal.aborted) setComparando(false);
      }
    },
    [localidad, incluirPromos, guardarComparacion, aplicarResueltos],
  );

  // Cuando llega un resultado nuevo, lo traemos a la vista y movemos el foco ahí (lectores de pantalla).
  useEffect(() => {
    if (!comparacion || !enfocarResultado.current) return;
    enfocarResultado.current = false;
    const titulo = tituloResultado.current;
    if (!titulo) return;
    const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    titulo.focus({ preventScroll: true });
    titulo.scrollIntoView({ behavior: reducido ? 'auto' : 'smooth', block: 'start' });
  }, [comparacion]);

  const firmaActual = useMemo(
    () => firmaRequest(construirRequestComparar(items, localidad, incluirPromos)),
    [items, localidad, incluirPromos],
  );
  const desactualizada = comparacion !== null && comparacion.firma !== firmaActual;

  const aplicarAmbiguos = (elecciones: { ambiguo: ItemAmbiguo; candidato: Candidato }[]) => {
    const nueva = elecciones.reduce<Lista>((lista, { ambiguo, candidato }) => resolverAmbiguo(lista, ambiguo, candidato), items);
    reemplazarLista(nueva);
    void comparar(nueva);
  };

  const quitarYRecomparar = (clave: string) => {
    const nueva = quitarItem(items, clave);
    reemplazarLista(nueva);
    if (nueva.length === 0) guardarComparacion(null);
    else void comparar(nueva);
  };

  const quitarAmbiguo = (a: ItemAmbiguo) =>
    quitarYRecomparar(claveItem({ ean: null, descripcion: normalizarTexto(a.q) }));
  const quitarNoEncontrado = (n: ItemNoEncontrado) =>
    quitarYRecomparar(claveItem({ ean: n.ean, descripcion: n.q ?? '' }));

  return (
    <div className="space-y-5">
      <Titulo subtitulo="Cargá lo que compraste este mes y te decimos en qué súper te conviene hacerlo.">
        Mi lista
      </Titulo>

      <ListaEditable />
      <ImportarCsv />

      <Tarjeta className="space-y-4 p-4">
        <SelectorLocalidad ayuda="Si lo dejás vacío, comparamos todas las sucursales de la provincia." />
        <Interruptor
          activado={incluirPromos}
          onCambio={setIncluirPromos}
          etiqueta="Incluir promociones"
          ayuda="Las promos pueden tener condiciones o vencer pronto. Sin ellas se compara con precio de lista."
        />
        <Boton
          variante="primario"
          tamano="lg"
          className="w-full"
          disabled={items.length === 0 || comparando}
          onClick={() => void comparar(items)}
        >
          {comparando ? (
            <>
              <Spinner className="border-brand-fg/40 border-t-brand-fg" />
              Comparando…
            </>
          ) : (
            'Comparar'
          )}
        </Boton>
        {items.length === 0 && (
          <p className="text-center text-sm text-muted">
            Agregá al menos un producto para comparar.{' '}
            <Link to="/" className="font-semibold text-brand-soft-fg underline underline-offset-2">
              Buscar productos
            </Link>
          </p>
        )}
      </Tarjeta>

      <div aria-live="polite" aria-busy={comparando}>
        {errorComparar && (
          <CajaError
            titulo="No pudimos comparar tu lista"
            mensaje={errorComparar}
            onReintentar={() => void comparar(items)}
          />
        )}
      </div>

      {comparacion && (
        <div className="space-y-5">
          {desactualizada && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warn-line bg-warn-soft px-3.5 py-3 text-sm text-warn-fg"
            >
              <p className="flex items-start gap-2">
                <IconoAlerta className="mt-0.5 shrink-0" width={18} height={18} />
                Cambiaste la lista, la localidad o las promociones: este resultado quedó viejo.
              </p>
              {items.length > 0 && (
                <Boton variante="secundario" tamano="sm" disabled={comparando} onClick={() => void comparar(items)}>
                  <IconoReintentar width={16} height={16} />
                  Volver a comparar
                </Boton>
              )}
            </div>
          )}
          <div className={desactualizada ? 'opacity-70' : undefined}>
            <ResultadoComparacion
              ref={tituloResultado}
              respuesta={comparacion.respuesta}
              lista={items}
              ocupado={comparando}
              onAplicarAmbiguos={aplicarAmbiguos}
              onQuitarAmbiguo={quitarAmbiguo}
              onQuitarNoEncontrado={quitarNoEncontrado}
            />
          </div>
        </div>
      )}

      {!comparacion && items.length > 0 && !comparando && !errorComparar && (
        <p className="text-center text-sm text-muted">
          Cuando quieras, tocá «Comparar» y te mostramos la mejor opción.{' '}
          <Link to="/" className={clasesBoton('fantasma', 'sm')}>
            Seguir buscando
          </Link>
        </p>
      )}
    </div>
  );
}
