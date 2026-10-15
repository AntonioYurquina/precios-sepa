import { useEffect } from 'react';
import { ActualizarPrecios } from '../components/admin/ActualizarPrecios';
import { EstadoDatos } from '../components/admin/EstadoDatos';
import { HistorialCorridas } from '../components/admin/HistorialCorridas';
import { LoginAdmin } from '../components/admin/LoginAdmin';
import { ToastAdmin } from '../components/admin/ToastAdmin';
import { Boton, CajaError, Cargando, Titulo } from '../components/ui';
import { useAdmin } from '../hooks/useAdmin';
import { useTitulo } from '../hooks/useTitulo';

/** Esta pantalla no es para el público: que los buscadores la ignoren. */
function useNoIndexar() {
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);
}

export function Admin() {
  useTitulo('Administración');
  useNoIndexar();
  const a = useAdmin();

  if (a.token === null) {
    return (
      <div className="space-y-4">
        <Titulo subtitulo="Ingresá el token para actualizar los precios y ver el estado de los datos.">
          Administración
        </Titulo>
        <LoginAdmin verificando={a.verificando} error={a.errorLogin} onEntrar={a.entrar} />
        <ToastAdmin aviso={a.aviso} onCerrar={a.cerrarAviso} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <Titulo subtitulo="Estado de los datos y actualización de precios.">Administración</Titulo>
        <Boton variante="secundario" tamano="md" onClick={a.cerrarSesion} className="shrink-0">
          Cerrar sesión
        </Boton>
      </div>

      {a.errorPanel && (
        <CajaError
          titulo={a.errorPanel.tipo === 'deshabilitada' ? 'Administración deshabilitada' : 'No pudimos consultar el estado'}
          mensaje={a.errorPanel.mensaje}
          onReintentar={a.reintentar}
        />
      )}

      {a.estado ? (
        <>
          <EstadoDatos estado={a.estado} ahora={a.ahora} />
          <ActualizarPrecios estado={a.estado} iniciando={a.iniciando} onActualizar={a.actualizar} />
          <HistorialCorridas corridas={a.estado.historial} />
        </>
      ) : (
        !a.errorPanel && <Cargando texto="Consultando el estado…" />
      )}

      <ToastAdmin aviso={a.aviso} onCerrar={a.cerrarAviso} />
    </div>
  );
}

export default Admin;
