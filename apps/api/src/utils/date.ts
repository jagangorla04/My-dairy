const kolkataDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function getKolkataDateString(date: Date = new Date()): string {
  return kolkataDateFormatter.format(date);
}

export function getKolkataMonthString(date: Date = new Date()): string {
  return getKolkataDateString(date).slice(0, 7);
}

export function getPreviousMonthString(billingMonth: string): string {
  const [yearStr, monthStr] = billingMonth.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error(`Invalid billing month: ${billingMonth}`);
  }
  if (month === 1) {
    return `${year - 1}-12`;
  }
  return `${year}-${String(month - 1).padStart(2, '0')}`;
}
