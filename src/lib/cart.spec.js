import { getCart, addToCart, setQuantity, setQuantityClamped, getQuantity, clearCart } from './cart';

describe('cart.js', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('getCart devuelve [] sin datos o con JSON corrupto', () => {
    expect(getCart()).toEqual([]);
    localStorage.setItem('pieca_cart', 'not-json');
    expect(getCart()).toEqual([]);
  });

  // REGRESIÓN: un producto NUEVO debe quedar persistido, no solo los existentes.
  it('addToCart en carrito vacío PERSISTE el producto', () => {
    const added = addToCart(1, 3, 10);
    expect(added).toBe(3);
    expect(getCart()).toEqual([{ id: 1, quantity: 3 }]);
    expect(JSON.parse(localStorage.getItem('pieca_cart'))).toEqual([{ id: 1, quantity: 3 }]);
  });

  it('addToCart agrega nuevo y acumula existente', () => {
    addToCart(1, 2);
    addToCart(1, 3);
    addToCart(2, 1);
    expect(getCart()).toEqual([{ id: 1, quantity: 5 }, { id: 2, quantity: 1 }]);
  });

  it('addToCart NUNCA supera el stock disponible', () => {
    expect(addToCart(1, 4, 10)).toBe(4);
    expect(addToCart(1, 4, 10)).toBe(4);   // 8/10
    expect(addToCart(1, 5, 10)).toBe(2);   // corta a 10/10
    expect(addToCart(1, 3, 10)).toBe(0);   // ya al máximo
    expect(getQuantity(1)).toBe(10);
  });

  it('addToCart con stock 0 no agrega nada', () => {
    expect(addToCart(3, 1, 0)).toBe(0);
    expect(getCart()).toEqual([]);
  });

  it('setQuantityClamped inserta, recorta al stock y elimina en 0', () => {
    expect(setQuantityClamped(1, 99, 5)).toBe(5);   // inserta limitado a 5
    expect(getQuantity(1)).toBe(5);
    expect(setQuantityClamped(1, 0, 5)).toBe(0);    // elimina
    expect(getCart()).toEqual([]);
  });

  it('setQuantity a 0 elimina el item', () => {
    addToCart(1, 2);
    setQuantity(1, 0);
    expect(getCart()).toEqual([]);
  });

  it('clearCart vacía el almacenamiento', () => {
    addToCart(1, 1);
    clearCart();
    expect(localStorage.getItem('pieca_cart')).toBeNull();
  });
});