/**
 * Pago SIMULADO: solo VISA. No hay Luhn ni redes de pago:
 * se valida forma (solo dígitos + largo exacto) y vencimiento calendario.
 */
export const CARD_DIGITS = 16;
export const CCV_DIGITS = 3;
export const CARD_BRAND = 'VISA';

export const onlyDigits = (value) => String(value ?? '').replace(/\D/g, '');

/** 4242424242424242 -> "4242 4242 4242 4242" (máx 16 dígitos). */
export function formatCardNumber(value) {
  return onlyDigits(value).slice(0, CARD_DIGITS).replace(/(\d{4})(?=\d)/g, '$1 ');
}

export const isValidCardNumber = (value) => onlyDigits(value).length === CARD_DIGITS;

/** 1230 -> "12/30" (máx 4 dígitos). */
export function formatExpiry(value) {
  const d = onlyDigits(value).slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
}

/** MM/AA válido y no vencida (válida hasta el último día del mes). */
export function isValidExpiry(value, now = new Date()) {
  const m = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(String(value ?? ''));
  if (!m) return false;
  const month = Number(m[1]);
  const year = 2000 + Number(m[2]);
  const firstDayAfter = new Date(year, month, 1);
  return firstDayAfter > now;
}

export const isValidCcv = (value) => /^\d{3}$/.test(String(value ?? ''));

/** Vista de la tarjeta: dígitos escritos + relleno con bullets, en grupos de 4. */
export function displayCardNumber(value) {
  const digits = onlyDigits(value).slice(0, CARD_DIGITS).padEnd(CARD_DIGITS, '•');
  return digits.match(/.{4}/g).join(' ');
}