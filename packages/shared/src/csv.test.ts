import { describe, expect, it } from 'vitest';
import {
  decodificarCsv,
  detectarDelimitador,
  parseCsv,
  parseListaCsv,
  PLANTILLA_CSV,
} from './csv';

describe('detectarDelimitador', () => {
  it('elige el separador más frecuente fuera de comillas', () => {
    expect(detectarDelimitador('ean,descripcion,cantidad\n1,a,2')).toBe(',');
    expect(detectarDelimitador('ean;descripcion;cantidad\n1;a;2,5')).toBe(';');
    expect(detectarDelimitador('ean\tdescripcion\tcantidad')).toBe('\t');
    expect(detectarDelimitador('"a,b,c";"d"')).toBe(';');
    expect(detectarDelimitador('\n\n  \nean;cantidad')).toBe(';');
  });
  it('usa coma por defecto', () => {
    expect(detectarDelimitador('solo una columna')).toBe(',');
  });
});

describe('parseCsv', () => {
  it('maneja comillas, comillas escapadas y saltos de línea dentro de un campo', () => {
    const filas = parseCsv('a,"b,c","d ""e"" f"\n"línea 1\nlínea 2",x,y\n', ',');
    expect(filas.map((f) => f.celdas)).toEqual([
      ['a', 'b,c', 'd "e" f'],
      ['línea 1\nlínea 2', 'x', 'y'],
    ]);
  });

  it('descarta filas vacías y reporta el número de línea real', () => {
    const filas = parseCsv('h1,h2\r\n\r\n1,2\r\n,\r\n3,4', ',');
    expect(filas.map((f) => [f.linea, f.celdas])).toEqual([
      [1, ['h1', 'h2']],
      [3, ['1', '2']],
      [5, ['3', '4']],
    ]);
  });
});

describe('parseListaCsv', () => {
  it('lee el formato base ean,descripcion,cantidad', () => {
    const r = parseListaCsv('ean,descripcion,cantidad\n7790742000002,Leche entera 1 L,2\n,Fideos 500 g,3\n');
    expect(r.errores).toEqual([]);
    expect(r.items).toEqual([
      { ean: '7790742000002', descripcion: 'Leche entera 1 L', cantidad: 2 },
      { ean: null, descripcion: 'Fideos 500 g', cantidad: 3 },
    ]);
    expect(r.filasLeidas).toBe(2);
  });

  it('acepta punto y coma, BOM, CRLF, comillas y coma decimal en cantidad', () => {
    const csv = '﻿ean;descripcion;cantidad\r\n7790742000002;"Leche, entera ""larga vida"""; 2,5 \r\n;Pan;1\r\n';
    const r = parseListaCsv(csv);
    expect(r.errores).toEqual([]);
    expect(r.items).toEqual([
      { ean: '7790742000002', descripcion: 'Leche, entera "larga vida"', cantidad: 2.5 },
      { ean: null, descripcion: 'Pan', cantidad: 1 },
    ]);
  });

  it('acepta el encabezado en cualquier orden, mayúscula y con tildes', () => {
    const r = parseListaCsv('Cantidad;DESCRIPCIÓN;EAN\n4;Gaseosa 2 L;7790001\n');
    expect(r.items).toEqual([{ ean: '7790001', descripcion: 'Gaseosa 2 L', cantidad: 4 }]);
  });

  it('entiende alias comunes de encabezado', () => {
    const r = parseListaCsv('Código de barras,Producto,Cant.\n7790001,Gaseosa,2\n');
    expect(r.items).toEqual([{ ean: '7790001', descripcion: 'Gaseosa', cantidad: 2 }]);
  });

  it('ignora líneas vacías y filas con solo separadores', () => {
    const r = parseListaCsv('\n\nean,descripcion,cantidad\n\n7790001,Gaseosa,2\n,,\n   \n');
    expect(r.errores).toEqual([]);
    expect(r.items).toHaveLength(1);
  });

  it('cantidad vacía vale 1 y columna cantidad ausente también', () => {
    expect(parseListaCsv('ean,descripcion,cantidad\n7790001,Gaseosa,\n').items[0]?.cantidad).toBe(1);
    expect(parseListaCsv('descripcion\nGaseosa\n').items).toEqual([{ ean: null, descripcion: 'Gaseosa', cantidad: 1 }]);
  });

  it('fusiona duplicados sumando cantidades y lo informa', () => {
    const r = parseListaCsv('ean,descripcion,cantidad\n7790001,Gaseosa,2\n7790001,Gaseosa,1\n,pan,1\n,PAN,2\n');
    expect(r.items).toEqual([
      { ean: '7790001', descripcion: 'Gaseosa', cantidad: 3 },
      { ean: null, descripcion: 'pan', cantidad: 3 },
    ]);
    expect(r.duplicadosFusionados).toBe(2);
  });

  it('reporta las filas inválidas con su número de línea y sigue con el resto', () => {
    const r = parseListaCsv(
      ['ean,descripcion,cantidad', '7790001,Gaseosa,2', ',,3', '7790002,Pan,abc', '7790003,Sal,0', '7790004,Azúcar,1'].join('\n'),
    );
    expect(r.items.map((i) => i.descripcion)).toEqual(['Gaseosa', 'Azúcar']);
    expect(r.errores.map((e) => e.linea)).toEqual([3, 4, 5]);
    expect(r.errores[0]?.mensaje).toMatch(/EAN o la descripción/);
    expect(r.errores[1]?.mensaje).toMatch(/abc/);
  });

  it('si el EAN es inválido pero hay descripción, busca por descripción y avisa', () => {
    // Excel convierte EANs largos a notación científica ("7,79E+12").
    const r = parseListaCsv('ean;descripcion;cantidad\n7,79E+12;Leche;1\n');
    expect(r.items).toEqual([{ ean: null, descripcion: 'Leche', cantidad: 1 }]);
    expect(r.avisos[0]).toMatch(/Línea 2/);
  });

  it('EAN inválido sin descripción es un error de fila', () => {
    const r = parseListaCsv('ean,descripcion,cantidad\nxyz,,1\n');
    expect(r.items).toEqual([]);
    expect(r.errores[0]?.linea).toBe(2);
  });

  it('sin encabezado reconocible asume ean,descripcion,cantidad y avisa', () => {
    const r = parseListaCsv('7790001,Gaseosa,2\n,Pan,1\n');
    expect(r.items).toEqual([
      { ean: '7790001', descripcion: 'Gaseosa', cantidad: 2 },
      { ean: null, descripcion: 'Pan', cantidad: 1 },
    ]);
    expect(r.avisos[0]).toMatch(/encabezado/);
  });

  it('archivo vacío, solo encabezado o encabezado sin columnas útiles dan error de archivo', () => {
    expect(parseListaCsv('').errores[0]).toEqual({ linea: null, mensaje: 'El archivo está vacío.' });
    expect(parseListaCsv('  \n \n').errores).toHaveLength(1);
    expect(parseListaCsv('ean,descripcion,cantidad\n').errores[0]?.mensaje).toMatch(/No encontramos productos/);
    expect(parseListaCsv('cantidad\n2\n').errores[0]?.mensaje).toMatch(/"ean" o "descripcion"/);
  });

  it('la plantilla descargable se parsea sin errores', () => {
    const r = parseListaCsv(PLANTILLA_CSV);
    expect(r.errores).toEqual([]);
    expect(r.avisos).toEqual([]);
    expect(r.items.length).toBe(5);
    expect(r.items.some((i) => i.cantidad === 1.5)).toBe(true);
  });
});

describe('decodificarCsv', () => {
  it('decodifica UTF-8 y quita el BOM', () => {
    const bytes = new TextEncoder().encode('﻿eán,descripción');
    expect(decodificarCsv(bytes)).toBe('eán,descripción');
    expect(decodificarCsv(bytes.buffer)).toBe('eán,descripción');
  });

  it('cae a Windows-1252 cuando no es UTF-8 válido', () => {
    // "Azúcar" en latin-1/cp1252: ú = 0xFA
    const bytes = new Uint8Array([0x41, 0x7a, 0xfa, 0x63, 0x61, 0x72]);
    expect(decodificarCsv(bytes)).toBe('Azúcar');
  });
});
