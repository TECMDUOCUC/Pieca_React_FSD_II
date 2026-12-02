import React from 'react';
import { AuthProvider } from '../lib/auth.jsx';
import { setToken, clearToken } from '../lib/api';

/**
 * Instala un mock de window.fetch.
 * routes: [{ method?, match: string|RegExp|fn, status?, body?, delay?, networkError? }]
 * Un match string calza SOLO si la ruta es idéntica, o si continúa con '/' o '?'.
 * (Así '/api/admin/users' ya NO captura '/api/admin/users/2/role'.)
 */
export function mockFetch(routes = []) {
  const original = window.fetch;
  const calls = [];
  window.fetch = async (url, options = {}) => {
    const method = (options.method || 'GET').toUpperCase();
    const path = String(url)
      .replace('http://localhost:8080', '')
      .replace('/api/v1/', '/api/');
    calls.push({ url: String(url), path, method, options });
    const route = routes.find((r) => {
      const methodOk = !r.method || r.method.toUpperCase() === method;
      let matchOk;
      if (typeof r.match === 'function') matchOk = r.match(path, options);
      else if (r.match instanceof RegExp) matchOk = r.match.test(path);
      else matchOk =
        path === r.match ||
        path.startsWith(r.match + '/') ||
        path.startsWith(r.match + '?');
      return methodOk && matchOk;
    });
    if (!route) {
      throw new TypeError('Failed to fetch (sin ruta mockeada: ' + method + ' ' + path + ')');
    }
    if (route.delay) await new Promise((r) => setTimeout(r, route.delay));
    if (route.networkError) throw new TypeError('Failed to fetch');
    const status = route.status ?? 200;
    const body = typeof route.body === 'function' ? route.body(options) : route.body;
    return {
      ok: status >= 200 && status < 300,
      status,
      text: async () => (body == null ? '' : JSON.stringify(body)),
      json: async () => body,
    };
  };
  return { calls, restore: () => { window.fetch = original; } };
}

/** Envuelve un componente con sesión iniciada (token + /api/auth/me mockeado). */
export function withAuth(ui, user) {
  setToken('test-token');
  return React.createElement(AuthProvider, null, ui);
}

export const ADMIN = { token: null, name: 'Admin Test', email: 'admin@pieca.cl', role: 'ROLE_ADMIN' };
export const SELLER = { token: null, name: 'Seller Test', email: 'seller@pieca.cl', role: 'ROLE_SELLER' };
export const CLIENT = { token: null, name: 'Client Test', email: 'client@duoc.cl', role: 'ROLE_CLIENT' };

export const meRoute = (user) => ({ match: '/api/auth/me', body: user });

/** Ruta mock de Nominatim (reverse geocoding) para el mapa del checkout. */
export const nominatimRoute = (address) => ({
  match: (path) => path.startsWith('https://nominatim.openstreetmap.org/'),
  body: { address },
});

/** Llena un input/textarea controlado de React de forma confiable. */
export function setInput(input, value) {
  const proto = input.tagName === 'TEXTAREA'
    ? window.HTMLTextAreaElement.prototype
    : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
  setter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Cambia un <select> controlado de React. */
export function setSelect(select, value) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
  setter.call(select, value);
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

export const tick = (ms = 60) => new Promise((r) => setTimeout(r, ms));

export function findButton(container, text) {
  return Array.from(container.querySelectorAll('button'))
    .find((b) => b.textContent.trim().includes(text));
}

export const SAMPLE_ROCKS = [
  { id: 1, name: 'Piedra algo ovalada', price: 1299, stock: 10, weight: 98, height: 53, width: 65, length: 45, volume: 155122, imgdir: 'assets/1.png' },
  { id: 2, name: 'Piedra más ovalada', price: 1499, stock: 5, weight: 402, height: 37, width: 52, length: 6, volume: 11819, imgdir: 'assets/2.webp' },
  { id: 3, name: 'Piedra Sigma', price: 4206767, stock: 0, weight: 12000, height: 405, width: 154, length: 80, volume: 62370, imgdir: 'assets/19.png' },
];

export const SAMPLE_ORDER = {
  id: 7,
  orderdate: '2026-11-10T14:32:00',
  status: 'PROCESSING',
  net: 2598,
  iva: 494,
  total: 3092,
  cardBrand: 'VISA',
  cardLast4: '4242',
  cardHolder: 'Client Test',
  address: 'Av. Providencia 1234',
  city: 'Providencia',
  user: { name: 'Client Test', email: 'client@duoc.cl' },
  items: [{ id: 11, rock: SAMPLE_ROCKS[0], quantity: 2, price: 1299, subtotal: 2598 }],
};

export function cleanStorage() {
  localStorage.clear();
  clearToken();
}