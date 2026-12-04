import { NavLink, useLocation } from 'react-router-dom';
import { MOBILE_TABS, NAV_ITEMS, type NavItem } from '../../config/navigation';
import { useLanguage } from '../../context/LanguageContext';

interface MobileNavProps {
  isOpen: boolean;
  onClose: () => void;
}

export function MobileDrawer({ isOpen, onClose }: MobileNavProps) {
  const { t } = useLanguage();

  const navLabelFor = (to: string, fallback: string) => {
    switch (to) {
      case '/':
        return t.navHome;
      case '/delivery/morning':
        return t.navMorning;
      case '/delivery/evening':
        return t.navEvening;
      case '/customers':
        return t.navCustomers;
      case '/billing':
        return t.navBilling;
      case '/payments':
        return t.navPayments;
      case '/reports':
        return t.navReports;
      case '/settings':
        return t.navSettings;
      default:
        return fallback;
    }
  };

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-40 lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Mobile Navigation"
    >
      <div className="fixed inset-0 bg-slate-900/40" onClick={onClose} aria-hidden="true" />
      <nav className="relative z-10 flex h-full w-76 max-w-[85vw] flex-col bg-white p-4 pt-safe pb-safe shadow-xl">
        <p className="px-3 py-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          {t.appTitle}
        </p>
        <div className="mt-2 flex-1 space-y-1.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={onClose}
                className={({ isActive }) =>
                  `flex min-h-12 items-center gap-3 rounded-xl px-4 py-3 text-base font-semibold transition ${
                    isActive
                      ? 'bg-dairy-700 text-white'
                      : 'text-slate-700 hover:bg-dairy-50 hover:text-dairy-900'
                  }`
                }
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{navLabelFor(item.to, item.label)}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

function isTabActive(pathname: string, item: NavItem): boolean {
  if (item.to === '/') {
    return pathname === '/';
  }
  if (item.matchPrefixes && item.matchPrefixes.length > 0) {
    return item.matchPrefixes.some((prefix) => pathname.startsWith(prefix));
  }
  return pathname === item.to;
}

export function MobileBottomBar() {
  const { pathname } = useLocation();
  const { t } = useLanguage();

  const mobileLabelFor = (to: string, fallback: string) => {
    switch (to) {
      case '/':
        return t.navHome;
      case '/deliveries':
        return t.navDelivery;
      case '/customers':
        return t.navCustomers;
      case '/payments':
        return t.navPayments;
      case '/more':
        return t.navMore;
      default:
        return fallback;
    }
  };

  return (
    <nav
      aria-label="Quick Mobile Navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-dairy-100 bg-white/95 pb-safe backdrop-blur-xs lg:hidden"
    >
      <div className="grid grid-cols-5 gap-0.5 px-1 py-1.5">
        {MOBILE_TABS.map((item) => {
          const Icon = item.icon;
          const active = isTabActive(pathname, item);
          return (
            <NavLink
              key={item.to}
              to={item.to}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-0.5 py-1.5 text-center text-[10px] font-semibold leading-none tracking-tight transition min-[375px]:text-[11px] ${
                active
                  ? 'bg-dairy-50 text-dairy-800'
                  : 'text-slate-600 hover:text-dairy-800'
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">{mobileLabelFor(item.to, item.shortLabel)}</span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
