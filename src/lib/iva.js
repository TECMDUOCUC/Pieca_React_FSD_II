/**
 * IVA chileno (19%) sobre precios netos del catálogo.
 * Espejo EXACTO de com.pieca.fsd.service.IvaCalculator: Math.round(net * rate).
 * Esto es solo una previsualización: el backend recalcula y persiste neto/IVA/total.
 */
export const IVA_RATE = 0.19;

export function ivaOn(net) {
  return Math.round(net * IVA_RATE);
}

export function withIva(net) {
  const iva = ivaOn(net);
  return { net, iva, total: net + iva };
}