import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/ui/StateViews';

export function NotFoundPage() {
  return (
    <div className="py-8">
      <EmptyState
        title="Page Not Found"
        description="The page you requested does not exist in My Dairy."
        action={
          <Link
            to="/"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-dairy-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-dairy-800"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Return to Dashboard
          </Link>
        }
      />
    </div>
  );
}
