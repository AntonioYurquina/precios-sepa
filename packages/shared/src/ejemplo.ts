/**
 * Lista de ejemplo (la misma que `docs/ejemplo-lista-mensual.csv`) para probar la app sin armar nada:
 * 8 productos con EAN y 6 sin EAN que se buscan por descripción.
 */

export const NOMBRE_LISTA_EJEMPLO = 'ejemplo-lista-mensual.csv';

export const LISTA_EJEMPLO_CSV = [
  'ean,descripcion,cantidad',
  '7792180001665,Aceite Cañuelas girasol 1.5 L,2',
  '7790070431417,Arroz Gallo Parboil 1 kg,2',
  '7790070336576,Fideos Don Vicente Tallarín 500 g,4',
  '7790742625106,Dulce de leche La Serenísima 250 g,1',
  '7790895000997,Coca-Cola sabor original 2.25 L,3',
  '7794940000536,Azúcar Light Hileret 500 g,1',
  '7790150006320,Café molido La Virginia 250 g,2',
  '7790990003039,Detergente Magistral limón 500 ml,2',
  ',Yerba mate Taragüí 1 kg,2',
  ',Harina de trigo 000 Pureza 1 kg,2',
  ',Leche entera larga vida La Serenísima 1 L,6',
  ',Papel higiénico Higienol x 4 rollos,2',
  ',Mermelada de durazno Arcor 454 g,1',
  ',Atún lomito en aceite La Campagnola,3',
  '',
].join('\n');
