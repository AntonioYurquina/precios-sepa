/** Acceso a localStorage a prueba de fallas (modo privado, cuota llena, bloqueado por el navegador). */

export function leerStorage(clave: string): string | null {
  try {
    return window.localStorage.getItem(clave);
  } catch {
    return null;
  }
}

export function escribirStorage(clave: string, valor: string): boolean {
  try {
    window.localStorage.setItem(clave, valor);
    return true;
  } catch {
    return false;
  }
}

export function borrarStorage(clave: string): void {
  try {
    window.localStorage.removeItem(clave);
  } catch {
    /* sin almacenamiento disponible: no pasa nada */
  }
}
