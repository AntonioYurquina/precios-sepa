import { useCallback, useEffect, useRef, useState } from 'react';
import {
  api,
  clasificarErrorAdmin,
  detectarFinDeCorrida,
  esErrorDeAbort,
  intervaloPolling,
  mensajeErrorAdmin,
  type EstadoAdmin,
  type TipoErrorAdmin,
} from '../api';
import { useAvisoTemporal } from './useAvisoTemporal';

const CLAVE_TOKEN = 'preciosya.admin.token';

export interface AvisoAdmin {
  tono: 'ok' | 'error' | 'info';
  texto: string;
}

export interface ErrorPanel {
  tipo: TipoErrorAdmin;
  mensaje: string;
}

// El token vive solo en el almacenamiento del navegador; nunca en la URL ni en logs.
function leerToken(): string | null {
  try {
    const t = window.sessionStorage.getItem(CLAVE_TOKEN);
    if (t) return t;
  } catch {
    /* sin sessionStorage */
  }
  try {
    return window.localStorage.getItem(CLAVE_TOKEN) || null;
  } catch {
    return null;
  }
}

function borrarToken(): void {
  try {
    window.sessionStorage.removeItem(CLAVE_TOKEN);
  } catch {
    /* nada que borrar */
  }
  try {
    window.localStorage.removeItem(CLAVE_TOKEN);
  } catch {
    /* nada que borrar */
  }
}

function guardarToken(token: string, recordar: boolean): void {
  borrarToken();
  try {
    (recordar ? window.localStorage : window.sessionStorage).setItem(CLAVE_TOKEN, token);
  } catch {
    /* modo privado o bloqueado: la sesión dura lo que dure la pestaña en memoria */
  }
}

export function useAdmin() {
  const [token, setToken] = useState<string | null>(() => leerToken());
  const [estado, setEstado] = useState<EstadoAdmin | null>(null);
  const [errorLogin, setErrorLogin] = useState<string | null>(null);
  const [errorPanel, setErrorPanel] = useState<ErrorPanel | null>(null);
  const [verificando, setVerificando] = useState(false);
  const [iniciando, setIniciando] = useState(false);
  const [pulso, setPulso] = useState(0);
  const [ahora, setAhora] = useState(() => Date.now());
  const [aviso, mostrarAviso] = useAvisoTemporal<AvisoAdmin>(9000);
  const estadoRef = useRef<EstadoAdmin | null>(null);

  const cerrarSesion = useCallback((mensaje?: string) => {
    borrarToken();
    estadoRef.current = null;
    setToken(null);
    setEstado(null);
    setErrorPanel(null);
    setErrorLogin(mensaje ?? null);
  }, []);

  const consultar = useCallback(
    async (tk: string, signal?: AbortSignal): Promise<void> => {
      try {
        const nuevo = await api.estadoAdmin(tk, { signal });
        if (signal?.aborted) return;
        const fin = detectarFinDeCorrida(estadoRef.current, nuevo);
        estadoRef.current = nuevo;
        setEstado(nuevo);
        setAhora(Date.now());
        setErrorPanel(null);
        if (fin) mostrarAviso({ tono: fin.resultado, texto: fin.mensaje });
      } catch (e) {
        if (signal?.aborted || esErrorDeAbort(e)) return;
        const tipo = clasificarErrorAdmin(e);
        if (tipo === 'token') cerrarSesion(mensajeErrorAdmin(e));
        else setErrorPanel({ tipo, mensaje: mensajeErrorAdmin(e) });
      }
    },
    [cerrarSesion, mostrarAviso],
  );

  // Polling: 2 s mientras corre una actualización, 30 s en reposo; en pausa con la pestaña oculta.
  useEffect(() => {
    if (!token) return;
    const controlador = new AbortController();
    let cancelado = false;
    let timer: number | undefined;

    const ciclo = async () => {
      window.clearTimeout(timer);
      if (cancelado) return;
      if (!document.hidden) await consultar(token, controlador.signal);
      if (cancelado) return;
      timer = window.setTimeout(() => void ciclo(), intervaloPolling(estadoRef.current?.en_curso ?? false));
    };
    const alCambiarVisibilidad = () => {
      if (!document.hidden) void ciclo();
    };

    document.addEventListener('visibilitychange', alCambiarVisibilidad);
    void ciclo();
    return () => {
      cancelado = true;
      controlador.abort();
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', alCambiarVisibilidad);
    };
  }, [token, pulso, consultar]);

  const entrar = useCallback(async (crudo: string, recordar: boolean) => {
    const limpio = crudo.trim();
    if (!limpio) {
      setErrorLogin('Ingresá el token de administración.');
      return;
    }
    setVerificando(true);
    setErrorLogin(null);
    try {
      const nuevo = await api.estadoAdmin(limpio);
      guardarToken(limpio, recordar);
      estadoRef.current = nuevo;
      setEstado(nuevo);
      setAhora(Date.now());
      setToken(limpio);
    } catch (e) {
      setErrorLogin(mensajeErrorAdmin(e));
    } finally {
      setVerificando(false);
    }
  }, []);

  const actualizar = useCallback(async () => {
    if (!token || iniciando) return;
    setIniciando(true);
    setErrorPanel(null);
    try {
      await api.actualizarAdmin(token);
    } catch (e) {
      const tipo = clasificarErrorAdmin(e);
      if (tipo === 'token') {
        cerrarSesion(mensajeErrorAdmin(e));
        setIniciando(false);
        return;
      }
      if (tipo === 'en_curso') {
        mostrarAviso({ tono: 'info', texto: mensajeErrorAdmin(e) });
      } else {
        setErrorPanel({ tipo, mensaje: mensajeErrorAdmin(e) });
        setIniciando(false);
        return;
      }
    }
    await consultar(token);
    setPulso((n) => n + 1);
    setIniciando(false);
  }, [token, iniciando, consultar, cerrarSesion, mostrarAviso]);

  const reintentar = useCallback(() => {
    setErrorPanel(null);
    setPulso((n) => n + 1);
  }, []);

  return {
    token,
    estado,
    ahora,
    errorLogin,
    errorPanel,
    verificando,
    iniciando,
    aviso,
    entrar,
    actualizar,
    reintentar,
    cerrarSesion: () => cerrarSesion(),
    cerrarAviso: () => mostrarAviso({ tono: 'info', texto: '' }),
  };
}
