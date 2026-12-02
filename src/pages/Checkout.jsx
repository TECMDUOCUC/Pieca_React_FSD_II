import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import Header from '../components/Header';
import Footer from '../components/Footer';
import CardPreview from '../components/CardPreview';
import CheckoutMap from '../components/CheckoutMap';
import { apiFetch, clp, resolveImageUrl } from '../lib/api';
import { getCart, clearCart, setQuantityClamped } from '../lib/cart';
import { withIva, IVA_RATE } from '../lib/iva';
import {
  onlyDigits, formatCardNumber, isValidCardNumber,
  formatExpiry, isValidExpiry, isValidCcv, CARD_BRAND,
} from '../lib/payment';

const EMPTY_FORM = { holder: '', number: '', expiry: '', ccv: '', address: '', city: '' };

export default function Checkout() {
  const navigate = useNavigate();
  const [cartItems, setCartItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [stockNote, setStockNote] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [touched, setTouched] = useState({ address: false, city: false });
  const [errors, setErrors] = useState({});
  const [showCcv, setShowCcv] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [geo, setGeo] = useState({ status: 'idle' });
  const [mapTarget, setMapTarget] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [payError, setPayError] = useState('');
  const aliveRef = useRef(true);
  const geoSeq = useRef(0);
  const geoAbort = useRef(null);

  useEffect(() => {
    aliveRef.current = true;
    (async () => {
      try {
        const rocks = await apiFetch('/api/rocks', { auth: false });
        const byId = new Map(rocks.map((r) => [r.id, r]));
        let adjusted = false;
        const enriched = getCart()
          .map((item) => {
            const product = byId.get(item.id);
            if (!product) return null;
            // Nunca pagar más unidades que el stock fresco de la API.
            const clamped = Math.min(item.quantity, product.stock);
            if (clamped !== item.quantity) {
              adjusted = true;
              setQuantityClamped(item.id, clamped, product.stock);
            }
            return clamped > 0 ? { ...product, quantity: clamped } : null;
          })
          .filter(Boolean);
        if (aliveRef.current) {
          setCartItems(enriched);
          if (adjusted) setStockNote('El stock cambió desde tu última visita: ajustamos las cantidades de tu carrito.');
        }
      } catch (e) {
        if (aliveRef.current) setLoadError(e.message);
      } finally {
        if (aliveRef.current) setLoading(false);
      }
    })();
    return () => {
      aliveRef.current = false;
      geoAbort.current?.abort();
    };
  }, []);

  const { net, iva, total } = withIva(cartItems.reduce((sum, i) => sum + i.price * i.quantity, 0));

  const setField = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  /** Detección de ciudad vía Nominatim (OSM). Si falla la red, la ciudad manual sigue siendo válida. */
  const detectCity = async (lat, lng) => {
    const seq = ++geoSeq.current;
    geoAbort.current?.abort();
    const controller = new AbortController();
    geoAbort.current = controller;
    const timer = setTimeout(() => controller.abort(), 8000);
    setGeo({ status: 'loading' });
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=14&accept-language=es`,
        { signal: controller.signal, headers: { Accept: 'application/json' } },
      );
      const data = await res.json();
      if (!aliveRef.current || seq !== geoSeq.current) return;
      const a = data?.address ?? {};
      const city = a.city || a.town || a.village || a.municipality || a.county || a.state_district;
      if (a.country_code && a.country_code !== 'cl') {
        setGeo({ status: 'foreign', country: a.country ?? 'otro país' });
      } else if (!city) {
        setGeo({ status: 'empty' });
      } else {
        setGeo({ status: 'ok', city });
        const street = a.road ? [a.road, a.house_number].filter(Boolean).join(' ') : '';
        setForm((f) => ({
          ...f,
          city: touched.city ? f.city : city,
          address: touched.address || !street ? f.address : street,
        }));
      }
    } catch {
      if (aliveRef.current && seq === geoSeq.current) setGeo({ status: 'offline' });
    } finally {
      clearTimeout(timer);
    }
  };

  const handlePick = (lat, lng) => { detectCity(lat, lng); };

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setGeo({ status: 'offline' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const t = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setMapTarget(t);
        detectCity(t.lat, t.lng);
      },
      () => setGeo({ status: 'offline' }),
      { timeout: 8000 },
    );
  };

  const validate = () => {
    const errs = {};
    if (!form.holder.trim()) errs.holder = 'El nombre del titular es obligatorio.';
    if (!isValidCardNumber(form.number)) errs.number = 'El número debe tener exactamente 16 dígitos.';
    if (!isValidExpiry(form.expiry)) errs.expiry = 'Vencimiento inválido o tarjeta vencida (MM/AA).';
    if (!isValidCcv(form.ccv)) errs.ccv = 'El CCV debe tener 3 dígitos.';
    if (!form.address.trim()) errs.address = 'La dirección es obligatoria.';
    if (!form.city.trim()) errs.city = 'La ciudad es obligatoria.';
    if (geo.status === 'foreign') errs.geo = `Ese punto está fuera de Chile (${geo.country}). Solo despachamos dentro de Chile.`;
    if (geo.status === 'empty') errs.geo = 'No hay una ciudad despachable en ese punto (¿mar o desierto?). Mueve el pin a una zona urbana.';
    return errs;
  };

  const handlePay = async () => {
    if (processing || cartItems.length === 0) return;
    setPayError('');
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setProcessing(true);
    try {
      // El backend simula ~5 s de pago, RECALCULA el IVA y re-valida stock con lock.
      const order = await apiFetch('/api/orders', {
        method: 'POST',
        timeout: 20000,
        body: {
          items: cartItems.map((i) => ({ rockId: i.id, quantity: i.quantity })),
          payment: {
            holder: form.holder.trim(),
            number: onlyDigits(form.number),
            expiry: form.expiry,
            ccv: form.ccv,
          },
          address: { address: form.address.trim(), city: form.city.trim() },
        },
      });
      clearCart(); // SOLO tras éxito: si el usuario sale antes, el carrito queda intacto.
      navigate(`/receipt/${order.id}`);
    } catch (e) {
      if (aliveRef.current) {
        setPayError(`La compra falló: ${e.message}`);
        setProcessing(false);
      }
    }
  };

  const geoChip = {
    idle: null,
    loading: <span className="geo-chip geo-muted">Detectando ciudad…</span>,
    ok: <span className="geo-chip geo-ok">✓ Ciudad detectada: {geo.city}</span>,
    empty: <span className="geo-chip geo-err">Sin ciudad despachable en ese punto. Mueve el pin.</span>,
    foreign: <span className="geo-chip geo-err">Fuera de Chile ({geo.country}). Solo despachamos dentro de Chile.</span>,
    offline: <span className="geo-chip geo-warn">Sin verificación de ubicación. Escribe tu ciudad manualmente.</span>,
  }[geo.status];

  return (
    <div className="app-container">
      <Header />
      <main className="container py-5 flex-grow-1">
        <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-4">
          <h1 className="mb-0">Checkout</h1>
          <Link to="/cart" className="btn btn-outline-dark btn-sm">← Volver al carrito</Link>
        </div>

        {loadError && <div className="alert alert-danger">{loadError}</div>}
        {stockNote && <div className="alert alert-success">{stockNote}</div>}
        {loading && <div className="page-center"><div className="pieca-spinner" /></div>}

        {!loading && !loadError && cartItems.length === 0 ? (
          <div className="text-center py-5">
            <p>Tu carrito está vacío. Agrega piedras antes de pagar.</p>
            <Link className="btn btn-light" to="/catalog">Ir al Catálogo</Link>
          </div>
        ) : (
          !loading && !loadError && (
            <div className="checkout-grid">
              <div className="checkout-steps">

                {/* ---------- 01 · RESUMEN ---------- */}
                <section className="checkout-panel">
                  <h2 className="checkout-step-title"><span className="step-num">01</span> Resumen del pedido</h2>
                  {cartItems.map((item) => (
                    <div key={item.id} className="checkout-item">
                      <img src={resolveImageUrl(item.imgdir)} alt={item.name} className="checkout-item-img" />
                      <div className="flex-grow-1">
                        <strong>{item.name}</strong>
                        <div><small className="text-secondary">{clp.format(item.price)} c/u × {item.quantity}</small></div>
                      </div>
                      <strong>{clp.format(item.price * item.quantity)}</strong>
                    </div>
                  ))}
                  <p className="mt-3 mb-0"><small className="text-secondary">
                    ¿Cambiar cantidades? <Link to="/cart" className="text-black">Vuelve al carrito</Link>. Si sales de esta
                    página, tu carrito se conserva y deberás ingresar el pago nuevamente.
                  </small></p>
                </section>

                {/* ---------- 02 · PAGO ---------- */}
                <section className="checkout-panel">
                  <h2 className="checkout-step-title"><span className="step-num">02</span> Pago con tarjeta</h2>
                  <div className="pay-layout">
                    <CardPreview number={form.number} holder={form.holder} expiry={form.expiry} flipped={flipped} />
                    <div className="pay-fields">
                      <div className="pay-accepted">
                        <span className="visa-badge">VISA</span>
                        <small className="text-secondary">Única marca aceptada.</small>
                      </div>
                      <div className="mb-3">
                        <label className="form-label" htmlFor="pay-holder">Nombre del titular</label>
                        <input id="pay-holder" className="form-control" autoComplete="cc-name"
                          value={form.holder} maxLength={100}
                          onChange={(e) => setField('holder', e.target.value)} />
                        {errors.holder && <div className="field-error">{errors.holder}</div>}
                      </div>
                      <div className="mb-3">
                        <label className="form-label" htmlFor="pay-number">Número de tarjeta (16 dígitos)</label>
                        <input id="pay-number" className="form-control pay-number-input" inputMode="numeric"
                          autoComplete="cc-number" placeholder="4242 4242 4242 4242"
                          value={form.number}
                          onChange={(e) => setField('number', formatCardNumber(e.target.value))} />
                        {errors.number && <div className="field-error">{errors.number}</div>}
                      </div>
                      <div className="row g-3">
                        <div className="col-6">
                          <label className="form-label" htmlFor="pay-expiry">Vencimiento (MM/AA)</label>
                          <input id="pay-expiry" className="form-control" inputMode="numeric" autoComplete="cc-exp"
                            placeholder="12/30" maxLength={5}
                            value={form.expiry}
                            onChange={(e) => setField('expiry', formatExpiry(e.target.value))} />
                          {errors.expiry && <div className="field-error">{errors.expiry}</div>}
                        </div>
                        <div className="col-6">
                          <label className="form-label" htmlFor="pay-ccv">CCV</label>
                          <div className="d-flex gap-2">
                            <input id="pay-ccv" className="form-control" inputMode="numeric" autoComplete="cc-csc"
                              type={showCcv ? 'text' : 'password'} placeholder="•••" maxLength={3}
                              value={form.ccv}
                              onFocus={() => setFlipped(true)} onBlur={() => setFlipped(false)}
                              onChange={(e) => setField('ccv', onlyDigits(e.target.value).slice(0, 3))} />
                            <button type="button" className="btn btn-outline-dark btn-sm pay-ccv-toggle"
                              aria-pressed={showCcv} onClick={() => setShowCcv((s) => !s)}>
                              {showCcv ? 'Ocultar' : 'Mostrar'}
                            </button>
                          </div>
                          {errors.ccv && <div className="field-error">{errors.ccv}</div>}
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                {/* ---------- 03 · DESPACHO ---------- */}
                <section className="checkout-panel">
                  <h2 className="checkout-step-title"><span className="step-num">03</span> Dirección de despacho</h2>
                  <p className="text-secondary mb-2">
                    Arrastra el pin o haz click en el mapa.
                  </p>
                  <CheckoutMap onPick={handlePick} target={mapTarget} />
                  <div className="d-flex align-items-center gap-2 flex-wrap my-2">
                    <button type="button" className="btn btn-outline-dark btn-sm" onClick={useMyLocation}>
                      📍 Usar mi ubicación
                    </button>
                    {geoChip}
                  </div>
                  {errors.geo && <div className="field-error mb-2">{errors.geo}</div>}
                  <div className="row g-3">
                    <div className="col-md-7">
                      <label className="form-label" htmlFor="ship-address">Dirección (calle y número)</label>
                      <input id="ship-address" className="form-control" autoComplete="street-address"
                        placeholder="Av. Providencia 1234" maxLength={255}
                        value={form.address}
                        onChange={(e) => { setTouched((t) => ({ ...t, address: true })); setField('address', e.target.value); }} />
                      {errors.address && <div className="field-error">{errors.address}</div>}
                    </div>
                    <div className="col-md-5">
                      <label className="form-label" htmlFor="ship-city">Ciudad</label>
                      <input id="ship-city" className="form-control" autoComplete="address-level2"
                        placeholder="Providencia" maxLength={100}
                        value={form.city}
                        onChange={(e) => { setTouched((t) => ({ ...t, city: true })); setField('city', e.target.value); }} />
                      {errors.city && <div className="field-error">{errors.city}</div>}
                    </div>
                  </div>
                </section>
              </div>

              {/* ---------- RESUMEN STICKY / PAGAR ---------- */}
              <aside className="checkout-summary">
                <h2 className="h5 mb-3">Total a pagar</h2>
                <div className="summary-row"><span>Subtotal neto</span><span>{clp.format(net)}</span></div>
                <div className="summary-row summary-iva">
                  <span>IVA ({Math.round(IVA_RATE * 100)}%)</span>
                  <span data-testid="iva-amount">{clp.format(iva)}</span>
                </div>
                <div className="summary-row summary-total"><span>Total con IVA</span><span>{clp.format(total)}</span></div>
                <p className="summary-note">
                  El IVA chileno se calcula sobre el neto y el backend lo confirma al pagar.
                  Este desglose es tu boleta: neto + IVA = total.
                </p>
                {payError && <div className="alert alert-danger mt-3">{payError}</div>}
                {Object.keys(errors).length > 0 && !payError && (
                  <div className="alert alert-danger mt-3">Revisa los campos marcados antes de pagar.</div>
                )}
                <button type="button" className="btn btn-light w-100 mt-3 pay-button"
                  onClick={handlePay} disabled={processing}>
                  {processing ? 'Procesando pago...' : `Pagar ${clp.format(total)}`}
                </button>
                {processing && (
                  <div className="text-center mt-3">
                    <div className="pieca-spinner mx-auto" />
                    <p className="mt-2 mb-0 summary-note">Procesando el pago. No cierres esta ventana.</p>
                  </div>
                )}
              </aside>
            </div>
          )
        )}
      </main>
      <Footer />
    </div>
  );
}