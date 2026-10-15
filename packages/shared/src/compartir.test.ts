import { describe, expect, it } from 'vitest';
import { resumenParaCompartir } from './compartir';
import { respuestaEjemplo } from './test-fixtures';

const plano = (s: string) => s.replace(/[  ]/g, ' ');

describe('resumenParaCompartir', () => {
  it('arma un resumen con cadena, sucursal, total, ahorro, tienda y aviso', () => {
    const r = respuestaEjemplo();
    const resumen = resumenParaCompartir(r)!;
    const lineas = plano(resumen.texto).split('\n');
    expect(resumen.titulo).toBe('Compra del mes en Carrefour');
    expect(lineas[0]).toBe('Te conviene comprar en Carrefour');
    expect(lineas[1]).toBe('Hiper Salta — Av. Reyes Católicos 1100, Salta');
    expect(lineas[2]).toMatch(/^Total: \$ ?10\.000,00 \(3 de 3 productos\)$/);
    expect(lineas.some((l) => /^Ahorrás \$ ?2\.000,00 frente a la opción más cara\.$/.test(l))).toBe(true);
    expect(lineas.some((l) => l.startsWith('Combinando cadenas podés pagar'))).toBe(true);
    expect(lineas).toContain('Tienda online: https://www.carrefour.com.ar/');
    expect(lineas).toContain('Precios SEPA al 15/10/2026. Confirmá el total antes de comprar.');
    expect(lineas.at(-1)).toBe('— PreciosYa');
    expect(resumen.url).toBe('https://www.carrefour.com.ar/');
  });

  it('omite lo que no hay: sin ahorro, sin tienda online segura, sin combinación', () => {
    const r = respuestaEjemplo();
    r.recomendacion = { sucursal_id: 'S2', ahorro_vs_segunda: null, ahorro_vs_mas_cara: null };
    r.mejor_combinacion = null;
    const resumen = resumenParaCompartir(r)!;
    expect(resumen.texto).not.toContain('Ahorrás');
    expect(resumen.texto).not.toContain('Tienda online');
    expect(resumen.texto).not.toContain('Combinando');
    expect(resumen.texto.startsWith('Te conviene comprar en Vea')).toBe(true);
    expect(resumen.url).toBeNull();
    expect(resumen.texto).toContain('2 de 3 productos');
  });

  it('no incluye enlaces peligrosos', () => {
    const r = respuestaEjemplo();
    r.por_sucursal[0]!.sucursal.tienda_online_url = 'javascript:alert(1)';
    expect(resumenParaCompartir(r)!.texto).not.toContain('javascript');
  });

  it('sin sucursal recomendada devuelve null', () => {
    const r = respuestaEjemplo();
    r.por_sucursal = [];
    r.recomendacion = null;
    expect(resumenParaCompartir(r)).toBeNull();
  });
});
