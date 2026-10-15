import { api, formatFecha } from '../api';
import { useFetch } from '../hooks/useFetch';

/** Pie de página: atribución CC BY 4.0 + fecha de los datos (si la API responde). */
export function Footer() {
  // Si /health falla, simplemente no mostramos la fecha: el resto de la página sigue andando.
  const { data } = useFetch((signal) => api.health({ signal }), []);
  const fecha = formatFecha(data?.ultima_fecha);

  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto max-w-[640px] space-y-1 px-4 py-5 text-xs leading-relaxed text-muted">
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
        {fecha && <p>Datos al {fecha}</p>}
      </div>
    </footer>
  );
}
