import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { apiFetch, resolveImageUrl, clp } from '../lib/api';
import { addToCart, getQuantity } from '../lib/cart';
import { useAuth } from '../lib/auth.jsx';

export default function ProductDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [rock, setRock] = useState(null);          // SIEMPRE el último dato del backend
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [inCart, setInCart] = useState(0);
  const [feedback, setFeedback] = useState(null);  // { type: 'ok' | 'err', text }
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    let alive = true;
    setRock(null); setNotFound(false); setError(''); setFeedback(null); setQuantity(1);
    apiFetch(`/api/rocks/${id}`, { auth: false })
      .then((data) => {
        if (!alive) return;
        setRock(data);
        setInCart(getQuantity(data.id));
      })
      .catch((e) => {
        if (!alive) return;
        if (e.status === 404) setNotFound(true);
        else setError(e.message);
      });
    return () => { alive = false; };
  }, [id]);

  const handleAddToCart = async () => {
    if (!user) {
      alert('Debe iniciar sesión para añadir productos al carrito.');
      navigate('/login');
      return;
    }
    if (!rock || checking) return;
    setChecking(true);
    setFeedback(null);
    try {
      // 1) Chequeo FRESCO contra el backend en cada clic.
      const fresh = await apiFetch(`/api/rocks/${rock.id}`, { auth: false });
      setRock(fresh); // la tabla de stock se re-renderiza desde esta respuesta

      // 2) ¿Alcanza el stock, contando lo que ya está en el carrito?
      const already = getQuantity(fresh.id);
      const available = Math.max(0, (fresh.stock ?? 0) - already);
      const wanted = Math.max(1, Math.floor(Number(quantity) || 1));

      if ((fresh.stock ?? 0) <= 0) {
        setFeedback({ type: 'err', text: 'Este producto se agotó.' });
      } else if (available <= 0) {
        setFeedback({ type: 'err', text: `Ya tienes el máximo disponible (${fresh.stock}) en tu carrito.` });
      } else {
        // 3) Añadir con clamp duro al stock del backend.
        const added = addToCart(fresh.id, wanted, fresh.stock);
        setInCart(getQuantity(fresh.id));
        if (added <= 0) {
          setFeedback({ type: 'err', text: `Ya tienes el máximo disponible (${fresh.stock}) en tu carrito.` });
        } else if (added < wanted) {
          setFeedback({ type: 'ok', text: `Solo quedaban ${added} unidad(es) disponibles. Se añadieron ${added}.` });
        } else {
          setFeedback({ type: 'ok', text: '¡Añadido al carrito!' });
        }
        setQuantity((q) => Math.max(1, Math.min(q, Math.max(1, (fresh.stock ?? 0) - getQuantity(fresh.id)))));
      }
    } catch (e) {
      if (e.status === 404) {
        setNotFound(true);
      } else {
        setFeedback({ type: 'err', text: `No se pudo verificar el stock: ${e.message}` });
      }
    } finally {
      setChecking(false);
    }
  };

  if (error) {
    return (
      <div className="app-container"><Header />
        <main className="container py-5"><div className="alert alert-danger">{error}</div></main>
        <Footer /></div>
    );
  }
  if (notFound) {
    return (
      <div className="app-container"><Header />
        <main className="container py-5 text-center text-black">
          <h1>Not Found</h1>
          <p>Esta roca no existe (o fue eliminada del catálogo).</p>
          <Link className="btn btn-light" to="/catalog">Volver al Catálogo</Link>
        </main>
        <Footer /></div>
    );
  }
  if (!rock) {
    return (
      <div className="app-container"><Header />
        <main className="page-center flex-grow-1"><div className="pieca-spinner" /></main>
        <Footer /></div>
    );
  }

  const stock = rock.stock ?? 0;
  const soldOut = stock <= 0;
  const maxAddable = Math.max(1, stock - inCart);
  const specs = [
    { label: 'Peso', value: `${rock.weight ?? 'N/A'} g` },
    { label: 'Altura', value: `${rock.height ?? 'N/A'} mm` },
    { label: 'Anchura', value: `${rock.width ?? 'N/A'} mm` },
    { label: 'Longitud', value: `${rock.length ?? 'N/A'} mm` },
    { label: 'Volumen', value: `${rock.volume ?? 'N/A'} mm³` },
    { label: 'Stock disponible', value: stock },
  ];

  return (
    <div className="app-container">
      <Header />
      <main className="container py-5 flex-grow-1">
        <div className="productAlign flex-wrap">
          <div className="productSquare">
            <img src={resolveImageUrl(rock.imgdir)} alt={rock.name} />
          </div>
          <div className="productDetails">
            <h1 className="text-black">{rock.name}</h1>
            <h2 className="mb-4 text-black">{clp.format(rock.price)}</h2>
            <table className="table table-dark">
              <tbody>
                {specs.map((spec) => (
                  <tr key={spec.label}><td>{spec.label}</td><td>{spec.value}</td></tr>
                ))}
                {inCart > 0 && (
                  <tr><td>En tu carrito</td><td>{inCart}</td></tr>
                )}
              </tbody>
            </table>
            {!soldOut && (
              <div className="d-flex align-items-center gap-3 mb-3">
                <label htmlFor="qty" className="form-label mb-0 text-black">Cantidad:</label>
                <input id="qty" type="number" className="form-control qty-input" min={1} max={maxAddable}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, Math.min(maxAddable, Number(e.target.value) || 1)))} />
              </div>
            )}
            <button className="btn btn-light px-4" onClick={handleAddToCart} disabled={soldOut || checking}>
              {soldOut ? 'Agotado' : checking ? 'Verificando stock...' : 'Añadir a carrito'}
            </button>
            {feedback && (
              <div className={`alert mt-3 py-2 ${feedback.type === 'ok' ? 'alert-success' : 'alert-danger'}`} role="alert">
                {feedback.text}
              </div>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}