import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route } from 'react-router';
import CancelOrder from './CancelOrder';
import { mockFetch, withAuth, meRoute, CLIENT, SAMPLE_ORDER, cleanStorage, tick, findButton } from '../test/helpers';

describe('CancelOrder.jsx (advertencia irreversible + confirmación)', () => {
  let container, root, mock;

  beforeEach(() => {
    cleanStorage();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => { root.unmount(); container.remove(); mock?.restore(); cleanStorage(); });

  const renderAt = (order, routes = []) => {
    mock = mockFetch([
      meRoute(CLIENT),
      // method GET explícito: si no, el matcher por prefijo dejaría que este
      // route capture también el POST /api/orders/7/cancel.
      { match: '/api/orders/7', method: 'GET', body: order },
      ...routes,
    ]);
    root.render(withAuth(
      <MemoryRouter initialEntries={['/orders/7/cancel']}>
        <Routes>
          {/* :id real — con ruta literal, useParams() no entrega id y la página pide /orders/undefined */}
          <Route path="/orders/:id/cancel" element={<CancelOrder />} />
          <Route path="/receipt/:id" element={<div>PANTALLA RECIBO</div>} />
          <Route path="/orders" element={<div>PANTALLA PEDIDOS</div>} />
        </Routes>
      </MemoryRouter>, CLIENT));
  };

  it('muestra la advertencia completa con items, total y tarjeta', async () => {
    renderAt(SAMPLE_ORDER);
    await tick();
    expect(container.textContent).toContain('Cancelar pedido BOL-7');
    expect(container.textContent).toContain('irreversible');
    expect(container.textContent).toContain('El reembolso NO está garantizado');
    expect(container.textContent).toContain('VISA');
    expect(container.textContent).toContain('4242');
    expect(container.textContent).toContain('3.092');
    expect(container.textContent).toContain('Piedra algo ovalada');
  });

  it('el botón destructivo exige el checkbox de confirmación', async () => {
    renderAt(SAMPLE_ORDER);
    await tick();
    const btn = findButton(container, 'Cancelar definitivamente');
    expect(btn.disabled).toBe(true);
    container.querySelector('input[type="checkbox"]').click();
    await tick();
    expect(findButton(container, 'Cancelar definitivamente').disabled).toBe(false);
  });

  it('confirmar llama POST /orders/:id/cancel y muestra el estado final', async () => {
    renderAt(SAMPLE_ORDER, [
      { match: '/api/orders/7/cancel', method: 'POST', body: { ...SAMPLE_ORDER, status: 'CANCELLED' } },
    ]);
    await tick();
    container.querySelector('input[type="checkbox"]').click();
    await tick();
    findButton(container, 'Cancelar definitivamente').click();
    await tick(80);
    expect(mock.calls.some(c => c.method === 'POST' && c.path === '/api/orders/7/cancel')).toBe(true);
    expect(container.textContent).toContain('Pedido cancelado');
    expect(container.textContent).toContain('Cancelado');
    expect(container.textContent).toContain('stock fue devuelto');
  });

  it('si el backend rechaza (ya despachado) muestra el error y no marca éxito', async () => {
    renderAt(SAMPLE_ORDER, [
      { match: '/api/orders/7/cancel', method: 'POST', status: 400, body: { message: 'Solo puedes cancelar pedidos que aún están en cola (PROCESSING). Estado actual: SHIPPING' } },
    ]);
    await tick();
    container.querySelector('input[type="checkbox"]').click();
    await tick();
    findButton(container, 'Cancelar definitivamente').click();
    await tick(80);
    expect(container.textContent).toContain('en cola');
    expect(container.textContent).not.toContain('Pedido cancelado');
  });

  it('pedido que ya no está en cola muestra que no puede cancelarse', async () => {
    renderAt({ ...SAMPLE_ORDER, status: 'SHIPPING' });
    await tick();
    expect(container.textContent).toContain('ya no puede cancelarse');
    expect(container.textContent).toContain('En envío');
    expect(findButton(container, 'Cancelar definitivamente')).toBeUndefined();
  });

  it('pedido ajeno (403) muestra el error del backend', async () => {
    mock = mockFetch([meRoute(CLIENT),
      { match: '/api/orders/7', method: 'GET', status: 403, body: { message: 'No puedes ver pedidos de otros usuarios' } }]);
    root.render(withAuth(
      <MemoryRouter initialEntries={['/orders/7/cancel']}>
        <Routes><Route path="/orders/:id/cancel" element={<CancelOrder />} /></Routes>
      </MemoryRouter>, CLIENT));
    await tick();
    expect(container.textContent).toContain('No puedes ver pedidos de otros usuarios');
  });

  it('ofrece volver y conservar el pedido', async () => {
    renderAt(SAMPLE_ORDER);
    await tick();
    expect(container.textContent).toContain('Volver y conservar mi pedido');
    expect(container.querySelector('a[href="/receipt/7"]')).toBeTruthy();
  });
});