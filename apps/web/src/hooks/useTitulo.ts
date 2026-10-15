import { useEffect } from 'react';

const BASE = 'PreciosYa';

/** Actualiza el título de la pestaña (útil para el historial y los lectores de pantalla). */
export function useTitulo(titulo?: string | null): void {
  useEffect(() => {
    document.title = titulo ? `${titulo} · ${BASE}` : `${BASE} – Comparador de precios de supermercados de Salta`;
  }, [titulo]);
}
