import { useId } from 'react';
import { etiquetaLocalidad } from '../api';
import { useLista } from '../context/ListaContext';
import { useLocalidades } from '../hooks/useLocalidades';

/** Selector opcional de localidad (derivado de GET /sucursales). Se guarda en el contexto de la lista. */
export function SelectorLocalidad({ ayuda }: { ayuda?: string }) {
  const id = useId();
  const { localidad, setLocalidad } = useLista();
  const { opciones, cargando, error } = useLocalidades();

  // Si la localidad guardada ya no figura en la API, la mostramos igual para que no desaparezca en silencio.
  const lista =
    localidad && !opciones.some((o) => o.valor === localidad)
      ? [{ valor: localidad, etiqueta: etiquetaLocalidad(localidad) }, ...opciones]
      : opciones;

  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        Localidad <span className="font-normal text-muted">(opcional)</span>
      </label>
      <select
        id={id}
        value={localidad ?? ''}
        disabled={cargando && lista.length === 0}
        onChange={(e) => setLocalidad(e.target.value || null)}
        className="min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-fg"
      >
        <option value="">{cargando ? 'Cargando localidades…' : 'Todas las localidades'}</option>
        {lista.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.etiqueta}
          </option>
        ))}
      </select>
      {error ? (
        <p className="mt-1 text-xs text-muted">
          No pudimos cargar las localidades, pero podés seguir sin filtrar.
        </p>
      ) : (
        ayuda && <p className="mt-1 text-xs text-muted">{ayuda}</p>
      )}
    </div>
  );
}
