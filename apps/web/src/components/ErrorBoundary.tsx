import { Component, type ErrorInfo, type ReactNode } from 'react';
import { IconoAlerta } from './icons';
import { Boton, clasesBoton } from './ui';

interface Props {
  children: ReactNode;
}

interface Estado {
  error: Error | null;
}

/** Atrapa errores de render de una pantalla y ofrece salidas claras en vez de dejar la página en blanco. */
export class ErrorBoundary extends Component<Props, Estado> {
  state: Estado = { error: null };

  static getDerivedStateFromError(error: Error): Estado {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Queda en la consola del navegador para quien necesite diagnosticar.
    console.error('Error de la interfaz:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="mx-auto max-w-md rounded-2xl border border-danger/40 bg-danger-soft p-6 text-center text-danger-fg">
        <IconoAlerta className="mx-auto" width={32} height={32} />
        <h1 className="t-section mt-3">Se nos rompió esta pantalla</h1>
        <p className="mt-1 text-sm">
          Ocurrió un error inesperado. Tu lista sigue guardada. Probá recargar o volver al inicio.
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Boton variante="primario" onClick={() => window.location.reload()}>
            Recargar
          </Boton>
          <a href="/" className={clasesBoton('secundario')}>
            Ir al inicio
          </a>
        </div>
      </div>
    );
  }
}
