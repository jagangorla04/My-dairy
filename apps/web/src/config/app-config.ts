export const APP_CONFIG = {
  appName: import.meta.env.VITE_APP_NAME || 'My Dairy',
  timezone: import.meta.env.VITE_APP_TIMEZONE || 'Asia/Kolkata',
  currencySymbol: '₹',
  currencyCode: 'INR',
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, ''),
  sessions: ['Morning', 'Evening'] as const,
  paymentMethod: 'Cash only',
  roles: ['Owner', 'Manager'] as const,
} as const;
