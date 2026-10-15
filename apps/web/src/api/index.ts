/**
 * Cliente de API de la web: re-exporta `@precios/shared` y expone una instancia
 * ya configurada con `VITE_API_URL` (default http://localhost:8000).
 */
import { API_URL_POR_DEFECTO, createApiClient } from '@precios/shared';

export * from '@precios/shared';

export const API_URL: string = import.meta.env.VITE_API_URL?.trim() || API_URL_POR_DEFECTO;

export const api = createApiClient({ baseUrl: API_URL });
