import { describe, expect, it } from 'vitest';
import { rangoDePrecios, textoRangoPrecios } from './rango';

const plano = (s: string) => s.replace(/[  ]/g, ' ');

describe('rangoDePrecios', () => {
  it('calcula mínimo, máximo y diferencia porcentual sobre el mínimo', () => {
    const r = rangoDePrecios([{ mejor_precio: 3500 }, { mejor_precio: 2800 }, { mejor_precio: 3000 }])!;
    expect(r).toMatchObject({ min: 2800, max: 3500, diferencia: 700, diferenciaPct: 25, hayRango: true });
  });
  it('sin diferencia no hay rango', () => {
    const r = rangoDePrecios([{ mejor_precio: 2800 }, { mejor_precio: 2800 }])!;
    expect(r.hayRango).toBe(false);
    expect(textoRangoPrecios(r)).toBe('Mismo precio en todas las sucursales');
  });
  it('sin precios devuelve null', () => {
    expect(rangoDePrecios([])).toBeNull();
  });
  it('arma el texto «de $X a $Y (diferencia N %)»', () => {
    const r = rangoDePrecios([{ mejor_precio: 2800 }, { mejor_precio: 3500 }])!;
    expect(plano(textoRangoPrecios(r))).toMatch(/^de \$ ?2\.800,00 a \$ ?3\.500,00 \(diferencia 25 %\)$/);
  });
});
