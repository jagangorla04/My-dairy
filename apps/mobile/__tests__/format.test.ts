import {
  calculateDeliveryAmountPaise,
  formatMlDual,
  formatPaiseToInr,
  getTeluguQuantityLabel,
  isValidMilkQuantityMl,
} from '../src/lib/format';

describe('Mobile quantity, Telugu label, and ₹ paise formatting', () => {
  it('validates non-negative 250 ml increments and rejects 100 ml and 300 ml', () => {
    expect(isValidMilkQuantityMl(0)).toBe(true);
    expect(isValidMilkQuantityMl(250)).toBe(true);
    expect(isValidMilkQuantityMl(500)).toBe(true);
    expect(isValidMilkQuantityMl(750)).toBe(true);
    expect(isValidMilkQuantityMl(1000)).toBe(true);
    expect(isValidMilkQuantityMl(1250)).toBe(true);
    expect(isValidMilkQuantityMl(100)).toBe(false);
    expect(isValidMilkQuantityMl(300)).toBe(false);
    expect(isValidMilkQuantityMl(-250)).toBe(false);
  });

  it('calculates exact integer paise amounts at ₹60, ₹65, and ₹70 per litre', () => {
    expect(calculateDeliveryAmountPaise(250, 6000)).toBe(1500);
    expect(calculateDeliveryAmountPaise(750, 6500)).toBe(4875);
    expect(calculateDeliveryAmountPaise(1250, 7000)).toBe(8750);
    expect(formatPaiseToInr(4875)).toBe('₹48.75');
  });

  it('returns expected dual ml/L strings and Telugu labels', () => {
    expect(formatMlDual(1250)).toBe('1250 ml (1.25 L)');
    expect(getTeluguQuantityLabel(250)).toBe('పావు లీటర్');
    expect(getTeluguQuantityLabel(500)).toBe('అర లీటర్');
    expect(getTeluguQuantityLabel(750)).toBe('ముప్పావు లీటర్');
    expect(getTeluguQuantityLabel(1000)).toBe('ఒక లీటర్');
    expect(getTeluguQuantityLabel(1500)).toBe('ఒకటిన్నర లీటర్');
    expect(getTeluguQuantityLabel(2000)).toBe('రెండు లీటర్లు');
  });
});
