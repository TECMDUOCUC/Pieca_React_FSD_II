import { IVA_RATE, ivaOn, withIva } from './iva';

describe('iva.js (IVA chileno 19%)', () => {
  it('usa la tasa chilena', () => expect(IVA_RATE).toBe(0.19));

  it('calcula IVA sobre el neto', () => expect(ivaOn(1000)).toBe(190));

  it('redondea al peso más cercano (igual que el backend)', () => {
    expect(ivaOn(2598)).toBe(494); // 493.62
    expect(ivaOn(105)).toBe(20);   // 19.95
    expect(ivaOn(1)).toBe(0);      // 0.19
    expect(ivaOn(3)).toBe(1);      // 0.57
  });

  it('withIva devuelve neto + IVA + total coherentes', () => {
    expect(withIva(2598)).toEqual({ net: 2598, iva: 494, total: 3092 });
    expect(withIva(1299)).toEqual({ net: 1299, iva: 247, total: 1546 });
  });

  it('neto 0 no produce IVA', () => {
    expect(withIva(0)).toEqual({ net: 0, iva: 0, total: 0 });
  });
});