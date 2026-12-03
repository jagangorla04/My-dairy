import { useState, type ReactNode } from 'react';
import { Header } from './Header';
import { MobileBottomBar, MobileDrawer } from './MobileNav';
import { Sidebar } from './Sidebar';

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50 text-slate-900">
      <Sidebar />
      <MobileDrawer
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
      />

      <div className="min-w-0 lg:pl-72">
        <Header
          isMobileMenuOpen={isMobileMenuOpen}
          onToggleMobileMenu={() => setIsMobileMenuOpen((prev) => !prev)}
        />

        <main className="main-safe-bottom mx-auto w-full min-w-0 max-w-6xl px-3 pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pt-8">
          {children}
        </main>
      </div>

      <MobileBottomBar />
    </div>
  );
}
