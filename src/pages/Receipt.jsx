import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import Header from '../components/Header';
import Footer from '../components/Footer';
import StatusBadge from '../components/StatusBadge';
import { apiFetch, clp, resolveImageUrl } from '../lib/api';

const PIPELINE = ['PROCESSING', 'SHIPPING', 'DELIVERED'];
const PIPELINE_LABEL = { PROCESSING: 'En cola', SHIPPING: 'En envío', DELIVERED: 'Entregado' };

export default function Receipt() {
  const { id } = useParams();
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    apiFetch(`/api/orders/${id}`)
      .then((data) => { if (alive) setReceipt(data); })
      .catch((e) => { if (alive) setError(e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [id]);

  const status = receipt?.status;
  const inQueue = status === 'PROCESSING';
  const pipelineIndex = PIPELINE.indexOf(status);

  return (
    <div className="app-container">
      <Header />
      <main className="container py-5 flex-grow-1">
        {loading && <div className="page-center"><div className="pieca-spinner" /></div>}
        {error && (
          <div className="text-center py-5 text-black">
            <div className="alert alert-danger text-black">{error}</div>
            <Link className="btn btn-light" to="/orders">Ver mis pedidos</Link>
          </div>
        )}
        {!loading && !error && receipt && (
          <div className="accountBox accountBox-wide mx-auto text-black">
            <h1 className="mb-3 text-black">¡Pedido Confirmado!</h1>
            <p className="mb-1 text-black">Boleta: <strong>BOL-{receipt.id}</strong></p>
            <p className="mb-1 text-black">Estado: <StatusBadge status={receipt.status} /></p>
            <p className="text-black">Fecha: {new Date(receipt.orderdate).toLocaleString('es-CL')}</p>

            {/* ---------- Cola de procesamiento ---------- */}
            {(status === 'PROCESSING' || status === 'SHIPPING' || status === 'DELIVERED') && (
              <section className="queue-panel">
                <h2 className="h5 mb-3 text-black">Cola de procesamiento</h2>
                <div className="progress-track mb-3">
                  {PIPELINE.map((step, i) => (
                    <div key={step}
                      className={`progress-step ${i < pipelineIndex ? 'done' : ''} ${i === pipelineIndex ? 'current' : ''}`}>
                      <span className="progress-dot">{i < pipelineIndex ? '✓' : i + 1}</span>
                      <span className="progress-label">{PIPELINE_LABEL[step]}</span>
                    </div>
                  ))}
                </div>
                <div className="queue-list">
                  {receipt.items.map((item, index) => (
                    <div key={item.id} className="queue-row">
                      <span className="queue-pos">#{index + 1}</span>
                      <img className="queue-thumb" src={resolveImageUrl(item.rock?.imgdir)} alt={item.rock?.name ?? 'Producto'} />
                      <div className="flex-grow-1">
                        <strong>{item.rock?.name ?? 'Producto'}</strong>
                        <div><small className="text-secondary">× {item.quantity} · {clp.format(item.subtotal)}</small></div>
                      </div>
                      <span className={`queue-state ${inQueue ? 'queue-state-waiting' : ''}`}>
                        {inQueue ? 'En cola' : PIPELINE_LABEL[status]}
                      </span>
                    </div>
                  ))}
                </div>
                {inQueue && (
                  <div className="queue-actions">
                    <p className="mb-2"><small className="text-secondary">
                      Mientras el pedido esté en cola puedes cancelarlo. Cancelar es irreversible
                      y el reembolso depende del emisor de tu tarjeta.
                    </small></p>
                    <Link className="btn btn-danger" to={`/orders/${receipt.id}/cancel`}>Cancelar pedido</Link>
                  </div>
                )}
                {status === 'SHIPPING' && (
                  <p className="receipt-footnote"><small className="text-secondary">Tu pedido ya fue despachado: ya no puede cancelarse.</small></p>
                )}
                {status === 'DELIVERED' && (
                  <p className="receipt-footnote"><small className="text-secondary">Pedido entregado. ¡Disfruta tus piedras!</small></p>
                )}
              </section>
            )}

            {status === 'CANCELLED' && (
              <div className="alert alert-danger receipt-alert" role="alert">
                Este pedido fue <strong>cancelado permanentemente</strong>. El stock volvió al catálogo.
                Si aplica reembolso, el plazo depende del emisor de tu tarjeta (5 a 10 días hábiles como referencia).
              </div>
            )}
            {status === 'FAILED' && (
              <div className="alert alert-danger receipt-alert" role="alert">
                El pago de este pedido <strong>falló</strong>. El stock fue devuelto al catálogo.
              </div>
            )}

            {/* ---------- Detalle monetario con IVA ---------- */}
            <h2 className="h5 receipt-section-title text-black">Resumen del Pedido:</h2>
            <ul className="list-unstyled text-black">
              {receipt.items.map((item) => (
                <li key={item.id} className="d-flex justify-content-between py-1 text-black">
                  <span className="text-black">{item.rock?.name ?? 'Producto'} (x{item.quantity})</span>
                  <span className="text-black">{clp.format(item.subtotal)}</span>
                </li>
              ))}
            </ul>
            <div className="receipt-totals border-top border-secondary pt-2">
              {receipt.net != null && (
                <div className="d-flex justify-content-between text-black">
                  <span>Subtotal neto</span><span>{clp.format(receipt.net)}</span>
                </div>
              )}
              {receipt.iva != null && (
                <div className="d-flex justify-content-between receipt-iva text-black">
                  <span>IVA (19%)</span><span>{clp.format(receipt.iva)}</span>
                </div>
              )}
              <div className="d-flex justify-content-between mt-1 text-black">
                <strong>Total Pagado:</strong>
                <strong>{clp.format(receipt.total)}</strong>
              </div>
            </div>

            {/* ---------- Pago y despacho ---------- */}
            {(receipt.cardLast4 || receipt.address) && (
              <div className="receipt-meta">
                {receipt.cardLast4 && (
                  <p className="mb-1 text-black">
                    Pago: <span className="visa-badge visa-badge-sm">{receipt.cardBrand ?? 'VISA'}</span>{' '}
                    •••• {receipt.cardLast4} · {receipt.cardHolder}
                  </p>
                )}
                {receipt.address && (
                  <p className="mb-0 text-black">Despacho: {receipt.address}, {receipt.city}</p>
                )}
              </div>
            )}

            <p className="text-secondary receipt-footnote text-black">
              El detalle del pedido ha sido guardado en tu cuenta. Puedes seguir su estado en "Mis Pedidos".
            </p>
            <div className="d-flex gap-2 mt-3">
              <Link className="btn btn-light" to="/">Volver al Inicio</Link>
              <Link className="btn btn-outline-light" to="/orders">Mis Pedidos</Link>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}