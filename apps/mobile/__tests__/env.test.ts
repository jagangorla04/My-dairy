import { resolveApiBaseUrl } from '../src/config/env';

describe('Mobile environment configuration', () => {
  it('enforces https:// URLs in production builds', () => {
    expect(() => resolveApiBaseUrl('http://127.0.0.1:8787', false)).toThrow(
      /https:\/\//
    );
    expect(resolveApiBaseUrl('https://my-dairy-api-production.jagangorla04.workers.dev/', false)).toBe(
      'https://my-dairy-api-production.jagangorla04.workers.dev'
    );
  });

  it('allows local http:// API URLs in development mode only', () => {
    expect(resolveApiBaseUrl('http://10.0.2.2:8787/', true)).toBe('http://10.0.2.2:8787');
  });
});
