import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatCantidad, type Producto } from '../api';
import { useLista } from '../context/ListaContext';
import { useAvisoTemporal } from '../hooks/useAvisoTemporal';
import { CantidadStepper } from './CantidadStepper';
import { IconoCarrito, IconoCheck } from './icons';
import { Boton, Tarjeta } from './ui';

/** Panel «Agregar a mi lista» con cantidad y feedback visual. */
export function AgregarALista({ producto }: { producto: Pick<Producto, 'ean' | 'descripcion'> }) {
  const idCantidad = useId();
  const { agregar, cantidadDeEan } = useLista();
  const [cantidad, setCantidad] = useState(1);
  const [agregado, avisar] = useAvisoTemporal<number>(3500);
  const enLista = cantidadDeEan(producto.ean);

  return (
    <Tarjeta className="p-4">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <p id={idCantidad} className="mb-1 text-sm font-semibold">
            Cantidad
          </p>
          <CantidadStepper
            valor={cantidad}
            onCambio={setCantidad}
            etiqueta={`Cantidad de ${producto.descripcion}`}
          />
        </div>
        <Boton
          variante="primario"
          className="min-w-44 flex-1"
          onClick={() => {
            agregar({ ean: producto.ean, descripcion: producto.descripcion, cantidad });
            avisar(cantidad);
          }}
        >
          {agregado !== null ? <IconoCheck width={20} height={20} /> : <IconoCarrito width={20} height={20} />}
          Agregar a mi lista
        </Boton>
      </div>

      <p role="status" className="mt-3 min-h-5 text-sm">
        {agregado !== null ? (
          <span className="font-semibold text-brand-soft-fg">
            ¡Listo! Sumaste {formatCantidad(agregado)} a tu lista.{' '}
            <Link to="/lista" className="underline underline-offset-2">
              Ver mi lista
            </Link>
          </span>
        ) : enLista > 0 ? (
          <span className="text-muted">
            Ya tenés {formatCantidad(enLista)} en tu lista. Si agregás más, se suman.
          </span>
        ) : null}
      </p>
    </Tarjeta>
  );
}
