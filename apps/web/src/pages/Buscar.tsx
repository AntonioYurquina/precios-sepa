import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  agregarReciente,
  api,
  deserializarRecientes,
  LIMITE_INICIAL,
  ordenarProductos,
  parseOrden,
  pluralizar,
  puedeVerMas,
  quitarReciente,
  serializarRecientes,
  siguienteLimite,
  type OrdenBusqueda,
} from '../api';
import { BusquedasRecientes, ChipsCategorias } from '../components/ChipsBusqueda';
import { IconoBuscar, IconoCarrito, IconoCerrar } from '../components/icons';
import { ResultadoProducto } from '../components/ResultadoProducto';
import { Boton, CajaError, clasesBoton, Esqueletos, EstadoVacio, Spinner, Tarjeta } from '../components/ui';
import { useLista } from '../context/ListaContext';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useFetch } from '../hooks/useFetch';
import { useTitulo } from '../hooks/useTitulo';
import { escribirStorage, leerStorage } from '../lib/storage';

const MIN_CARACTERES = 2;
const DEBOUNCE_MS = 300;
const CLAVE_RECIENTES = 'preciosya:recientes:v1';

const OPCIONES_ORDEN: { valor: OrdenBusqueda; etiqueta: string }[] = [
  { valor: 'relevancia', etiqueta: 'Relevancia' },
  { valor: 'precio', etiqueta: 'Más barato' },
];

function esCampoDeTexto(destino: EventTarget | null): boolean {
  if (!(destino instanceof HTMLElement)) return false;
  return destino.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(destino.tagName);
}

export function Buscar() {
  useTitulo();
  const idInput = useId();
  const input = useRef<HTMLInputElement>(null);
  const { items } = useLista();
  const [params, setParams] = useSearchParams();

  // La búsqueda y el orden viven en la URL: al volver desde un producto se conservan.
  const qUrl = params.get('q') ?? '';
  const orden = parseOrden(params.get('orden'));
  const [texto, setTexto] = useState(qUrl);
  const [forzada, setForzada] = useState<string | null>(null); // chips y recientes buscan sin esperar el debounce
  const debounced = useDebouncedValue(texto.trim(), DEBOUNCE_MS);
  const q = forzada ?? debounced;
  const consulta = q.length >= MIN_CARACTERES ? q : null;

  // «Ver más» sube el límite, pero solo vale para la consulta en la que se pidió.
  const [pedido, setPedido] = useState<{ q: string; limite: number }>({ q: '', limite: LIMITE_INICIAL });
  const limite = pedido.q === consulta ? pedido.limite : LIMITE_INICIAL;

  const { data, error, cargando, recargar } = useFetch(
    (signal) => api.buscarProductos(consulta ?? '', { signal, limit: limite }),
    [consulta, limite],
    { habilitado: consulta !== null },
  );

  // --- URL ---------------------------------------------------------------
  useEffect(() => {
    const siguiente: Record<string, string> = {};
    if (q) siguiente.q = q;
    if (orden !== 'relevancia') siguiente.orden = orden;
    if (new URLSearchParams(siguiente).toString() === params.toString()) return;
    setParams(siguiente, { replace: true });
    // Solo reaccionamos a la consulta ya resuelta; qUrl cambia como consecuencia.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const cambiarOrden = (nuevo: OrdenBusqueda) => {
    const siguiente: Record<string, string> = {};
    if (q) siguiente.q = q;
    if (nuevo !== 'relevancia') siguiente.orden = nuevo;
    setParams(siguiente, { replace: true });
  };

  // --- Recientes ---------------------------------------------------------
  const [recientes, setRecientes] = useState<string[]>(() => deserializarRecientes(leerStorage(CLAVE_RECIENTES)));
  const ultimaRegistrada = useRef<string | null>(null);

  useEffect(() => {
    escribirStorage(CLAVE_RECIENTES, serializarRecientes(recientes));
  }, [recientes]);

  useEffect(() => {
    // Solo se recuerdan las búsquedas que dieron resultados.
    if (!consulta || cargando || !data || data.length === 0 || ultimaRegistrada.current === consulta) return;
    ultimaRegistrada.current = consulta;
    setRecientes((previas) => agregarReciente(previas, consulta));
  }, [consulta, cargando, data]);

  // --- Atajo «/» para ir a la búsqueda ----------------------------------
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || esCampoDeTexto(e.target)) return;
      e.preventDefault();
      input.current?.focus();
      input.current?.select();
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, []);

  const buscar = (nueva: string) => {
    setTexto(nueva);
    setForzada(nueva);
    input.current?.focus();
  };

  const visibles = useMemo(() => (data ? ordenarProductos(data, orden) : []), [data, orden]);
  const escribiendo = texto.trim() !== q;
  const hayMas = data ? puedeVerMas(data.length, limite) : false;

  return (
    <div>
      <div className="mx-auto max-w-2xl">
        {consulta === null ? (
          <div className="pb-5 pt-2 text-center lg:pb-7 lg:pt-4">
            <p className="t-kicker text-brand-soft-fg">Supermercados de Salta · datos abiertos SEPA</p>
            <h1 className="t-display mt-2">¿Dónde conviene comprar?</h1>
            <p className="mx-auto mt-3 max-w-xl text-base text-muted lg:text-lg">
              Buscá un producto y compará precios entre cadenas, o cargá tu lista del mes y te decimos a qué súper ir.
            </p>
          </div>
        ) : (
          <h1 className="sr-only">Buscar productos</h1>
        )}

        <form role="search" onSubmit={(e) => e.preventDefault()} className="relative">
          <label htmlFor={idInput} className="sr-only">
            Buscar productos
          </label>
          <IconoBuscar
            width={22}
            height={22}
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            ref={input}
            id={idInput}
            type="search"
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
              setForzada(null);
            }}
            placeholder="Leche, yerba mate, código de barras…"
            autoComplete="off"
            autoCapitalize="none"
            enterKeyHint="search"
            className="min-h-14 w-full rounded-2xl border border-line-strong bg-surface pl-12 pr-14 text-base shadow-pop transition-colors placeholder:text-muted/80 hover:border-brand focus:border-brand"
          />
          {texto ? (
            <button
              type="button"
              onClick={() => {
                setTexto('');
                setForzada(null);
                input.current?.focus();
              }}
              aria-label="Borrar búsqueda"
              className="absolute right-1.5 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-fg"
            >
              <IconoCerrar width={18} height={18} />
            </button>
          ) : (
            <kbd
              aria-hidden="true"
              className="pointer-events-none absolute right-4 top-1/2 hidden -translate-y-1/2 rounded-md border border-line bg-surface-2 px-2 py-0.5 font-mono text-xs text-muted lg:block"
            >
              /
            </kbd>
          )}
        </form>
      </div>

      {consulta === null ? (
        <div className="mx-auto mt-6 max-w-2xl space-y-6">
          {texto.trim().length > 0 && (
            <p role="status" className="px-1 text-sm text-muted">
              Escribí al menos {MIN_CARACTERES} letras para buscar.
            </p>
          )}

          <BusquedasRecientes
            recientes={recientes}
            onElegir={buscar}
            onQuitar={(r) => setRecientes((previas) => quitarReciente(previas, r))}
            onBorrarTodo={() => setRecientes([])}
          />

          <ChipsCategorias onElegir={buscar} />

          <Tarjeta className="flex flex-wrap items-center gap-4 border-brand/30 bg-brand-soft p-4 text-brand-soft-fg">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand text-brand-fg">
              <IconoCarrito width={24} height={24} />
            </span>
            <div className="min-w-0 flex-1 basis-56">
              <p className="t-section text-fg">¿Tenés tu lista del mes?</p>
              <p className="text-sm">
                {items.length > 0
                  ? `Tenés ${pluralizar(items.length, 'producto', 'productos')} en tu lista. Comparala y mirá dónde conviene.`
                  : 'Importala en CSV o armala a mano y compará todo junto en un solo paso.'}
              </p>
            </div>
            <Link to="/lista" className={clasesBoton('primario')}>
              {items.length > 0 ? 'Ir a mi lista' : 'Armar mi lista'}
            </Link>
          </Tarjeta>
        </div>
      ) : (
        <div className="mt-6" aria-busy={cargando || escribiendo}>
          {error ? (
            <div className="mx-auto max-w-2xl">
              <CajaError titulo="No pudimos buscar" mensaje={error} onReintentar={recargar} />
            </div>
          ) : cargando && !data ? (
            <Esqueletos cantidad={6} className="lg:grid-cols-2" />
          ) : data && data.length === 0 ? (
            <div className="mx-auto max-w-2xl space-y-5">
              <EstadoVacio icono={<IconoBuscar width={24} height={24} />} titulo={`No encontramos «${consulta}»`}>
                Revisá la ortografía o probá con una palabra más corta (por ejemplo, solo la marca).
              </EstadoVacio>
              <ChipsCategorias onElegir={buscar} />
            </div>
          ) : data ? (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <p role="status" className="px-1 text-sm text-muted">
                  {pluralizar(visibles.length, 'resultado', 'resultados')} para «{consulta}»
                </p>
                <div
                  role="group"
                  aria-label="Ordenar resultados"
                  className="inline-flex rounded-xl border border-line bg-surface p-1 shadow-card"
                >
                  {OPCIONES_ORDEN.map((o) => (
                    <button
                      key={o.valor}
                      type="button"
                      aria-pressed={orden === o.valor}
                      onClick={() => cambiarOrden(o.valor)}
                      className={
                        'min-h-9 rounded-lg px-3.5 text-sm font-semibold transition-colors ' +
                        (orden === o.valor ? 'bg-brand text-brand-fg' : 'text-fg hover:bg-surface-2')
                      }
                    >
                      {o.etiqueta}
                    </button>
                  ))}
                </div>
              </div>

              <ul className={'grid grid-cols-1 gap-3 transition-opacity lg:grid-cols-2 ' + (cargando ? 'opacity-70' : '')}>
                {visibles.map((p) => (
                  <ResultadoProducto key={p.ean} producto={p} />
                ))}
              </ul>

              {hayMas && (
                <div className="mt-5 text-center">
                  <Boton
                    variante="secundario"
                    tamano="lg"
                    onClick={() => setPedido({ q: consulta, limite: siguienteLimite(limite) })}
                    disabled={cargando}
                    className="w-full sm:w-auto sm:min-w-56"
                  >
                    {cargando ? (
                      <>
                        <Spinner /> Cargando más…
                      </>
                    ) : (
                      'Ver más resultados'
                    )}
                  </Boton>
                </div>
              )}
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}
