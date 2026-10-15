/**
 * Importación de la lista mensual desde un CSV `ean,descripcion,cantidad`.
 *
 * Tolerante con lo que sale de Excel / Google Sheets: separador `,` o `;` (también tab y `|`),
 * BOM, comillas, encabezado en cualquier orden y con cualquier mayúscula/tilde, líneas vacías
 * y cantidades con coma decimal.
 */

import { parseCantidad } from './cantidad';
import { crearItem, fusionarItems, type ItemLista } from './lista';
import { normalizarTexto } from './texto';

export interface ErrorCsv {
  /** Número de línea (1 = encabezado) o null si el problema es del archivo completo. */
  linea: number | null;
  mensaje: string;
}

export interface ResultadoCsv {
  items: ItemLista[];
  /** Problemas por fila (esas filas se descartan) o del archivo completo. */
  errores: ErrorCsv[];
  /** Avisos que no descartan nada (ej. no se encontró encabezado, EAN ignorado). */
  avisos: string[];
  /** Filas de datos leídas (sin contar vacías ni el encabezado). */
  filasLeidas: number;
  /** Filas que se fusionaron con otra por ser el mismo producto. */
  duplicadosFusionados: number;
}

type Columna = 'ean' | 'descripcion' | 'cantidad';

const ALIAS: Record<Columna, readonly string[]> = {
  ean: ['ean', 'ean13', 'codigo', 'codigo de barras', 'cod barras', 'codbarras', 'barcode', 'gtin'],
  descripcion: ['descripcion', 'producto', 'nombre', 'detalle', 'articulo', 'item', 'q'],
  cantidad: ['cantidad', 'cant', 'cant.', 'qty', 'unidades', 'unid', 'unid.'],
};

const ORDEN_POR_DEFECTO: readonly Columna[] = ['ean', 'descripcion', 'cantidad'];
const DELIMITADORES = [',', ';', '\t', '|'] as const;

/** Plantilla de ejemplo para que la persona arme su propia lista. */
export const PLANTILLA_CSV =
  'ean,descripcion,cantidad\r\n' +
  '7790742000002,Leche entera larga vida 1 L,2\r\n' +
  ',Fideos tirabuzón 500 g,3\r\n' +
  '7790070411134,Aceite de girasol 900 ml,1\r\n' +
  ',Yerba mate 1 kg,1\r\n' +
  ',Carne picada (kg),1.5\r\n';

export const NOMBRE_PLANTILLA_CSV = 'plantilla-lista-de-compras.csv';

/** Quita el BOM inicial si lo hay. */
function sinBom(texto: string): string {
  return texto.charCodeAt(0) === 0xfeff ? texto.slice(1) : texto;
}

/**
 * Decodifica los bytes de un CSV: UTF-8 y, si no es válido, Windows-1252
 * (lo que genera Excel en español cuando se guarda como "CSV").
 */
export function decodificarCsv(bytes: ArrayBuffer | Uint8Array): string {
  const vista = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  try {
    return sinBom(new TextDecoder('utf-8', { fatal: true }).decode(vista));
  } catch {
    try {
      return new TextDecoder('windows-1252').decode(vista);
    } catch {
      return new TextDecoder('utf-8').decode(vista);
    }
  }
}

/** Detecta el separador contando apariciones fuera de comillas en la primera línea con contenido. */
export function detectarDelimitador(texto: string): string {
  const cuentas = new Map<string, number>(DELIMITADORES.map((d) => [d, 0]));
  let enComillas = false;
  let hayContenido = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charAt(i);
    if (c === '"') {
      enComillas = !enComillas;
      hayContenido = true;
    } else if (!enComillas && (c === '\n' || c === '\r')) {
      if (hayContenido) break;
    } else if (!enComillas) {
      if (c.trim() !== '' || c === '\t') hayContenido = true;
      if (cuentas.has(c)) cuentas.set(c, (cuentas.get(c) ?? 0) + 1);
    }
  }
  let mejor = ',';
  let max = 0;
  for (const d of DELIMITADORES) {
    const n = cuentas.get(d) ?? 0;
    if (n > max) {
      max = n;
      mejor = d;
    }
  }
  return mejor;
}

/** Parser CSV (RFC 4180) con comillas, comillas escapadas y saltos de línea dentro de campos. */
export function parseCsv(texto: string, delimitador: string): { celdas: string[]; linea: number }[] {
  const filas: { celdas: string[]; linea: number }[] = [];
  let celdas: string[] = [];
  let campo = '';
  let enComillas = false;
  let linea = 1;
  let lineaInicio = 1;
  let campoConComillas = false;

  const cerrarCampo = () => {
    celdas.push(campoConComillas ? campo : campo.trim());
    campo = '';
    campoConComillas = false;
  };
  const cerrarFila = () => {
    cerrarCampo();
    // Descartamos las filas totalmente vacías.
    if (celdas.some((c) => c.trim() !== '')) filas.push({ celdas, linea: lineaInicio });
    celdas = [];
  };

  for (let i = 0; i < texto.length; i++) {
    const c = texto.charAt(i);
    if (enComillas) {
      if (c === '"') {
        if (texto.charAt(i + 1) === '"') {
          campo += '"';
          i++;
        } else {
          enComillas = false;
        }
      } else {
        if (c === '\n') linea++;
        campo += c;
      }
      continue;
    }
    if (c === '"' && campo.trim() === '') {
      enComillas = true;
      campoConComillas = true;
      campo = '';
    } else if (c === delimitador) {
      cerrarCampo();
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto.charAt(i + 1) === '\n') i++;
      cerrarFila();
      linea++;
      lineaInicio = linea;
    } else {
      campo += c;
    }
  }
  if (campo !== '' || celdas.length > 0 || campoConComillas) cerrarFila();
  return filas;
}

function columnaDeEncabezado(celda: string): Columna | null {
  const normalizada = normalizarTexto(celda).replace(/[^\p{L}\p{N}. ]/gu, '');
  for (const columna of ORDEN_POR_DEFECTO) {
    if (ALIAS[columna].includes(normalizada)) return columna;
  }
  return null;
}

const EAN_VALIDO = /^\d{1,14}$/;

/** Parsea el CSV de la lista de compras del usuario. Nunca lanza: devuelve errores y avisos. */
export function parseListaCsv(textoOriginal: string): ResultadoCsv {
  const resultado: ResultadoCsv = {
    items: [],
    errores: [],
    avisos: [],
    filasLeidas: 0,
    duplicadosFusionados: 0,
  };

  const texto = sinBom(textoOriginal);
  if (texto.trim() === '') {
    resultado.errores.push({ linea: null, mensaje: 'El archivo está vacío.' });
    return resultado;
  }

  const filas = parseCsv(texto, detectarDelimitador(texto));
  const primera = filas[0];
  if (!primera) {
    resultado.errores.push({ linea: null, mensaje: 'El archivo no tiene filas con datos.' });
    return resultado;
  }

  // Mapeo columna -> índice a partir del encabezado.
  const indices: Partial<Record<Columna, number>> = {};
  primera.celdas.forEach((celda, i) => {
    const columna = columnaDeEncabezado(celda);
    if (columna && indices[columna] === undefined) indices[columna] = i;
  });

  let datos = filas.slice(1);
  if (Object.keys(indices).length === 0) {
    // Sin encabezado reconocible: asumimos ean,descripcion,cantidad y la primera fila es un dato.
    ORDEN_POR_DEFECTO.forEach((columna, i) => {
      indices[columna] = i;
    });
    datos = filas;
    resultado.avisos.push(
      'No encontramos encabezado; asumimos las columnas ean, descripcion y cantidad, en ese orden.',
    );
  } else if (indices.ean === undefined && indices.descripcion === undefined) {
    resultado.errores.push({
      linea: primera.linea,
      mensaje: 'El encabezado necesita al menos una columna "ean" o "descripcion".',
    });
    return resultado;
  }

  const parseados: ItemLista[] = [];
  for (const fila of datos) {
    resultado.filasLeidas++;
    const celda = (columna: Columna): string => {
      const indice = indices[columna];
      return indice === undefined ? '' : (fila.celdas[indice] ?? '').trim();
    };

    let ean = celda('ean');
    const descripcion = celda('descripcion');
    const textoCantidad = celda('cantidad');

    if (ean !== '' && !EAN_VALIDO.test(ean)) {
      if (descripcion === '') {
        resultado.errores.push({
          linea: fila.linea,
          mensaje: `El EAN "${ean}" no es válido (tiene que tener solo números) y no hay descripción para buscarlo.`,
        });
        continue;
      }
      resultado.avisos.push(
        `Línea ${fila.linea}: el EAN "${ean}" no es válido, así que buscamos por la descripción.`,
      );
      ean = '';
    }

    if (ean === '' && descripcion === '') {
      resultado.errores.push({ linea: fila.linea, mensaje: 'Falta el EAN o la descripción.' });
      continue;
    }

    let cantidad = 1;
    if (textoCantidad !== '') {
      const parseada = parseCantidad(textoCantidad);
      if (parseada === null) {
        resultado.errores.push({
          linea: fila.linea,
          mensaje: `La cantidad "${textoCantidad}" no es válida (tiene que ser un número mayor a 0).`,
        });
        continue;
      }
      cantidad = parseada;
    }

    const item = crearItem({ ean: ean || null, descripcion, cantidad });
    if (item) parseados.push(item);
  }

  resultado.items = fusionarItems(parseados);
  resultado.duplicadosFusionados = parseados.length - resultado.items.length;

  if (resultado.items.length === 0 && resultado.errores.length === 0) {
    resultado.errores.push({ linea: null, mensaje: 'No encontramos productos en el archivo.' });
  }
  return resultado;
}
