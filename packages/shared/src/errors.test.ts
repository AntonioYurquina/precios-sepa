import { describe, expect, it } from 'vitest';
import { ApiError, esErrorDeAbort, extraerMensajeDetalle, mensajeDeError, mensajePorEstado } from './errors';

describe('extraerMensajeDetalle', () => {
  it('acepta strings', () => {
    expect(extraerMensajeDetalle('  Algo salió mal ')).toBe('Algo salió mal');
    expect(extraerMensajeDetalle('')).toBeNull();
  });
  it('acepta listas de objetos con msg y deduplica', () => {
    expect(
      extraerMensajeDetalle([
        { loc: ['query', 'q'], msg: 'Field required' },
        { loc: ['query', 'q'], msg: 'Field required' },
        { msg: 'Otro' },
        { sin: 'msg' },
        'texto suelto',
      ]),
    ).toBe('q: Field required. Otro. texto suelto');
  });
  it('acepta objetos con msg o message', () => {
    expect(extraerMensajeDetalle({ msg: 'uno' })).toBe('uno');
    expect(extraerMensajeDetalle({ message: 'dos' })).toBe('dos');
  });
  it('devuelve null con lo que no entiende', () => {
    expect(extraerMensajeDetalle(undefined)).toBeNull();
    expect(extraerMensajeDetalle(42)).toBeNull();
    expect(extraerMensajeDetalle([])).toBeNull();
    expect(extraerMensajeDetalle([{}])).toBeNull();
  });
});

describe('mensajes de respaldo', () => {
  it('según el estado', () => {
    expect(mensajePorEstado(404)).toMatch(/No encontramos/);
    expect(mensajePorEstado(422)).toMatch(/no son válidos/);
    expect(mensajePorEstado(500)).toMatch(/servidor/);
    expect(mensajePorEstado(418)).toMatch(/418/);
  });
  it('mensajeDeError cubre ApiError, Error y cualquier cosa', () => {
    expect(mensajeDeError(new ApiError('Hola', 400))).toBe('Hola');
    expect(mensajeDeError(new Error('Chau'))).toBe('Chau');
    expect(mensajeDeError('x')).toMatch(/inesperado/);
  });
  it('esErrorDeAbort', () => {
    expect(esErrorDeAbort(new DOMException('x', 'AbortError'))).toBe(true);
    expect(esErrorDeAbort(new Error('x'))).toBe(false);
    expect(esErrorDeAbort(null)).toBe(false);
  });
});
