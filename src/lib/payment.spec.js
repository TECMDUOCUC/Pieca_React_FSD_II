import {
  onlyDigits, formatCardNumber, isValidCardNumber,
  formatExpiry, isValidExpiry, isValidCcv, displayCardNumber,
} from './payment';

describe('payment.js (VISA simulado)', () => {
  it('onlyDigits elimina todo lo que no sea dígito', () => {
    expect(onlyDigits('42a42-4 2b')).toBe('424242');
    expect(onlyDigits(null)).toBe('');
  });

  it('formatea en grupos de 4 y corta a 16 dígitos', () => {
    expect(formatCardNumber('4242424242424242')).toBe('4242 4242 4242 4242');
    expect(formatCardNumber('4242abcd4242')).toBe('4242 4242');
    expect(formatCardNumber('99999999999999999999')).toBe('9999 9999 9999 9999');
  });

  it('valida exactamente 16 dígitos', () => {
    expect(isValidCardNumber('4242 4242 4242 4242')).toBe(true);
    expect(isValidCardNumber('424242424242424')).toBe(false);   // 15
    expect(isValidCardNumber('42424242424242424')).toBe(false); // 17
    expect(isValidCardNumber('424242424242424a')).toBe(false);
  });

  it('formatea vencimiento MM/AA', () => {
    expect(formatExpiry('1230')).toBe('12/30');
    expect(formatExpiry('1')).toBe('1');
    expect(formatExpiry('12/3')).toBe('12/3');
    expect(formatExpiry('ab12cd30')).toBe('12/30');
  });

  it('valida vencimiento calendario contra una fecha fija', () => {
    const now = new Date(2026, 11, 2); // 2 dic 2026
    expect(isValidExpiry('12/26', now)).toBe(true);  // vence a fin de mes
    expect(isValidExpiry('01/27', now)).toBe(true);
    expect(isValidExpiry('11/26', now)).toBe(false); // noviembre ya pasó
    expect(isValidExpiry('01/20', now)).toBe(false);
    expect(isValidExpiry('13/30', now)).toBe(false); // mes inválido
    expect(isValidExpiry('00/30', now)).toBe(false);
    expect(isValidExpiry('1230', now)).toBe(false);  // sin slash
  });

  it('CCV: exactamente 3 dígitos', () => {
    expect(isValidCcv('123')).toBe(true);
    expect(isValidCcv('12')).toBe(false);
    expect(isValidCcv('1234')).toBe(false);
    expect(isValidCcv('12a')).toBe(false);
  });

  it('displayCardNumber rellena con bullets en grupos de 4', () => {
    expect(displayCardNumber('4242')).toBe('4242 •••• •••• ••••');
    expect(displayCardNumber('')).toBe('•••• •••• •••• ••••');
    expect(displayCardNumber('4242424242424242')).toBe('4242 4242 4242 4242');
  });
});