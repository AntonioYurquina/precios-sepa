import { etiquetaNoEncontrado, formatCantidad, type ItemNoEncontrado } from '../api';
import { IconoAlerta } from './icons';
import { Boton, Tarjeta } from './ui';

interface Props {
  items: ItemNoEncontrado[];
  /** Descripción que tenemos en la lista para ese ítem (si el servidor solo devolvió el EAN). */
  descripcionDe: (item: ItemNoEncontrado) => string | null;
  ocupado: boolean;
  onQuitar: (item: ItemNoEncontrado) => void;
}

export function NoEncontrados({ items, descripcionDe, ocupado, onQuitar }: Props) {
  return (
    <section aria-labelledby="titulo-no-encontrados" className="space-y-2">
      <h2 id="titulo-no-encontrados" className="flex items-center gap-2 text-lg font-bold">
        <IconoAlerta width={20} height={20} className="text-warn-fg" />
        No encontramos {items.length === 1 ? 'este producto' : `estos ${items.length} productos`}
      </h2>
      <p className="text-sm text-muted">
        No aparecen en ninguna sucursal de la base y no entran en los totales. Revisá el código o el nombre, o sacalos de
        la lista.
      </p>
      <Tarjeta>
        <ul className="divide-y divide-line">
          {items.map((it, i) => {
            const descripcion = descripcionDe(it);
            return (
              <li key={`${it.ean ?? it.q}-${i}`} className="flex items-center justify-between gap-3 p-3.5">
                <div className="min-w-0 text-sm">
                  <p className="font-semibold break-words">{descripcion ?? etiquetaNoEncontrado(it)}</p>
                  <p className="text-xs text-muted">
                    × {formatCantidad(it.cantidad)}
                    {it.ean && descripcion && (
                      <>
                        {' · EAN '}
                        <span className="font-mono">{it.ean}</span>
                      </>
                    )}
                  </p>
                </div>
                <Boton variante="fantasma" tamano="sm" disabled={ocupado} onClick={() => onQuitar(it)}>
                  Quitar
                </Boton>
              </li>
            );
          })}
        </ul>
      </Tarjeta>
    </section>
  );
}
