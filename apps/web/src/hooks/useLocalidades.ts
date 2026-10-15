import { useEffect, useState } from 'react';
import { api, localidadesDeSucursales, mensajeDeError, type OpcionLocalidad } from '../api';

/** Las localidades no cambian durante la sesión: se piden una sola vez. */
let cache: OpcionLocalidad[] | null = null;
let enCurso: Promise<OpcionLocalidad[]> | null = null;

function cargar(): Promise<OpcionLocalidad[]> {
  if (cache) return Promise.resolve(cache);
  enCurso ??= api
    .listarSucursales()
    .then((sucursales) => {
      cache = localidadesDeSucursales(sucursales);
      return cache;
    })
    .finally(() => {
      enCurso = null;
    });
  return enCurso;
}

export interface EstadoLocalidades {
  opciones: OpcionLocalidad[];
  cargando: boolean;
  error: string | null;
}

export function useLocalidades(): EstadoLocalidades {
  const [estado, setEstado] = useState<EstadoLocalidades>({
    opciones: cache ?? [],
    cargando: cache === null,
    error: null,
  });

  useEffect(() => {
    if (cache) return;
    let vigente = true;
    cargar().then(
      (opciones) => vigente && setEstado({ opciones, cargando: false, error: null }),
      (error: unknown) => vigente && setEstado({ opciones: [], cargando: false, error: mensajeDeError(error) }),
    );
    return () => {
      vigente = false;
    };
  }, []);

  return estado;
}
