import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpen, ExternalLink, X } from 'lucide-react';
import { CompanyGuideContent } from '@/components/staff/CompanyGuideContent';

export function CompanyGuideDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Quick Company Guide"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-brand-black/60 backdrop-blur-xs"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 36 }}
            className="relative z-10 flex h-dvh w-full max-w-lg flex-col border-l border-white/10 bg-brand-black text-white shadow-2xl"
          >
            <div className="pt-safe flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 py-3.5 sm:px-5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-green/20 text-brand-green">
                  <BookOpen className="size-4.5" aria-hidden />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate font-display text-base font-bold text-white">Company Guide</h2>
                  <p className="truncate text-[11px] text-white/55">Quick reference — stays on your current screen</p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <Link
                  to="/staff/guide"
                  onClick={onClose}
                  title="Open full page"
                  className="inline-flex h-8 items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 text-[11px] font-semibold text-white/85 hover:bg-white/10"
                >
                  <ExternalLink className="size-3.5" aria-hidden />
                  <span className="hidden sm:inline">Full Page</span>
                </Link>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close quick guide"
                  className="flex size-9 items-center justify-center rounded-full text-white/80 hover:bg-white/10 hover:text-white"
                >
                  <X className="size-5" aria-hidden />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
              <CompanyGuideContent variant="drawer" onNavigateAway={onClose} />
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
