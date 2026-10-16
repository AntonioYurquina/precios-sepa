/**
 * Modo «versión de prueba» (captura congelada): el sitio publicado en GitHub Pages no tiene servidor, así que
 * la búsqueda y la comparación se resuelven en el navegador con una captura de los datos (ver `scripts/exportar-demo.py`).
 */
export const ES_DEMO = import.meta.env.VITE_DEMO === '1';

/**
 * Lista de ejemplo de la demo: la misma de `docs/ejemplo-lista-mensual.csv`, con el EAN que resolvió la API real para
 * las 6 líneas que solo traen descripción. Así la demo reproduce exactamente los números del informe (la búsqueda por
 * texto de la demo es una aproximación y podría elegir otros productos).
 */
export const LISTA_EJEMPLO_DEMO_CSV = [
  'ean,descripcion,cantidad',
  '7792180001665,Aceite Cañuelas girasol 1.5 L,2',
  '7790070431417,Arroz Gallo Parboil 1 kg,2',
  '7790070336576,Fideos Don Vicente Tallarín 500 g,4',
  '7790742625106,Dulce de leche La Serenísima 250 g,1',
  '7790895000997,Coca-Cola sabor original 2.25 L,3',
  '7794940000536,Azúcar Light Hileret 500 g,1',
  '7790150006320,Café molido La Virginia 250 g,2',
  '7790990003039,Detergente Magistral limón 500 ml,2',
  '7790387013498,Yerba mate Taragüí 1 kg,2',
  '7792180004871,Harina de trigo 000 Pureza 1 kg,2',
  '7790742363206,Leche entera larga vida La Serenísima 1 L,6',
  '7790250015567,Papel higiénico Higienol x 4 rollos,2',
  '7790580132163,Mermelada de durazno Arcor 454 g,1',
  '7790580131357,Atún lomito en aceite La Campagnola,3',
  '',
].join('\n');

/** Dónde dejar una opinión (formulario de la demo en GitHub). No expone ningún correo ni teléfono. */
export const URL_OPINIONES =
  import.meta.env.VITE_DEMO_OPINIONES?.trim() ||
  'https://github.com/AntonioYurquina/precios-sepa-demo/issues/new?template=opinion.yml';
