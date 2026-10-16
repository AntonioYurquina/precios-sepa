import { Link } from 'react-router-dom';
import { api, formatFecha } from '../api';
import { ES_DEMO } from '../demo';
import { useFetch } from '../hooks/useFetch';
import { CONTENEDOR, cx } from './ui';

/** Pie de página: atribución CC BY 4.0 + fecha de los datos (si la API responde) + acceso discreto a Administración. */
export function Footer() {
  // Si /health falla, simplemente no mostramos la fecha: el resto de la página sigue andando.
  const { data } = useFetch((signal) => api.health({ signal }), []);
  const fecha = formatFecha(data?.ultima_fecha);

  return (
    // En móvil dejamos lugar para la barra de pestañas inferior.
    <footer className="border-t border-line bg-surface pb-[var(--tabbar-h)] lg:pb-0">
      <div className={cx(CONTENEDOR, 'space-y-1 py-5 text-xs leading-relaxed text-muted')}>
        <p>
          Fuente: Precios Claros – Base SEPA, Secretaría de Comercio (
          <a
            href="https://datos.produccion.gob.ar/dataset/sepa-precios"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:text-fg"
          >
            datos.produccion.gob.ar
          </a>
          ), CC BY 4.0
        </p>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {fecha && <span>Datos al {fecha}</span>}
          {ES_DEMO ? (
            <span>PreciosYa es un nombre provisorio, sin vínculo ni aval del Gobierno Nacional ni de las cadenas.</span>
          ) : (
            <Link to="/admin" className="underline underline-offset-2 opacity-80 hover:text-fg hover:opacity-100">
              Administración
            </Link>
          )}
        </p>
      </div>
    </footer>
  );
}
