import { useEffect, useId, type FormEvent, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  busy?: boolean;
  maxWidthClass?: string;
  zIndexClass?: string;
  closeOnEscape?: boolean;
  asForm?: boolean;
  onSubmit?: (e: FormEvent<HTMLFormElement>) => void;
  footer?: ReactNode;
  children: ReactNode;
  bodyClassName?: string;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  busy = false,
  maxWidthClass = 'sm:max-w-xl',
  zIndexClass = 'z-50',
  closeOnEscape = true,
  asForm = false,
  onSubmit,
  footer,
  children,
  bodyClassName,
}: ModalProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && closeOnEscape && !busy) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, busy, closeOnEscape, onClose]);

  const panelClass = cn(
    'relative z-10 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl',
    maxWidthClass,
  );

  const innerContent = (
    <>
      <div className="flex items-start justify-between gap-3 border-b border-ink-100 px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 id={titleId} className="truncate font-display text-base font-bold text-brand-black sm:text-lg">
            {title}
          </h2>
          {subtitle && <p className="mt-0.5 truncate text-xs text-ink-500">{subtitle}</p>}
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          aria-label="Close modal"
          className="flex size-8 shrink-0 items-center justify-center rounded-full text-ink-500 transition-colors hover:bg-ink-100 hover:text-brand-black disabled:opacity-50"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>

      <div className={cn('flex-1 space-y-3 overflow-y-auto px-4 py-3.5 sm:px-5 sm:py-4', bodyClassName)}>
        {children}
      </div>

      {footer && (
        <div className="flex items-center justify-end gap-2 border-t border-ink-100 bg-ink-50/60 px-4 py-3 pb-safe sm:px-5">
          {footer}
        </div>
      )}
    </>
  );

  return (
    <AnimatePresence>
      {open && (
        <div
          className={cn(
            'fixed inset-0 flex items-end justify-center sm:items-center sm:p-4',
            zIndexClass,
          )}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => {
              if (!busy) onClose();
            }}
            className="fixed inset-0 bg-brand-black/55 backdrop-blur-xs"
          />

          {asForm ? (
            <motion.form
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              onSubmit={onSubmit}
              className={panelClass}
            >
              {innerContent}
            </motion.form>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className={panelClass}
            >
              {innerContent}
            </motion.div>
          )}
        </div>
      )}
    </AnimatePresence>
  );
}
