/** Utilidades de texto sin dependencias. */

/** Minúsculas, sin tildes y con los espacios colapsados: sirve para comparar descripciones. */
export function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** "SAN LORENZO" -> "San Lorenzo". Solo se usa para mostrar; al API se manda el valor original. */
export function capitalizarPalabras(texto: string): string {
  return texto
    .toLowerCase()
    .replace(/(^|[\s\-/(])(\p{L})/gu, (_m, previo: string, letra: string) => previo + letra.toUpperCase());
}
