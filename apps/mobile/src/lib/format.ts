const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const kolkataDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const indianDisplayDateFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const indianDateTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

export const MILK_STEP_ML = 250;

export const QUICK_MILK_QUANTITIES_ML = [
  250,
  500,
  750,
  1000,
  1250,
  1500,
  1750,
  2000,
] as const;

export const TELUGU_QUANTITY_LABELS: Readonly<Record<number, string>> = {
  250: 'పావు లీటర్',
  500: 'అర లీటర్',
  750: 'ముప్పావు లీటర్',
  1000: 'ఒక లీటర్',
  1250: 'ఒకటింపావు లీటర్',
  1500: 'ఒకటిన్నర లీటర్',
  2000: 'రెండు లీటర్లు',
};

export function parseScaledDecimal(raw: string | number, scaleDigits: number): number | null {
  const str = String(raw).trim();
  if (!str) {
    return null;
  }
  const match = str.match(/^(\d+)(?:\.(\d+))?$/);
  if (!match) {
    return null;
  }

  const wholePart = match[1] ?? '0';
  const fracPart = match[2] ?? '';
  if (fracPart.length > scaleDigits) {
    return null;
  }

  const paddedFrac = fracPart.padEnd(scaleDigits, '0');
  const scale = 10 ** scaleDigits;
  const result = Number(wholePart) * scale + Number(paddedFrac);
  return Number.isSafeInteger(result) ? result : null;
}

export function parseQuantityInputToMl(raw: string, unit: 'ml' | 'L'): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  if (unit === 'ml') {
    if (!/^\d+$/.test(trimmed)) {
      return null;
    }
    const ml = Number(trimmed);
    return Number.isSafeInteger(ml) && ml <= 100_000 ? ml : null;
  }
  const ml = parseScaledDecimal(trimmed, 3);
  return ml !== null && ml <= 100_000 ? ml : null;
}

export function formatInputForUnit(ml: number, unit: 'ml' | 'L'): string {
  if (unit === 'ml') {
    return String(ml);
  }
  const whole = Math.trunc(ml / 1000);
  const rem = ml % 1000;
  if (rem === 0) {
    return String(whole);
  }
  return `${whole}.${String(rem).padStart(3, '0').replace(/0+$/, '')}`;
}

export function formatQuickQuantityLabel(ml: number): string {
  return ml < 1000 ? `${ml} ml` : formatMlToLiters(ml);
}

export function shiftKolkataDate(yyyyMmDd: string, deltaDays: number): string {
  const base = new Date(`${yyyyMmDd}T12:00:00+05:30`);
  if (Number.isNaN(base.getTime())) {
    return getKolkataToday();
  }
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return kolkataDateFormatter.format(base);
}

export function shiftKolkataMonth(yyyyMm: string, deltaMonths: number): string {
  const match = yyyyMm.match(/^(\d{4})-(\d{2})$/);
  if (!match) {
    return getKolkataCurrentMonth();
  }
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1 + deltaMonths;
  const date = new Date(Date.UTC(year, monthIndex, 15));
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getTeluguQuantityLabel(ml: number): string | null {
  return TELUGU_QUANTITY_LABELS[ml] ?? null;
}

export function formatPaiseToInr(paise: number): string {
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(paise));
  const rupees = Math.trunc(abs / 100);
  const remPaise = abs % 100;
  const formatted = inrFormatter.format(Number(`${rupees}.${String(remPaise).padStart(2, '0')}`));
  return `${sign}${formatted}`;
}

export function formatMlToLiters(ml: number): string {
  const whole = Math.trunc(ml / 1000);
  const rem = ml % 1000;
  if (rem === 0) {
    return `${whole} L`;
  }
  const trimmedFrac = String(rem).padStart(3, '0').replace(/0+$/, '');
  return `${whole}.${trimmedFrac} L`;
}

export function formatMlDual(ml: number): string {
  return `${ml} ml (${formatMlToLiters(ml)})`;
}

export function calculateDeliveryAmountPaise(
  quantityMl: number,
  ratePerLiterPaise: number
): number {
  if (quantityMl <= 0 || ratePerLiterPaise <= 0) {
    return 0;
  }
  const scaled = BigInt(quantityMl) * BigInt(ratePerLiterPaise) + 500n;
  return Number(scaled / 1000n);
}

export function rupeesToPaise(value: string | number): number {
  return parseScaledDecimal(value, 2) ?? 0;
}

export function isValidMilkQuantityMl(ml: number | null): ml is number {
  return ml !== null && Number.isInteger(ml) && ml >= 0 && ml <= 100_000 && ml % MILK_STEP_ML === 0;
}

export function getKolkataToday(): string {
  return kolkataDateFormatter.format(new Date());
}

export function getKolkataCurrentMonth(): string {
  return getKolkataToday().slice(0, 7);
}

export function formatIndianDate(yyyyMmDd: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(yyyyMmDd)) {
    return yyyyMmDd;
  }
  const date = new Date(`${yyyyMmDd}T12:00:00+05:30`);
  return Number.isNaN(date.getTime()) ? yyyyMmDd : indianDisplayDateFormatter.format(date);
}

export function calculateExpenseTotalPaise(
  quantityMilli: number,
  unitPricePaise: number
): number {
  if (quantityMilli <= 0 || unitPricePaise <= 0) {
    return 0;
  }
  const scaled = BigInt(quantityMilli) * BigInt(unitPricePaise) + 500n;
  return Number(scaled / 1000n);
}

export function formatMilliUnits(quantityMilli: number, unit?: string): string {
  const whole = Math.trunc(quantityMilli / 1000);
  const rem = Math.abs(quantityMilli % 1000);
  const numStr =
    rem === 0
      ? String(whole)
      : `${whole}.${String(rem).padStart(3, '0').replace(/0+$/, '')}`;
  return unit ? `${numStr} ${unit}` : numStr;
}

export function formatIndianDateTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  return Number.isNaN(date.getTime()) ? isoTimestamp : indianDateTimeFormatter.format(date);
}
