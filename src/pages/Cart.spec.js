import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route } from 'react-router';
import Cart from './Cart';
import { mockFetch, withAuth, meRoute, CLIENT, SAMPLE_ROCKS, cleanStorage, tick, findButton } from '../test/helpers';

describe('Cart.jsx (el pago ahora vive en /checkout)', () => {
  let container, root, mock;

  beforeEach(() => {
    cleanStorage();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => { root.unmount(); container.remove(); mock?.restore(); cleanStorage(); });

  const render = () => {
    mock = mockFetch([meRoute(CLIENT), { match: '/api/rocks', body: SAMPLE_ROCKS }]);
    root.render(withAuth(
      <MemoryRouter initialEntries={['/cart']}>
        <Routes>
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<div>PANTALLA CHECKOUT</div>} />
        </Routes>
      </MemoryRouter>, CLIENT));
  };

  it('carrito vacío muestra estado vacío', async () => {
    render();
    await tick();
    expect(container.textContent).toContain('El carrito está vacío.');
  });

  it('enriquece el carrito con datos de la API y calcula el subtotal neto', async () => {
    localStorage.setItem('pieca_cart', JSON.stringify([{ id: 1, quantity: 2 }]));
    render();
    await tick();
    expect(container.textContent).toContain('Piedra algo ovalada');
    expect(container.textContent).toContain('2.598');
    expect(container.textContent).toContain('Subtotal neto');
    expect(container.textContent).toContain('IVA chileno (19%) se calcula');
  });

  it('ignora ids que ya no existen en el catálogo', async () => {
    localStorage.setItem('pieca_cart', JSON.stringify([{ id: 9999, quantity: 1 }]));
    render();
    await tick();
    expect(container.textContent).toContain('El carrito está vacío.');
  });

  it('botón + respeta el stock', async () => {
    localStorage.setItem('pieca_cart', JSON.stringify([{ id: 2, quantity: 5 }]));
    render();
    await tick();
    expect(findButton(container, '+').disabled).toBe(true);
  });

  it('Proceder al Pago navega al checkout SIN llamar a la API ni tocar el carrito', async () => {
    localStorage.setItem('pieca_cart', JSON.stringify([{ id: 1, quantity: 2 }]));
    render();
    await tick();
    findButton(container, 'Proceder al Pago').click();
    await tick();
    expect(container.textContent).toContain('PANTALLA CHECKOUT');
    expect(mock.calls.some(c => c.method === 'POST')).toBe(false);
    expect(localStorage.getItem('pieca_cart')).not.toBeNull();
  });

    it('recorta cantidades guardadas si el stock bajó y avisa', async () => {
    localStorage.setItem('pieca_cart', JSON.stringify([{ id: 2, quantity: 9 }])); // stock real 5
    render();
    await tick();
    expect(JSON.parse(localStorage.getItem('pieca_cart'))).toEqual([{ id: 2, quantity: 5 }]);
    expect(container.textContent).toContain('Ajustamos algunas cantidades');
    expect(findButton(container, '+').disabled).toBe(true);
  });

  it('elimina del carrito items cuyo stock ahora es 0', async () => {
    localStorage.setItem('pieca_cart', JSON.stringify([{ id: 3, quantity: 1 }])); // Sigma stock 0
    render();
    await tick();
    expect(container.textContent).toContain('El carrito está vacío.');
    expect(localStorage.getItem('pieca_cart')).toBe('[]');
  });
});