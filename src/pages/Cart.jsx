import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { apiFetch, clp } from '../lib/api';
import { getCart, setQuantityClamped } from '../lib/cart';

export default function Cart() {
  const navigate = useNavigate();
  const [cartItems, setCartItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stockNote, setStockNote] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const rocks = await apiFetch('/api/rocks', { auth: false });
        const byId = new Map(rocks.map((r) => [r.id, r]));
        let adjusted = false;
        const enriched = getCart()
          .map((item) => {
            const product = byId.get(item.id);
            if (!product) return null;
            // El stock pudo bajar desde la última visita: recortar y persistir.
            const clamped = Math.min(item.quantity, product.stock);
            if (clamped !== item.quantity) {
              adjusted = true;
              setQuantityClamped(item.id, clamped, product.stock);
            }
            return clamped > 0 ? { ...product, quantity: clamped } : null;
          })
          .filter(Boolean);
        if (alive) {
          setCartItems(enriched);
          if (adjusted) setStockNote('Ajustamos algunas cantidades al stock disponible actual.');
        }
      } catch (e) {
        if (alive) setError(e.message);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const total = cartItems.reduce((sum, i) => sum + i.price * i.quantity, 0);

  const updateQuantity = (id, amount) => {
    const item = cartItems.find((i) => i.id === id);
    if (!item) return;
    const next = setQuantityClamped(id, item.quantity + amount, item.stock);
    setCartItems((prev) => prev.map((i) => (i.id === id ? { ...i, quantity: next } : i)).filter((i) => i.quantity > 0));
  };

  const removeItem = (id) => {
    setQuantityClamped(id, 0, 0);
    setCartItems((prev) => prev.filter((i) => i.id !== id));
  };

  return (
    <div className="app-container">
      <Header />
      <main className="container py-5 flex-grow-1 text-black">
        <h1 className="mb-4">Carrito de Compras</h1>
        {error && <div className="alert alert-danger">{error}</div>}
        {stockNote && <div className="alert alert-success">{stockNote}</div>}
        {loading && <div className="page-center"><div className="pieca-spinner" /></div>}
        {!loading && cartItems.length === 0 ? (
          <div className="text-center py-5">
            <p>El carrito está vacío.</p>
            <button className="btn btn-light" onClick={() => navigate('/catalog')}>Volver al Catálogo</button>
          </div>
        ) : (
          !loading && (
            <div className="accountBox mx-auto">
              {cartItems.map((item) => (
                <div key={item.id} className="cart-row d-flex justify-content-between align-items-center py-3 text-black">
                  <div>
                    <strong>{item.name}</strong>
                    <div><small>{clp.format(item.price)} c/u · stock {item.stock}</small></div>
                  </div>
                  <div className="d-flex align-items-center gap-2 text-black">
                    <button className="btn btn-outline-light btn-sm" onClick={() => updateQuantity(item.id, -1)}>-</button>
                    <span>{item.quantity}</span>
                    <button className="btn btn-outline-light btn-sm" disabled={item.quantity >= item.stock}
                      onClick={() => updateQuantity(item.id, 1)}>+</button>
                    <button className="btn btn-link text-danger btn-sm" onClick={() => removeItem(item.id)}>Eliminar</button>
                  </div>
                </div>
              ))}
              <div className="d-flex justify-content-between align-items-center py-3 border-top border-secondary text-black">
                <strong>Subtotal neto:</strong>
                <strong>{clp.format(total)}</strong>
              </div>
              <p className="text-black"><small>El IVA chileno (19%) se calcula y desglosa en el checkout.</small></p>
              <div className="text-center mt-3">
                <button className="btn btn-light px-5" onClick={() => navigate('/checkout')}>
                  Proceder al Pago
                </button>
              </div>
            </div>
          )
        )}
      </main>
      <Footer />
    </div>
  );
}