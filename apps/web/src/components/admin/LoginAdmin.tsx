import { useId, useState, type FormEvent } from 'react';
import { Boton, CajaError, Tarjeta } from '../ui';

interface Props {
  verificando: boolean;
  error: string | null;
  onEntrar: (token: string, recordar: boolean) => void;
}

/** Puerta de entrada: el token se valida contra `GET /admin/estado` y nunca viaja en la URL. */
export function LoginAdmin({ verificando, error, onEntrar }: Props) {
  const idToken = useId();
  const idRecordar = useId();
  const [token, setToken] = useState('');
  const [recordar, setRecordar] = useState(false);

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    onEntrar(token, recordar);
  };

  return (
    <Tarjeta className="p-4 sm:p-5">
      <form onSubmit={enviar} className="space-y-4" aria-busy={verificando}>
        <div>
          <label htmlFor={idToken} className="block text-sm font-semibold">
            Token de administración
          </label>
          <input
            id={idToken}
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            aria-invalid={error ? true : undefined}
            className="mt-1.5 min-h-12 w-full rounded-xl border border-line bg-surface px-3 text-base text-fg"
          />
        </div>

        <div className="flex min-h-11 items-center gap-3">
          <input
            id={idRecordar}
            type="checkbox"
            checked={recordar}
            onChange={(e) => setRecordar(e.target.checked)}
            className="size-5 shrink-0 accent-[var(--brand)]"
          />
          <label htmlFor={idRecordar} className="text-sm">
            Recordar en este navegador
          </label>
        </div>

        {error && <CajaError titulo="No pudimos entrar" mensaje={error} />}

        <Boton type="submit" variante="primario" tamano="lg" className="w-full" disabled={verificando}>
          {verificando ? 'Verificando…' : 'Entrar'}
        </Boton>
      </form>
    </Tarjeta>
  );
}
