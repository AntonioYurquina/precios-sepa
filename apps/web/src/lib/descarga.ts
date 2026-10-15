/** Dispara la descarga de un archivo de texto generado en el navegador. */
export function descargarTexto(nombre: string, contenido: string, mime = 'text/csv;charset=utf-8'): void {
  // El BOM hace que Excel reconozca UTF-8 (tildes y ñ).
  const blob = new Blob(['﻿', contenido], { type: mime });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.rel = 'noopener';
  document.body.appendChild(enlace);
  enlace.click();
  document.body.removeChild(enlace);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
