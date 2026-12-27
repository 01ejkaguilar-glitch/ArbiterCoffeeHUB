import { useState } from 'react';
import { Eye, LogOut } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

export function ImpersonationBanner() {
  const { user, exitImpersonation } = useAuth();
  const [exiting, setExiting] = useState(false);

  if (!user?.impersonation?.active) {
    return null;
  }

  const handleExit = async () => {
    setExiting(true);
    try {
      await exitImpersonation();
      window.location.href = '/system/privacy';
    } finally {
      setExiting(false);
    }
  };

  return (
    <div
      role="status"
      aria-live="assertive"
      className="fixed inset-x-0 bottom-4 z-[60] mx-auto flex max-w-2xl flex-col gap-2 rounded-2xl border border-amber-400/60 bg-amber-500 px-4 py-3 text-brand-black shadow-2xl sm:flex-row sm:items-center sm:justify-between mx-3 sm:mx-auto"
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <Eye className="mt-0.5 size-5 shrink-0" aria-hidden />
        <div className="min-w-0 text-xs sm:text-sm">
          <p className="font-bold truncate">
            Viewing as {user.name} <span className="font-normal">({user.email})</span>
          </p>
          <p className="truncate text-[11px] font-medium text-brand-black/80">
            Audited session · Reason: {user.impersonation.reason || 'Support debug'}
          </p>
        </div>
      </div>

      <button
        type="button"
        disabled={exiting}
        onClick={() => void handleExit()}
        className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full bg-brand-black px-4 text-xs font-bold text-white transition-colors hover:bg-brand-black/85 disabled:opacity-60"
      >
        <LogOut className="size-3.5" aria-hidden />
        {exiting ? 'Exiting...' : 'Exit View As'}
      </button>
    </div>
  );
}
