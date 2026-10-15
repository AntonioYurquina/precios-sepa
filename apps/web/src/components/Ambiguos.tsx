import { useState } from 'react';
import { formatCantidad, normalizarTexto, type Candidato, type ItemAmbiguo } from '../api';
import { IconoAlerta } from './icons';
import { Boton } from './ui';

interface Props {
  ambiguos: ItemAmbiguo[];
  ocupado: boolean;
  /** Aplica las elecciones a la lista y vuelve a comparar. */
  onAplicar: (elecciones: { ambiguo: ItemAmbiguo; candidato: Candidato }[]) => void;
  /** Saca el ítem de la lista y vuelve a comparar. */
  onQuitar: (ambiguo: ItemAmbiguo) => void;
}

/** Selector de candidatos para los ítems que el servidor no pudo resolver con seguridad. */
export function Ambiguos({ ambiguos, ocupado, onAplicar, onQuitar }: Props) {
  // Elección por pregunta (clave: q normalizada) -> EAN del candidato.
  const [elegidos, setElegidos] = useState<Record<string, string>>({});
  const clave = (a: ItemAmbiguo) => normalizarTexto(a.q);

  const elecciones = ambiguos.flatMap((ambiguo) => {
    const ean = elegidos[clave(ambiguo)];
    const candidato = ambiguo.candidatos.find((c) => c.ean === ean);
    return candidato ? [{ ambiguo, candidato }] : [];
  });

  return (
    <section
      aria-labelledby="titulo-ambiguos"
      className="rounded-2xl border border-warn-line bg-warn-soft p-4 text-warn-fg"
    >
      <h2 id="titulo-ambiguos" className="flex items-center gap-2 text-lg font-bold">
        <IconoAlerta width={20} height={20} />
        Necesitamos que elijas {ambiguos.length === 1 ? 'un producto' : `${ambiguos.length} productos`}
      </h2>
      <p className="mt-1 text-sm">
        No estamos seguros de cuál querías en {ambiguos.length === 1 ? 'este caso' : 'estos casos'}. Hasta que elijas, no
        entran en los totales.
      </p>

      <div className="mt-3 space-y-3">
        {ambiguos.map((ambiguo) => {
          const k = clave(ambiguo);
          return (
            <fieldset key={k} className="rounded-xl bg-surface p-3 text-fg">
              <legend className="px-1 text-sm font-semibold">
                «{ambiguo.q}» <span className="font-normal text-muted">× {formatCantidad(ambiguo.cantidad)}</span>
              </legend>
              {ambiguo.candidatos.length === 0 ? (
                <p className="text-sm text-muted">No encontramos candidatos para este texto.</p>
              ) : (
                <div className="space-y-1">
                  {ambiguo.candidatos.map((c) => {
                    const id = `amb-${k}-${c.ean}`;
                    return (
                      <label
                        key={c.ean}
                        htmlFor={id}
                        className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg px-2 py-2 hover:bg-surface-2 has-[:checked]:bg-brand-soft has-[:checked]:text-brand-soft-fg"
                      >
                        <input
                          id={id}
                          type="radio"
                          name={`amb-${k}`}
                          value={c.ean}
                          checked={elegidos[k] === c.ean}
                          onChange={() => setElegidos((prev) => ({ ...prev, [k]: c.ean }))}
                          className="mt-1 size-4 shrink-0 accent-[var(--brand)]"
                        />
                        <span className="min-w-0 text-sm">
                          <span className="block font-medium break-words">{c.descripcion}</span>
                          <span className="block font-mono text-xs text-muted">EAN {c.ean}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
              <Boton variante="fantasma" tamano="sm" className="mt-1" onClick={() => onQuitar(ambiguo)} disabled={ocupado}>
                Ninguno: quitar de mi lista
              </Boton>
            </fieldset>
          );
        })}
      </div>

      <Boton
        variante="primario"
        className="mt-4 w-full sm:w-auto"
        disabled={elecciones.length === 0 || ocupado}
        onClick={() => onAplicar(elecciones)}
      >
        {ocupado
          ? 'Comparando…'
          : elecciones.length === 0
            ? 'Elegí una opción para seguir'
            : `Aplicar ${elecciones.length === 1 ? 'la elección' : `las ${elecciones.length} elecciones`} y volver a comparar`}
      </Boton>
    </section>
  );
}
