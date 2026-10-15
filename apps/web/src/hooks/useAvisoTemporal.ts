import { useCallback, useEffect, useRef, useState } from 'react';

/** Un valor que se apaga solo después de `ms` (para «¡Copiado!», «Agregado», etc.). */
export function useAvisoTemporal<T>(ms = 2200): [T | null, (valor: T) => void] {
  const [valor, setValor] = useState<T | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const mostrar = useCallback(
    (nuevo: T) => {
      window.clearTimeout(timer.current);
      setValor(nuevo);
      timer.current = window.setTimeout(() => setValor(null), ms);
    },
    [ms],
  );

  useEffect(() => () => window.clearTimeout(timer.current), []);
  return [valor, mostrar];
}
