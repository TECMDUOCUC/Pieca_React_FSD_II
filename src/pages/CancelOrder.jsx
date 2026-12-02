import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import Header from '../components/Header';
import Footer from '../components/Footer';
import StatusBadge from '../components/StatusBadge';
import { apiFetch, clp } from '../lib/api';

/**
 * Página de advertencia previa a cancelar. Cancelar es IRREVERSIBLE:
 * exige confirmación explícita y explica que el reembolso depende del emisor.
 */
export default function CancelOrder() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [cancelError, setCancelError] = useState('');

  useEffect(() => {
    let alive = true;
    apiFetch(`/api/orders/${id}`)
      .then((data) => { if (alive) setOrder(data); })
      .catch((e) => { if (alive) setError(e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [id]);

  const handleCancel = async () => {
    if (!ack || busy) return;
    setBusy(true);
    setCancelError('');
    try {
      const cancelled = await apiFetch(`/api/orders/${id}/cancel`, { method: 'POST' });
      setOrder(cancelled);
      setDone(true);
    } catch (e) {
      setCancelError(e.message);
      setBusy(false);
    }
  };

  const cancellable = order?.status === 'PROCESSING';

  return (
    <div className="app-container">
      <Header />
      <main className="container py-5 flex-grow-1">
        <div className="accountBox mx-auto">
          {loading && <div className="page-center"><div className="pieca-spinner" /></div>}
          {error && (
            <div className="text-center py-4">
              <div className="alert alert-danger">{error}</div>
              <Link className="btn btn-light" to="/orders">Ver mis pedidos</Link>
            </div>
          )}

          {!loading && !error && order && done && (
            <div className="cancel-done text-center">
              <div className="cancel-done-icon">✕</div>
              <h1 className="h3 mb-2">Pedido cancelado</h1>
              <p>El pedido <strong>BOL-{order.id}</strong> quedó en estado <StatusBadge status="CANCELLED" /> de forma permanente.
                El stock fue devuelto al catálogo.</p>
              <p className="text-secondary">
                Si aplica reembolso a tu tarjeta {order.cardBrand ?? 'VISA'} •••• {order.cardLast4 ?? '----'},
                el plazo depende de tu banco emisor (habitualmente 5 a 10 días hábiles).
              </p>
              <div className="d-flex gap-2 justify-content-center mt-3">
                <Link className="btn btn-light" to="/orders">Mis Pedidos</Link>
                <Link className="btn btn-outline-dark" to="/catalog">Volver al Catálogo</Link>
              </div>
            </div>
          )}

          {!loading && !error && order && !done && !cancellable && (
            <div className="text-center py-4">
              <h1 className="h3 mb-3">Este pedido ya no puede cancelarse</h1>
              <p>El pedido <strong>BOL-{order.id}</strong> está en estado <StatusBadge status={order.status} />.
                Solo se pueden cancelar pedidos que aún están en cola de procesamiento.</p>
              <div className="d-flex gap-2 justify-content-center mt-3">
                <Link className="btn btn-light" to={`/receipt/${order.id}`}>Ver recibo</Link>
                <Link className="btn btn-outline-dark" to="/orders">Mis Pedidos</Link>
              </div>
            </div>
          )}

          {!loading && !error && order && !done && cancellable && (
            <>
              <h1 className="h3 mb-1">Cancelar pedido BOL-{order.id}</h1>
              <p className="text-secondary mb-4">Estás a punto de cancelar esta compra. Lee con atención antes de continuar.</p>

              <div className="cancel-items mb-4">
                {order.items.map((item) => (
                  <div key={item.id} className="checkout-item">
                    <div className="flex-grow-1">
                      <strong>{item.rock?.name ?? 'Producto'}</strong>
                      <div><small className="text-secondary">× {item.quantity}</small></div>
                    </div>
                    <strong>{clp.format(item.subtotal)}</strong>
                  </div>
                ))}
                <div className="summary-row-light"><span>Neto</span><span>{clp.format(order.net ?? order.total)}</span></div>
                {order.iva != null && (
                  <div className="summary-row-light"><span>IVA (19%)</span><span>{clp.format(order.iva)}</span></div>
                )}
                <div className="summary-row-light summary-row-strong"><span>Total pagado</span><span>{clp.format(order.total)}</span></div>
                {order.cardLast4 && (
                  <p className="mt-2 mb-0"><small className="text-secondary">
                    Pagado con {order.cardBrand ?? 'VISA'} •••• {order.cardLast4} a nombre de {order.cardHolder}.
                  </small></p>
                )}
              </div>

              <div className="cancel-warning" role="alert">
                <div className="cancel-warning-head">
                  <span className="cancel-warning-icon">⚠</span>
                  <strong>Esta acción es irreversible y no se puede deshacer.</strong>
                </div>
                <ul className="mb-0 mt-2">
                  <li>El pedido pasará a <strong>CANCELADO</strong> para siempre: no podrás reactivarlo ni recuperar esta boleta como compra activa.</li>
                  <li>Las piedras vuelven al catálogo inmediatamente y <strong>otro cliente puede comprarlas</strong>.</li>
                  <li><strong>El reembolso NO está garantizado.</strong> Depende del emisor y del tipo de tarjeta {order.cardBrand ?? 'VISA'} usada:
                    las tarjetas de crédito suelen reembolsar en 5 a 10 días hábiles; algunas tarjetas de débito y prepago
                    pueden demorar más o no admitir reembolso automático.</li>
                  <li>Si el pedido ya fue despachado, su cancelación <strong>NO será aprobada.</strong></li>
                </ul>
              </div>

              {cancelError && <div className="alert alert-danger mt-3">{cancelError}</div>}

              <label className="cancel-ack mt-4">
                <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
                <span>Entiendo que cancelar es <strong>irreversible</strong> y que el reembolso depende del emisor de mi tarjeta.</span>
              </label>

              <div className="d-flex gap-2 flex-wrap mt-4">
                <Link className="btn btn-light" to={`/receipt/${order.id}`}>Volver y conservar mi pedido</Link>
                <button type="button" className="btn btn-danger" onClick={handleCancel} disabled={!ack || busy}>
                  {busy ? 'Cancelando...' : 'Cancelar definitivamente'}
                </button>
              </div>
            </>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}