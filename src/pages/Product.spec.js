import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route } from 'react-router';
import ProductDetail from './Product';
import { mockFetch, withAuth, meRoute, CLIENT, SAMPLE_ROCKS, cleanStorage, tick, findButton, setInput } from '../test/helpers';

describe('Product.jsx (chequeo de stock contra el backend en cada añadido)', () => {
  let container, root, mock;

  beforeEach(() => {
    cleanStorage();
    spyOn(window, 'alert').and.callFake(() => {});
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => { root.unmount(); container.remove(); mock?.restore(); cleanStorage(); });

  const renderAt = (id, user = null, rockOverride = null) => {
    const base = SAMPLE_ROCKS.find(r => r.id === Number(id));
    mock = mockFetch([
      { match: `/api/rocks/${id}`, body: rockOverride ?? base ?? undefined,
        status: (rockOverride || base) ? 200 : 404 },
      ...(user ? [meRoute(user)] : []),
    ]);
    root.render(withAuth(
      <MemoryRouter initialEntries={[`/product/${id}`]}>
        <Routes>
          <Route path="/login" element={<div>PANTALLA LOGIN</div>} />
          <Route path="/product/:id" element={<ProductDetail />} />
        </Routes>
      </MemoryRouter>, user));
  };

  it('carga stock desde la API y renderiza especificaciones', async () => {
    renderAt(1);
    await tick();
    expect(container.textContent).toContain(SAMPLE_ROCKS[0].name);
    expect(container.textContent).toContain('1.299');
    expect(container.textContent).toContain('Stock disponible');
    expect(container.textContent).toContain('10');
  });

  it('stock 0 deshabilita el botón (gris)', async () => {
    renderAt(3);
    await tick();
    expect(findButton(container, 'Agotado').disabled).toBe(true);
  });

  it('sin sesión alerta y redirige a login', async () => {
    renderAt(1);
    await tick();
    findButton(container, 'Añadir a carrito').click();
    await tick();
    expect(window.alert).toHaveBeenCalledWith('Debe iniciar sesión para añadir productos al carrito.');
    expect(container.textContent).toContain('PANTALLA LOGIN');
    expect(localStorage.getItem('pieca_cart')).toBeNull();
  });

  it('con stock suficiente: éxito, carrito actualizado y stock re-renderizado desde la API', async () => {
    renderAt(1, CLIENT);
    await tick();
    setInput(container.querySelector('#qty'), '3');
    await tick();
    findButton(container, 'Añadir a carrito').click();
    await tick(80);
    expect(JSON.parse(localStorage.getItem('pieca_cart'))).toEqual([{ id: 1, quantity: 3 }]);
    expect(container.textContent).toContain('¡Añadido al carrito!');
    expect(container.textContent).toContain('En tu carrito');
    expect(mock.calls.filter(c => c.path === '/api/rocks/1').length).toBeGreaterThanOrEqual(2);
  });

  it('con 8 en carrito y stock 9, añadir 1 completa el tope sin superarlo', async () => {
    localStorage.setItem('pieca_cart', JSON.stringify([{ id: 1, quantity: 8 }]));
    renderAt(1, CLIENT, { ...SAMPLE_ROCKS[0], stock: 9 });
    await tick();
    // El selector ya Limita a 1 (9 - 8): pedir 1 y recibir 1 es éxito COMPLETO.
    findButton(container, 'Añadir a carrito').click();
    await tick(80);
    expect(JSON.parse(localStorage.getItem('pieca_cart'))).toEqual([{ id: 1, quantity: 9 }]);
    expect(container.textContent).toContain('¡Añadido al carrito!');
  });

  it('re-chequea en cada clic: si el stock bajó entre la carga y el clic, corta y avisa', async () => {
    localStorage.setItem('pieca_cart', JSON.stringify([{ id: 1, quantity: 8 }]));
    let gets = 0;
    mock = mockFetch([
      meRoute(CLIENT),
      { match: '/api/rocks/1', body: () => {
        gets += 1;
        // 1ª GET (carga de página): stock 10 -> el selector permite pedir 2.
        // 2ª GET (verificación al hacer clic): el stock cayó a 9 -> solo cabe 1.
        return gets === 1 ? { ...SAMPLE_ROCKS[0], stock: 10 } : { ...SAMPLE_ROCKS[0], stock: 9 };
      } },
    ]);
    root.render(withAuth(
      <MemoryRouter initialEntries={['/product/1']}>
        <Routes><Route path="/product/:id" element={<ProductDetail />} /></Routes>
      </MemoryRouter>, CLIENT));
    await tick();
    setInput(container.querySelector('#qty'), '2');
    await tick();
    findButton(container, 'Añadir a carrito').click();
    await tick(80);
    expect(JSON.parse(localStorage.getItem('pieca_cart'))).toEqual([{ id: 1, quantity: 9 }]);
    expect(container.textContent).toContain('Solo quedaban 1');
  });

  it('si ya tienes todo el stock en el carrito, muestra error y no añade', async () => {
    localStorage.setItem('pieca_cart', JSON.stringify([{ id: 2, quantity: 5 }])); // stock 5
    renderAt(2, CLIENT);
    await tick();
    findButton(container, 'Añadir a carrito').click();
    await tick(80);
    expect(container.textContent).toContain('Ya tienes el máximo disponible (5)');
    expect(JSON.parse(localStorage.getItem('pieca_cart'))).toEqual([{ id: 2, quantity: 5 }]);
  });

  it('varios clics acumulados NUNCA superan el stock', async () => {
    renderAt(2, CLIENT); // stock 5
    await tick();
    setInput(container.querySelector('#qty'), '3');
    await tick();
    findButton(container, 'Añadir a carrito').click();
    await tick(80);
    findButton(container, 'Añadir a carrito').click();
    await tick(80);
    findButton(container, 'Añadir a carrito').click();
    await tick(80);
    expect(JSON.parse(localStorage.getItem('pieca_cart'))).toEqual([{ id: 2, quantity: 5 }]);
    expect(container.textContent).toContain('Ya tienes el máximo disponible (5)');
  });

  it('si el producto se agotó en el servidor, informa y bloquea el botón', async () => {
    renderAt(1, CLIENT, { ...SAMPLE_ROCKS[0], stock: 0 });
    await tick();
    expect(findButton(container, 'Agotado').disabled).toBe(true);
    expect(localStorage.getItem('pieca_cart')).toBeNull();
  });

  it('backend caído al verificar muestra error legible y no toca el carrito', async () => {
    mock = mockFetch([
      meRoute(CLIENT),
      { match: '/api/rocks/1', body: SAMPLE_ROCKS[0] },
    ]);
    root.render(withAuth(
      <MemoryRouter initialEntries={['/product/1']}>
        <Routes><Route path="/product/:id" element={<ProductDetail />} /></Routes>
      </MemoryRouter>, CLIENT));
    await tick();
    mock.restore();
    mock = mockFetch([meRoute(CLIENT), { match: '/api/rocks/1', networkError: true }]);
    findButton(container, 'Añadir a carrito').click();
    await tick(80);
    expect(container.textContent).toContain('No se pudo verificar el stock');
    expect(localStorage.getItem('pieca_cart')).toBeNull();
  });

  it('id inexistente muestra Not Found con vuelta al catálogo', async () => {
    renderAt(9999);
    await tick();
    expect(container.textContent).toContain('Not Found');
    expect(container.querySelector('a[href="/catalog"]')).toBeTruthy();
  });
});