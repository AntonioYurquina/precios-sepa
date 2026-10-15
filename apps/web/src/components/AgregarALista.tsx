import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatCantidad, type Producto } from '../api';
import { useLista } from '../context/ListaContext';
import { useAvisoTemporal } from '../hooks/useAvisoTemporal';
import { CantidadStepper } from './CantidadStepper';
import { IconoCarrito, IconoCheck } from './icons';
import { Boton, CONTENEDOR, cx, Tarjeta } from './ui';

interface Props {
  producto: Pick<Producto, 'ean' | 'descripcion'>;
  /** `tarjeta`: panel dentro de la página (escritorio). `barra`: fija abajo, sobre la barra de pestañas (móvil). */
  variante: 'tarjeta' | 'barra';
  className?: string;
}

/** «Agregar a mi lista» con cantidad y feedback visual. */
export function AgregarALista({ producto, variante, className }: Props) {
  const { agregar, cantidadDeEan } = useLista();
  const [cantidad, setCantidad] = useState(1);
  const [agregado, avisar] = useAvisoTemporal<number>(3500);
  const enLista = cantidadDeEan(producto.ean);
  const esBarra = variante === 'barra';

  const boton = (
    <Boton
      variante="primario"
      tamano="lg"
      className={cx('flex-1', esBarra ? 'min-w-0 px-4' : 'w-full')}
      onClick={() => {
        agregar({ ean: producto.ean, descripcion: producto.descripcion, cantidad });
        avisar(cantidad);
      }}
    >
      {agregado !== null ? <IconoCheck width={20} height={20} /> : <IconoCarrito width={20} height={20} />}
      Agregar a mi lista
    </Boton>
  );

  const estado = (
    <p role="status" className={cx('text-sm', esBarra ? 'min-h-0' : 'mt-3 min-h-5')}>
      {agregado !== null ? (
        <span className="font-semibold text-brand-soft-fg">
          ¡Listo! Sumaste {formatCantidad(agregado)} a tu lista.{' '}
          <Link to="/lista" className="underline underline-offset-2">
            Ver mi lista
          </Link>
        </span>
      ) : enLista > 0 ? (
        <span className="text-muted">Ya tenés {formatCantidad(enLista)} en tu lista; si agregás más, se suman.</span>
      ) : null}
    </p>
  );

  if (esBarra) {
    const hayEstado = agregado !== null || enLista > 0;
    return (
      <div className={cx('barra-fija lg:hidden', className)}>
        <div className={cx(CONTENEDOR, 'py-2.5')}>
          {hayEstado && <div className="mb-1.5">{estado}</div>}
          {!hayEstado && <span role="status" className="sr-only" />}
          <div className="flex items-center gap-3">
            <CantidadStepper
              valor={cantidad}
              onCambio={setCantidad}
              etiqueta={`Cantidad de ${producto.descripcion}`}
            />
            {boton}
          </div>
        </div>
      </div>
    );
  }

  return (
    <Tarjeta className={cx('p-4', className)}>
      <h2 className="t-section">Sumalo a tu lista</h2>
      <div className="mt-3 flex items-center gap-3">
        <CantidadStepper valor={cantidad} onCambio={setCantidad} etiqueta={`Cantidad de ${producto.descripcion}`} />
        {boton}
      </div>
      {estado}
    </Tarjeta>
  );
}
