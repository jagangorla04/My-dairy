import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from './StateViews';
import { StatusBadge } from './StatusBadge';
import { PageHeader } from './PageHeader';

interface PlaceholderPageProps {
  title: string;
  subtitle: string;
  icon: ReactNode;
  phaseLabel?: string;
  plannedCapabilities: string[];
}

export function PlaceholderPage({
  title,
  subtitle,
  icon,
  phaseLabel = 'Phase 1 Placeholder',
  plannedCapabilities,
}: PlaceholderPageProps) {
  return (
    <section className="space-y-6">
      <PageHeader
        title={title}
        subtitle={subtitle}
        badge={<StatusBadge tone="neutral" label={phaseLabel} />}
      />

      <EmptyState
        icon={icon}
        title={`${title} module is ready for Phase 2+`}
        description="This workspace route is wired into My Dairy's navigation and security shell. No mock business records are shown here until real database tables and authentication are enabled."
        action={
          <Link
            to="/"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-dairy-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-dairy-800"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Dashboard
          </Link>
        }
      />

      <div className="rounded-2xl border border-dairy-100 bg-white p-5 shadow-xs sm:p-6">
        <h2 className="text-base font-semibold text-slate-900">Planned Capabilities</h2>
        <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {plannedCapabilities.map((item) => (
            <li
              key={item}
              className="flex items-start gap-2.5 rounded-xl bg-dairy-50/70 px-3.5 py-2.5 text-sm text-slate-700"
            >
              <span
                className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-dairy-600"
                aria-hidden="true"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
