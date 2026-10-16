/**
 * Cliente de API de la web: re-exporta `@precios/shared` y expone una instancia
 * ya configurada con `VITE_API_URL` (default http://localhost:8000).
 */
import { API_URL_POR_DEFECTO, createApiClient, crearFetchDemo } from '@precios/shared';
import { ES_DEMO } from '../demo';

export * from '@precios/shared';

export const API_URL: string = import.meta.env.VITE_API_URL?.trim() || API_URL_POR_DEFECTO;

/** Versión de prueba: la «API» es la captura congelada que se baja de `demo-data/` (sin servidor). */
const fuenteDemo = {
  async json<T>(ruta: string): Promise<T> {
    const respuesta = await fetch(`${import.meta.env.BASE_URL}demo-data/${ruta}`);
    if (!respuesta.ok) throw new Error(`No se pudo bajar ${ruta} (${respuesta.status})`);
    return (await respuesta.json()) as T;
  },
};

export const api = createApiClient(
  ES_DEMO ? { baseUrl: 'http://demo.local', fetch: crearFetchDemo(fuenteDemo) } : { baseUrl: API_URL },
);
