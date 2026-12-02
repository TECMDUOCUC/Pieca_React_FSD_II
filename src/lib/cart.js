const KEY = 'pieca_cart';

export function getCart() {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

export function saveCart(list) {
  localStorage.setItem(KEY, JSON.stringify(list));
}

/** Cantidad actual de un producto en el carrito (0 si no está). */
export function getQuantity(id) {
  return getCart().find((i) => i.id === id)?.quantity ?? 0;
}

/**
 * Fija la cantidad de un producto respetando [0, maxStock].
 * INSERTA el producto si no existe (este era el bug: antes solo hacía map
 * y un producto nuevo jamás se guardaba). Cantidad 0 lo elimina.
 * Devuelve la cantidad realmente aplicada.
 */
export function setQuantityClamped(id, quantity, maxStock = Infinity) {
  const rawCap = Number(maxStock);
  const cap = Number.isNaN(rawCap) ? Infinity : Math.max(0, rawCap);
  const next = Math.max(0, Math.min(cap, Math.floor(Number(quantity) || 0)));
  const cart = getCart();
  const exists = cart.some((i) => i.id === id);
  const list = (exists
    ? cart.map((i) => (i.id === id ? { ...i, quantity: next } : i))
    : [...cart, { id, quantity: next }])
    .filter((i) => i.quantity > 0);
  saveCart(list);
  return next;
}

/**
 * Añade al carrito SIN superar el stock disponible.
 * Devuelve la cantidad añadida realmente (0 = sin stock o ya al máximo).
 */
export function addToCart(id, quantity = 1, maxStock = Infinity) {
  const current = getQuantity(id);
  const wanted = Math.max(0, Math.floor(Number(quantity) || 0));
  const applied = setQuantityClamped(id, current + wanted, maxStock);
  return applied - current;
}

/** Compatibilidad con el código existente (Cart.jsx original). */
export function setQuantity(id, quantity) {
  return setQuantityClamped(id, quantity, Infinity);
}

export function clearCart() {
  localStorage.removeItem(KEY);
}