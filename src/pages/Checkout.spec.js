import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route } from 'react-router';
import Checkout from './Checkout';
import {
  mockFetch, withAuth, meRoute, CLIENT, SAMPLE_ROCKS, SAMPLE_ORDER,
  nominatimRoute, cleanStorage, tick, setInput, findButton,
} from '../test/helpers';

describe('Checkout.jsx (IVA + VISA simulado + despacho)', () => {
  let container, root, mock;

  beforeEach(() => {
    cleanStorage();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => { root.unmount(); container.remove(); mock?.restore(); cleanStorage(); });

  const render = (routes = []) => {
    mock = mockFetch([
      meRoute(CLIENT),
      { match: '/api/rocks', body: SAMPLE_ROCKS },
      ...routes,
    ]);
    root.render(withAuth(
      <MemoryRouter initialEntries={['/checkout']}>
        <Routes>
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/receipt/:id" element={<div>PANTALLA RECIBO</div>} />
          <Route path="/cart" element={<div>PANTALLA CARRITO</div>} />
        </Routes>
      </MemoryRouter>, CLIENT));
  };

  const seedCart = () => localStorage.setItem('pieca_cart', JSON.stringify([{ id: 1, quantity: 2 }]));

  const fillValid = () => {
    setInput(container.querySelector('#pay-holder'), 'Client Test');
    setInput(container.querySelector('#pay-number'), '4242424242424242');
    setInput(container.querySelector('#pay-expiry'), '1230');
    setInput(container.querySelector('#pay-ccv'), '123');
    setInput(container.querySelector('#ship-address'), 'Av. Providencia 1234');
    setInput(container.querySelector('#ship-city'), 'Providencia');
  };

  it('carrito vacío muestra estado vacío con link al catálogo', async () => {
    render();
    await tick();
    expect(container.textContent).toContain('Tu carrito está vacío');
    expect(container.querySelector('a[href="/catalog"]')).toBeTruthy();
  });

  it('desglosa neto, IVA 19% y total con IVA', async () => {
    seedCart();
    render();
    await tick();
    expect(container.textContent).toContain('Subtotal neto');
    expect(container.textContent).toContain('IVA (19%)');
    expect(container.textContent).toContain('2.598');
    expect(container.textContent).toContain('494');
    expect(container.textContent).toContain('3.092');
    expect(findButton(container, 'Pagar').textContent).toContain('3.092');
  });

  it('pagar con formulario vacío muestra errores y NO llama a la API', async () => {
    seedCart();
    render();
    await tick();
    findButton(container, 'Pagar').click();
    await tick();
    expect(container.textContent).toContain('El nombre del titular es obligatorio.');
    expect(container.textContent).toContain('El número debe tener exactamente 16 dígitos.');
    expect(container.textContent).toContain('El CCV debe tener 3 dígitos.');
    expect(container.textContent).toContain('La dirección es obligatoria.');
    expect(mock.calls.some(c => c.method === 'POST' && c.path === '/api/orders')).toBe(false);
    expect(localStorage.getItem('pieca_cart')).not.toBeNull();
  });

  it('el número acepta solo dígitos y formatea en grupos de 4', async () => {
    seedCart();
    render();
    await tick();
    const input = container.querySelector('#pay-number');
    setInput(input, '4242abcd4242');
    await tick();
    expect(input.value).toBe('4242 4242');
    setInput(input, '42424242424242429999');
    await tick();
    expect(input.value).toBe('4242 4242 4242 4242');
  });

  it('tarjeta vencida se rechaza', async () => {
    seedCart();
    render();
    await tick();
    fillValid();
    setInput(container.querySelector('#pay-expiry'), '0120');
    findButton(container, 'Pagar').click();
    await tick();
    expect(container.textContent).toContain('Vencimiento inválido o tarjeta vencida');
    expect(mock.calls.some(c => c.method === 'POST' && c.path === '/api/orders')).toBe(false);
  });

  it('CCV viene oculto (password) y el toggle lo revela', async () => {
    seedCart();
    render();
    await tick();
    const ccv = container.querySelector('#pay-ccv');
    expect(ccv.type).toBe('password');
    findButton(container, 'Mostrar').click();
    await tick();
    expect(container.querySelector('#pay-ccv').type).toBe('text');
  });

  it('pago exitoso envía items+pago+dirección, limpia carrito y navega al recibo', async () => {
    seedCart();
    render([{ match: '/api/orders', method: 'POST', body: SAMPLE_ORDER, status: 201, delay: 30 }]);
    await tick();
    fillValid();
    findButton(container, 'Pagar').click();
    await tick(10);
    expect(container.textContent).toContain('Procesando pago');
    await tick(150);
    const post = mock.calls.find(c => c.method === 'POST' && c.path === '/api/orders');
    expect(JSON.parse(post.options.body)).toEqual({
      items: [{ rockId: 1, quantity: 2 }],
      payment: { holder: 'Client Test', number: '4242424242424242', expiry: '12/30', ccv: '123' },
      address: { address: 'Av. Providencia 1234', city: 'Providencia' },
    });
    expect(localStorage.getItem('pieca_cart')).toBeNull();
    expect(container.textContent).toContain('PANTALLA RECIBO');
  });

  it('pago fallido conserva carrito Y formulario', async () => {
    seedCart();
    render([{ match: '/api/orders', method: 'POST', status: 400, body: { message: 'Stock insuficiente para "Piedra algo ovalada"' } }]);
    await tick();
    fillValid();
    findButton(container, 'Pagar').click();
    await tick(120);
    expect(container.textContent).toContain('La compra falló');
    expect(container.textContent).toContain('Stock insuficiente');
    expect(localStorage.getItem('pieca_cart')).not.toBeNull();
    expect(container.querySelector('#pay-number').value).toBe('4242 4242 4242 4242');
    expect(container.querySelector('#ship-city').value).toBe('Providencia');
    expect(findButton(container, 'Pagar').disabled).toBe(false);
  });

  it('detecta ciudad vía Nominatim y autocompleta', async () => {
    seedCart();
    render([nominatimRoute({ city: 'Providencia', country_code: 'cl', road: 'Av. Providencia', house_number: '1234' })]);
    await tick(120);
    expect(container.textContent).toContain('Ciudad detectada: Providencia');
    expect(container.querySelector('#ship-city').value).toBe('Providencia');
    expect(container.querySelector('#ship-address').value).toBe('Av. Providencia 1234');
  });

  it('sin red de geocoding degrada a ciudad manual y permite pagar', async () => {
    seedCart();
    render([{ match: '/api/orders', method: 'POST', body: SAMPLE_ORDER, status: 201 }]);
    await tick(120);
    expect(container.textContent).toContain('Escribe tu ciudad manualmente');
    fillValid();
    findButton(container, 'Pagar').click();
    await tick(120);
    expect(container.textContent).toContain('PANTALLA RECIBO');
  });

  it('pin fuera de Chile bloquea el pago aunque la ciudad esté escrita', async () => {
    seedCart();
    render([nominatimRoute({ country_code: 'ar', country: 'Argentina', city: 'Mendoza' })]);
    await tick(120);
    expect(container.textContent).toContain('Fuera de Chile');
    fillValid();
    findButton(container, 'Pagar').click();
    await tick();
    expect(container.textContent).toContain('Solo despachamos dentro de Chile');
    expect(mock.calls.some(c => c.method === 'POST' && c.path === '/api/orders')).toBe(false);
    expect(localStorage.getItem('pieca_cart')).not.toBeNull();
  });

  it('pin sin ciudad (mar/desierto) bloquea el pago', async () => {
    seedCart();
    render([nominatimRoute({ country_code: 'cl' })]);
    await tick(120);
    fillValid();
    findButton(container, 'Pagar').click();
    await tick();
    expect(container.textContent).toContain('No hay una ciudad despachable');
    expect(mock.calls.some(c => c.method === 'POST' && c.path === '/api/orders')).toBe(false);
  });

  it('recorta al stock fresco antes de pagar y envía la cantidad corregida', async () => {
    localStorage.setItem('pieca_cart', JSON.stringify([{ id: 2, quantity: 9 }])); // stock real 5
    render([{ match: '/api/orders', method: 'POST', body: SAMPLE_ORDER, status: 201 }]);
    await tick();
    expect(container.textContent).toContain('ajustamos las cantidades');
    fillValid();
    findButton(container, 'Pagar').click();
    await tick(120);
    const post = mock.calls.find(c => c.method === 'POST' && c.path === '/api/orders');
    expect(JSON.parse(post.options.body).items).toEqual([{ rockId: 2, quantity: 5 }]);
  });
});