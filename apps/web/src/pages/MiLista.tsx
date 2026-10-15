import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  api,
  claveItem,
  construirRequestComparar,
  crearResultadoGuardado,
  deserializarResultado,
  evaluarVigencia,
  pluralizar,
  serializarResultado,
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
import { Onboarding } from '../components/lista/Onboarding';
import { ResultadoComparacion } from '../components/ResultadoComparacion';
import { SelectorLocalidad } from '../components/SelectorLocalidad';
import { Boton, CajaError, Spinner, Tarjeta, Titulo } from '../components/ui';
import { useLista } from '../context/ListaContext';
import { useTitulo } from '../hooks/useTitulo';
import { borrarStorage, escribirStorage, leerStorage } from '../lib/storage';

const CLAVE_RESULTADO = 'preciosya:resultado:v1';

export function MiLista() {
  useTitulo('Mi lista');
  const { items, localidad, incluirPromos, setIncluirPromos, comparacion, guardarComparacion, reemplazarLista, aplicarResueltos } =
    useLista();
  const [comparando, setComparando] = useState(false);
  const [errorComparar, setErrorComparar] = useState<string | null>(null);
  const [guardadoEn, setGuardadoEn] = useState<string | null>(null);

  const controlador = useRef<AbortController | null>(null);
  const tituloResultado = useRef<HTMLHeadingElement>(null);
  const enfocarResultado = useRef(false);

  // Al volver a la app recuperamos el último resultado guardado (si hay).
  useEffect(() => {
    if (comparacion) return;
    if (items.length === 0) {
      borrarStorage(CLAVE_RESULTADO);
      return;
    }
    const guardado = deserializarResultado(leerStorage(CLAVE_RESULTADO));
    if (!guardado) return;
    setGuardadoEn(guardado.guardadoEn);
    guardarComparacion({ respuesta: guardado.respuesta, firma: guardado.firma });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
        const firma = firmaRequest(request);
        const guardado = crearResultadoGuardado(respuesta, firma);
        escribirStorage(CLAVE_RESULTADO, serializarResultado(guardado));
        setGuardadoEn(guardado.guardadoEn);
        guardarComparacion({ respuesta, firma });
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
  const vigencia = useMemo(
    () => (comparacion && guardadoEn ? evaluarVigencia({ firma: comparacion.firma, guardadoEn }, firmaActual) : null),
    [comparacion, guardadoEn, firmaActual],
  );
  const desactualizada = comparacion !== null && (vigencia?.desactualizado ?? comparacion.firma !== firmaActual);
  const cambioLista = comparacion !== null && comparacion.firma !== firmaActual;

  const aplicarAmbiguos = (elecciones: { ambiguo: ItemAmbiguo; candidato: Candidato }[]) => {
    const nueva = elecciones.reduce<Lista>((lista, { ambiguo, candidato }) => resolverAmbiguo(lista, ambiguo, candidato), items);
    reemplazarLista(nueva);
    void comparar(nueva);
  };

  const quitarYRecomparar = (clave: string) => {
    const nueva = quitarItem(items, clave);
    reemplazarLista(nueva);
    if (nueva.length === 0) {
      guardarComparacion(null);
      borrarStorage(CLAVE_RESULTADO);
    }
    else void comparar(nueva);
  };

  const quitarAmbiguo = (a: ItemAmbiguo) =>
    quitarYRecomparar(claveItem({ ean: null, descripcion: normalizarTexto(a.q) }));
  const quitarNoEncontrado = (n: ItemNoEncontrado) =>
    quitarYRecomparar(claveItem({ ean: n.ean, descripcion: n.q ?? '' }));

  const cantidad = items.length;
  const textoBoton = comparando ? 'Comparando…' : cantidad > 0 ? `Comparar · ${pluralizar(cantidad, 'producto', 'productos')}` : 'Comparar';

  return (
    <div className="pb-24 lg:relative lg:left-1/2 lg:w-[min(1080px,calc(100vw-3rem))] lg:-translate-x-1/2 lg:pb-0">
      <Titulo subtitulo="Cargá lo que compraste este mes y te decimos en qué súper te conviene hacerlo.">
        Mi lista
      </Titulo>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-start">
        <div className="space-y-5">
          {cantidad === 0 && <Onboarding />}

          <section aria-labelledby="paso-lista" className="space-y-3">
            <h2 id="paso-lista" className="px-1 text-sm font-bold uppercase tracking-wide text-muted">
              1 · Armá tu lista
            </h2>
            <ListaEditable />
            <ImportarCsv />
          </section>

          <section aria-labelledby="paso-opciones" className="space-y-3">
            <h2 id="paso-opciones" className="px-1 text-sm font-bold uppercase tracking-wide text-muted">
              2 · Opciones
            </h2>
            <Tarjeta className="space-y-4 p-4">
              <SelectorLocalidad ayuda="Si lo dejás vacío, comparamos todas las sucursales de la provincia." />
              <Interruptor
                activado={incluirPromos}
                onCambio={setIncluirPromos}
                etiqueta="Incluir promociones"
                ayuda="Las promos pueden tener condiciones o vencer pronto. Sin ellas se compara con precio de lista."
              />
            </Tarjeta>
          </section>

          {/* Móvil: barra fija abajo. Escritorio: botón al final de la columna. */}
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 p-3 backdrop-blur lg:static lg:z-auto lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
            <div className="mx-auto max-w-[640px] lg:max-w-none">
              <Boton
                variante="primario"
                tamano="lg"
                className="w-full"
                disabled={cantidad === 0 || comparando}
                onClick={() => void comparar(items)}
              >
                {comparando && <Spinner className="border-brand-fg/40 border-t-brand-fg" />}
                {textoBoton}
              </Boton>
              {cantidad === 0 && (
                <p className="mt-2 text-center text-sm text-muted">
                  Agregá al menos un producto.{' '}
                  <Link to="/" className="font-semibold text-brand-soft-fg underline underline-offset-2">
                    Buscar productos
                  </Link>
                </p>
              )}
            </div>
          </div>
        </div>

        <section aria-labelledby="paso-resultado" className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:pr-1">
          <h2 id="paso-resultado" className="px-1 text-sm font-bold uppercase tracking-wide text-muted">
            3 · Resultado
          </h2>

          <div aria-live="polite" aria-busy={comparando}>
            {comparando && !comparacion && (
              <p role="status" className="px-1 text-sm text-muted">
                Comparando tu lista en todas las sucursales…
              </p>
            )}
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
                    {vigencia?.aviso ?? 'Cambiaste la lista, la localidad o las promociones: este resultado quedó viejo.'}
                  </p>
                  {cantidad > 0 && (
                    <Boton variante="secundario" tamano="sm" disabled={comparando} onClick={() => void comparar(items)}>
                      <IconoReintentar width={16} height={16} />
                      Volver a comparar
                    </Boton>
                  )}
                </div>
              )}
              <div className={cambioLista ? 'opacity-70' : undefined}>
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

          {!comparacion && !comparando && !errorComparar && (
            <p className="rounded-2xl border border-dashed border-line p-4 text-center text-sm text-muted">
              {cantidad > 0
                ? 'Cuando quieras, tocá «Comparar» y acá te mostramos la mejor opción.'
                : 'Tu resultado va a aparecer acá.'}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
