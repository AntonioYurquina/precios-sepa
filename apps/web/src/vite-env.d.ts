/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL base de la API (default http://localhost:8000). */
  readonly VITE_API_URL?: string;
  /** «1» = versión de prueba con captura congelada (GitHub Pages, sin servidor). */
  readonly VITE_DEMO?: string;
  /** Enlace para dejar una opinión en la versión de prueba. */
  readonly VITE_DEMO_OPINIONES?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
