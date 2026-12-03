import { describe, expect, it } from 'vitest';
import {
  calculateDeliveryAmountPaise,
  formatMlDual,
  formatMlToLiters,
  formatPaiseToInr,
  getTeluguQuantityLabel,
  isValidMilkQuantityMl,
  litersToMl,
  parseQuantityInputToMl,
  rupeesToPaise,
} from '../lib/format';

describe('Exact Milk Quantity & INR Integer Formatters', () => {
  it('validates 250 ml increments and rejects 100 ml / 300 ml', () => {
    for (const valid of [0, 250, 500, 750, 1000, 1250, 1500, 1750, 2000]) {
      expect(isValidMilkQuantityMl(valid)).toBe(true);
    }
    for (const invalid of [-250, 100, 300, 499, 1100, null]) {
      expect(isValidMilkQuantityMl(invalid)).toBe(false);
    }
  });

  it('parses manual ml and litre inputs without floating-point errors', () => {
    expect(parseQuantityInputToMl('250', 'ml')).toBe(250);
    expect(parseQuantityInputToMl('1250', 'ml')).toBe(1250);
    expect(parseQuantityInputToMl('0.25', 'L')).toBe(250);
    expect(parseQuantityInputToMl('0.75', 'L')).toBe(750);
    expect(parseQuantityInputToMl('1', 'L')).toBe(1000);
    expect(parseQuantityInputToMl('1.25', 'L')).toBe(1250);
    expect(parseQuantityInputToMl('1.75', 'L')).toBe(1750);
    expect(litersToMl('1.25')).toBe(1250);
    expect(rupeesToPaise('65.50')).toBe(6550);
  });

  it('calculates exact amounts at ₹60, ₹65, and ₹70 per litre', () => {
    expect(calculateDeliveryAmountPaise(250, 6000)).toBe(1500);
    expect(calculateDeliveryAmountPaise(750, 6000)).toBe(4500);
    expect(calculateDeliveryAmountPaise(1250, 6000)).toBe(7500);

    expect(calculateDeliveryAmountPaise(250, 6500)).toBe(1625);
    expect(calculateDeliveryAmountPaise(750, 6500)).toBe(4875);
    expect(calculateDeliveryAmountPaise(1250, 6500)).toBe(8125);

    expect(calculateDeliveryAmountPaise(250, 7000)).toBe(1750);
    expect(calculateDeliveryAmountPaise(750, 7000)).toBe(5250);
    expect(calculateDeliveryAmountPaise(1250, 7000)).toBe(8750);
  });

  it('formats quantities in litres and millilitres and ₹ currency cleanly', () => {
    expect(formatMlToLiters(250)).toBe('0.25 L');
    expect(formatMlToLiters(1250)).toBe('1.25 L');
    expect(formatMlDual(750)).toBe('750 ml (0.75 L)');
    expect(formatPaiseToInr(1625)).toBe('₹16.25');
    expect(formatPaiseToInr(8125)).toBe('₹81.25');
  });

  it('returns Telugu quantity descriptions for 250 ml, 500 ml, 750 ml, and 1000 ml', () => {
    expect(getTeluguQuantityLabel(250)).toBe('పావు లీటర్');
    expect(getTeluguQuantityLabel(500)).toBe('అర లీటర్');
    expect(getTeluguQuantityLabel(750)).toBe('ముప్పావు లీటర్');
    expect(getTeluguQuantityLabel(1000)).toBe('ఒక లీటర్');
    expect(getTeluguQuantityLabel(1250)).toBeNull();
  });
});
