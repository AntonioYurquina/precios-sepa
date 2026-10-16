import { api, formatFecha } from '../api';
import { URL_OPINIONES } from '../demo';
import { useFetch } from '../hooks/useFetch';
import { CONTENEDOR, cx } from './ui';

/** Aviso fijo de la versión de prueba: qué es, de cuándo son los datos y cómo dar una opinión. */
export function BannerDemo() {
  const { data } = useFetch((signal) => api.health({ signal }), []);
  const fecha = formatFecha(data?.ultima_fecha);

  return (
    <div role="note" className="border-b border-warn-line bg-warn-soft text-warn-fg">
      <div className={cx(CONTENEDOR, 'flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-xs leading-snug sm:text-sm')}>
        <p>
          <strong>Versión de prueba.</strong> Captura congelada con datos reales de SEPA{fecha ? ` al ${fecha}` : ''}: los
          precios no se actualizan y la búsqueda es simplificada.
        </p>
        <a
          href={URL_OPINIONES}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 font-semibold underline underline-offset-2"
        >
          Dejar una opinión
        </a>
      </div>
    </div>
  );
}
