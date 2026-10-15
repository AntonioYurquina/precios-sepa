import { useEffect, useId, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, pluralizar } from '../api';
import { IconoBuscar, IconoCarrito, IconoCerrar } from '../components/icons';
import { ResultadoProducto } from '../components/ResultadoProducto';
import { CajaError, Esqueletos, EstadoVacio, Titulo } from '../components/ui';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useFetch } from '../hooks/useFetch';
import { useTitulo } from '../hooks/useTitulo';

const MIN_CARACTERES = 2;
const DEBOUNCE_MS = 300;

export function Buscar() {
  useTitulo();
  const idInput = useId();
  const [params, setParams] = useSearchParams();
  // La búsqueda vive en la URL (?q=): al volver desde un producto se conserva.
  const qUrl = params.get('q') ?? '';
  const [texto, setTexto] = useState(qUrl);
  const q = useDebouncedValue(texto.trim(), DEBOUNCE_MS);

  useEffect(() => {
    if (q === qUrl.trim()) return;
    setParams(q ? { q } : {}, { replace: true });
    // Solo reaccionamos al valor ya «debounceado»; qUrl cambia como consecuencia.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const consulta = q.length >= MIN_CARACTERES ? q : null;
  const { data, error, cargando, recargar } = useFetch(
    (signal) => api.buscarProductos(consulta ?? '', { signal }),
    [consulta],
    { habilitado: consulta !== null },
  );

  const escribiendo = texto.trim() !== q;

  return (
    <div>
      <Titulo subtitulo="Buscá por nombre, marca o código de barras y mirá dónde está más barato.">
        ¿Qué querés comprar?
      </Titulo>

      <form role="search" onSubmit={(e) => e.preventDefault()} className="relative">
        <label htmlFor={idInput} className="sr-only">
          Buscar productos
        </label>
        <IconoBuscar className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
        <input
          id={idInput}
          type="search"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Ej.: leche, yerba mate, 7790…"
          autoComplete="off"
          autoCapitalize="none"
          enterKeyHint="search"
          className="min-h-13 w-full rounded-2xl border border-line bg-surface pl-11 pr-11 text-base shadow-card placeholder:text-muted/80"
        />
        {texto && (
          <button
            type="button"
            onClick={() => setTexto('')}
            aria-label="Borrar búsqueda"
            className="absolute right-1.5 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-fg"
          >
            <IconoCerrar width={18} height={18} />
          </button>
        )}
      </form>

      <div className="mt-5" aria-busy={cargando || escribiendo}>
        {consulta === null ? (
          texto.trim().length > 0 ? (
            <p className="px-1 text-sm text-muted">Escribí al menos {MIN_CARACTERES} letras para buscar.</p>
          ) : (
            <EstadoVacio icono={<IconoBuscar width={24} height={24} />} titulo="Empezá escribiendo arriba">
              <p>Probá con «leche», «fideos» o pegá el código de barras.</p>
              <p className="mt-3">
                ¿Ya tenés tu lista del mes?{' '}
                <Link to="/lista" className="inline-flex items-center gap-1 font-semibold text-brand-soft-fg underline underline-offset-2">
                  <IconoCarrito width={16} height={16} />
                  Cargala en Mi lista
                </Link>
              </p>
            </EstadoVacio>
          )
        ) : error ? (
          <CajaError titulo="No pudimos buscar" mensaje={error} onReintentar={recargar} />
        ) : cargando && !data ? (
          <Esqueletos />
        ) : data && data.length === 0 ? (
          <EstadoVacio titulo={`No encontramos resultados para «${consulta}»`}>
            Revisá la ortografía o probá con una palabra más corta (por ejemplo, solo la marca).
          </EstadoVacio>
        ) : data ? (
          <>
            <p role="status" className="mb-3 px-1 text-sm text-muted">
              {pluralizar(data.length, 'resultado', 'resultados')} para «{consulta}»
            </p>
            <ul className={`space-y-3 transition-opacity ${cargando ? 'opacity-60' : ''}`}>
              {data.map((p) => (
                <ResultadoProducto key={p.ean} producto={p} />
              ))}
            </ul>
          </>
        ) : null}
      </div>
    </div>
  );
}
