import {
  BarChart3,
  ChevronRight,
  LogOut,
  ReceiptText,
  Settings,
  Shield,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/AuthContext';

export function MorePage() {
  const { user, logout } = useAuth();
  const isOwner = user?.role === 'owner';
  const [confirmLogout, setConfirmLogout] = useState(false);

  const items = [
    {
      title: 'Monthly Billing',
      description: 'Monthly ₹ bills, carried balances, and finalization',
      to: '/billing',
      icon: ReceiptText,
    },
    {
      title: 'Reports & Export',
      description: 'Daily liters, missed deliveries, and CSV export',
      to: '/reports',
      icon: BarChart3,
    },
    {
      title: 'Dairy Settings & Password',
      description: 'Default milk rate, bill footer, and password',
      to: '/settings',
      icon: Settings,
    },
    ...(isOwner
      ? [
          {
            title: 'Manager Accounts',
            description: 'Add, enable, or disable Manager access',
            to: '/settings#team-accounts',
            icon: Users,
          },
          {
            title: 'Security Audit Logs',
            description: 'Review login, rate, delivery, and payment logs',
            to: '/settings#audit-logs',
            icon: Shield,
          },
        ]
      : []),
  ];

  return (
    <section className="space-y-4 sm:space-y-5">
      <PageHeader
        title="More"
        subtitle="Billing, reports, security settings, and account options."
        badge={
          user ? (
            <StatusBadge compact tone="success" label={`${user.fullName} · ${user.role}`} />
          ) : null
        }
      />

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-dairy-100 bg-white p-3.5 shadow-xs transition hover:border-dairy-200 hover:bg-dairy-50/40 sm:p-4"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-dairy-50 text-dairy-700 sm:h-12 sm:w-12">
                  <Icon className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-bold leading-snug text-slate-900 sm:text-base">
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
            </Link>
          );
        })}
      </div>

      <div className="rounded-2xl border border-dairy-100 bg-white p-3.5 shadow-xs sm:p-5">
        <button
          type="button"
          onClick={() => setConfirmLogout(true)}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-5 py-3 text-sm font-semibold text-red-900 transition hover:bg-red-100 sm:w-auto"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>

      <ConfirmDialog
        isOpen={confirmLogout}
        title="Sign Out of My Dairy?"
        description="Your active session will be closed and unsaved form entries will be cleared."
        confirmLabel="Sign Out"
        onCancel={() => setConfirmLogout(false)}
        onConfirm={() => {
          setConfirmLogout(false);
          void logout();
        }}
      />
    </section>
  );
}
