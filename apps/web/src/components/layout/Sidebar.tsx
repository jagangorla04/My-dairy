import { NavLink } from 'react-router-dom';
import { APP_CONFIG } from '../../config/app-config';
import { NAV_ITEMS } from '../../config/navigation';
import { useLanguage } from '../../context/LanguageContext';

export function Sidebar() {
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

  return (
    <aside
      aria-label="Primary Sidebar Navigation"
      className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-72 lg:flex-col lg:border-r lg:border-dairy-100 lg:bg-white"
    >
      <div className="flex h-20 items-center gap-3 border-b border-dairy-100 px-6">
        <img
          src="/icons/icon-192.png"
          alt="My Dairy logo"
          className="h-11 w-11 rounded-xl object-cover shadow-xs"
        />
        <div>
          <p className="text-lg font-bold tracking-tight text-dairy-900">{t.appTitle}</p>
          <p className="text-xs font-medium text-slate-500">
            {APP_CONFIG.currencySymbol} INR · {APP_CONFIG.timezone}
          </p>
        </div>
      </div>

      <nav className="flex-1 space-y-1.5 overflow-y-auto px-4 py-5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex min-h-12 items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition ${
                  isActive
                    ? 'bg-dairy-700 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-dairy-50 hover:text-dairy-900'
                }`
              }
            >
              <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{navLabelFor(item.to, item.label)}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-dairy-100 p-4">
        <div className="rounded-xl bg-dairy-50 p-3.5 text-xs text-dairy-900">
          <p className="font-semibold">Live Dairy Operations</p>
          <p className="mt-1 text-slate-600">
            Morning &amp; Evening sessions · Cash-only monthly ledger.
          </p>
        </div>
      </div>
    </aside>
  );
}
