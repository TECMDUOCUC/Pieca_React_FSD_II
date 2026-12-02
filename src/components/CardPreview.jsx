import { displayCardNumber } from '../lib/payment';

/** Tarjeta VISA decorativa en vivo. Se voltea al enfocar el CCV. Nunca muestra el CCV real. */
export default function CardPreview({ number = '', holder = '', expiry = '', flipped = false }) {
  return (
    <div className={`pay-card ${flipped ? 'is-flipped' : ''}`} aria-hidden="true">
      <div className="pay-card-inner">
        <div className="pay-card-face pay-card-front">
          <div className="pay-card-top">
            <span className="pay-card-bank">PIECA BANK</span>
            <span className="pay-card-brand">VISA</span>
          </div>
          <div className="pay-card-chip">
            <svg viewBox="0 0 48 36" width="44" height="33">
              <rect x="1" y="1" width="46" height="34" rx="6" fill="#e8c568" stroke="#a8842c" strokeWidth="2" />
              <path d="M1 12h14M1 24h14M33 12h14M33 24h14M24 1v10M24 25v10" stroke="#a8842c" strokeWidth="2" fill="none" />
              <rect x="15" y="11" width="18" height="14" rx="3" fill="none" stroke="#a8842c" strokeWidth="2" />
            </svg>
          </div>
          <div className="pay-card-number">{displayCardNumber(number)}</div>
          <div className="pay-card-bottom">
            <div>
              <div className="pay-card-label">TITULAR</div>
              <div className="pay-card-value">{(holder || 'NOMBRE APELLIDO').toUpperCase()}</div>
            </div>
            <div>
              <div className="pay-card-label">VENCE</div>
              <div className="pay-card-value">{expiry || 'MM/AA'}</div>
            </div>
          </div>
          <div className="pay-card-shine" />
        </div>
        <div className="pay-card-face pay-card-back">
          <div className="pay-card-stripe" />
          <div className="pay-card-ccv-row">
            <span className="pay-card-ccv-band" />
            <span className="pay-card-ccv">•••</span>
          </div>
          <div className="pay-card-brand pay-card-brand-back">VISA</div>
        </div>
      </div>
    </div>
  );
}