import { useEffect, useId, useState } from 'react';
import { CANTIDAD_MAX, formatCantidad, parseCantidad } from '../api';
import { IconoMas, IconoMenos } from './icons';

interface Props {
  valor: number;
  onCambio: (cantidad: number) => void;
  /** Texto accesible, por ejemplo «Cantidad de Leche entera». */
  etiqueta: string;
  className?: string;
}

const BOTON =
  'flex size-11 shrink-0 items-center justify-center text-fg transition-colors hover:bg-surface-2 ' +
  'disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent';

/** Control de cantidad: − / campo editable (acepta coma decimal) / +. */
export function CantidadStepper({ valor, onCambio, etiqueta, className }: Props) {
  const idError = useId();
  const [texto, setTexto] = useState(formatCantidad(valor));
  const [invalido, setInvalido] = useState(false);

  // Si la cantidad cambia desde afuera (botones, otra pestaña), reflejarla en el campo.
  useEffect(() => {
    setTexto(formatCantidad(valor));
    setInvalido(false);
  }, [valor]);

  const confirmar = () => {
    const n = parseCantidad(texto);
    if (n === null) {
      setInvalido(true);
      setTexto(formatCantidad(valor));
      return;
    }
    setInvalido(false);
    setTexto(formatCantidad(n));
    if (n !== valor) onCambio(n);
  };

  return (
    <div className={className}>
      <div
        role="group"
        aria-label={etiqueta}
        className="inline-flex items-center overflow-hidden rounded-xl border border-line bg-surface"
      >
        <button
          type="button"
          className={BOTON}
          aria-label="Restar uno"
          disabled={valor <= 1}
          onClick={() => onCambio(Math.max(1, Math.round((valor - 1) * 1000) / 1000))}
        >
          <IconoMenos width={18} height={18} />
        </button>
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          aria-label={etiqueta}
          aria-invalid={invalido || undefined}
          aria-describedby={invalido ? idError : undefined}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onBlur={confirmar}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              confirmar();
            }
          }}
          className="tabular h-11 w-14 border-x border-line bg-transparent text-center font-semibold outline-offset-[-3px]"
        />
        <button
          type="button"
          className={BOTON}
          aria-label="Sumar uno"
          disabled={valor >= CANTIDAD_MAX}
          onClick={() => onCambio(Math.min(CANTIDAD_MAX, Math.round((valor + 1) * 1000) / 1000))}
        >
          <IconoMas width={18} height={18} />
        </button>
      </div>
      {invalido && (
        <p id={idError} role="alert" className="mt-1 text-xs text-danger-fg">
          Ingresá un número mayor a 0.
        </p>
      )}
    </div>
  );
}
