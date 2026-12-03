import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const publicDir = path.resolve(__dirname, '../../public');

describe('PWA Manifest & Service Worker Security', () => {
  it('provides a valid installable web app manifest for My Dairy on Android', () => {
    const manifestPath = path.join(publicDir, 'manifest.webmanifest');
    const raw = fs.readFileSync(manifestPath, 'utf8');
    const manifest = JSON.parse(raw) as {
      name: string;
      short_name: string;
      display: string;
      theme_color: string;
      background_color: string;
      start_url: string;
      icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
    };

    expect(manifest.name).toBe('My Dairy');
    expect(manifest.short_name).toBe('My Dairy');
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('/');
    expect(manifest.theme_color).toBe('#15803d');
    expect(manifest.background_color).toBe('#f8fafc');

    const icon192 = manifest.icons.find((i) => i.sizes === '192x192');
    const icon512 = manifest.icons.find((i) => i.sizes === '512x512');
    expect(icon192).toBeDefined();
    expect(icon512).toBeDefined();

    for (const icon of manifest.icons) {
      const filePath = path.join(publicDir, icon.src.replace(/^\//, ''));
      expect(fs.existsSync(filePath)).toBe(true);
    }
  });

  it('provides offline fallback page and excludes /api/* and non-GET requests from service worker caching', () => {
    const offlinePath = path.join(publicDir, 'offline.html');
    expect(fs.existsSync(offlinePath)).toBe(true);
    const offlineHtml = fs.readFileSync(offlinePath, 'utf8');
    expect(offlineHtml).toContain('My Dairy is Offline');

    const swPath = path.join(publicDir, 'sw.js');
    const swCode = fs.readFileSync(swPath, 'utf8');

    // Must explicitly bypass non-GET and /api/ requests
    expect(swCode).toContain("request.method !== 'GET'");
    expect(swCode).toContain("url.pathname.startsWith('/api/')");
    // Must support controlled updates
    expect(swCode).toContain('SKIP_WAITING');
    // Must never precache API routes in SHELL_ASSETS
    const shellAssetsBlock = swCode.match(/SHELL_ASSETS\s*=\s*\[([\s\S]*?)\]/)?.[1] ?? '';
    expect(shellAssetsBlock).not.toContain('/api/');
  });
});
