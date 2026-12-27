import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, RefreshCw, Share, WifiOff, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from '@/components/ui/Button';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const VISITS_KEY = 'arbiter.visits';
const DISMISS_KEY = 'arbiter.install-dismissed';

function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

/** Install prompt: shown from the 2nd visit on, unless dismissed in the last 14 days. */
function useInstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [show, setShow] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    if (isStandalone()) return;
    const visits = Number(localStorage.getItem(VISITS_KEY) ?? 0) + 1;
    localStorage.setItem(VISITS_KEY, String(visits));
    const dismissedAt = Number(localStorage.getItem(DISMISS_KEY) ?? 0);
    const eligible = visits >= 2 && Date.now() - dismissedAt > 14 * 864e5;
    if (!eligible) return;

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      setShow(true);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);

    let t: number | undefined;
    if (isIos()) {
      t = window.setTimeout(() => {
        setIos(true);
        setShow(true);
      }, 4000);
    }
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.clearTimeout(t);
    };
  }, []);

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setShow(false);
  };

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
    setShow(false);
  };

  return { show, ios, install, dismiss };
}

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

const toast = 'fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-md rounded-2xl p-4 shadow-lift lg:bottom-6 lg:left-auto lg:right-6 lg:mx-0';

export function PwaPrompts() {
  const online = useOnline();
  const { show, ios, install, dismiss } = useInstallPrompt();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Check for a new version every hour while the app is open
      if (registration) setInterval(() => registration.update(), 60 * 60 * 1000);
    },
  });

  return (
    <>
      <AnimatePresence>
        {!online && (
          <motion.div
            initial={{ y: -40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -40, opacity: 0 }}
            role="status"
            className="fixed inset-x-0 top-[calc(4rem+env(safe-area-inset-top))] z-50 flex items-center justify-center gap-2 bg-brand-black px-4 py-2 text-sm text-white lg:top-20"
          >
            <WifiOff className="size-4" aria-hidden /> You're offline — showing saved menu and info.
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {needRefresh ? (
          <motion.div key="update" initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 24, opacity: 0 }} role="alert" className={`${toast} bg-brand-black text-white`}>
            <div className="flex items-center gap-3">
              <RefreshCw className="size-5 shrink-0 text-brand-green" aria-hidden />
              <p className="flex-1 text-sm">A new version of Arbiter Coffee is available.</p>
              <Button size="sm" onClick={() => updateServiceWorker(true)}>Refresh</Button>
              <button type="button" onClick={() => setNeedRefresh(false)} aria-label="Dismiss" className="rounded-full p-1 text-white/60 hover:text-white">
                <X className="size-4" />
              </button>
            </div>
          </motion.div>
        ) : show ? (
          <motion.div key="install" initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 24, opacity: 0 }} role="dialog" aria-label="Install app" className={`${toast} border border-ink-100 bg-white`}>
            <div className="flex items-start gap-3">
              <img src="/icons/mark-color.png" alt="" className="size-12 rounded-xl bg-leaf-50 object-contain p-1.5" />
              <div className="flex-1">
                <p className="font-semibold">Get the Arbiter Coffee app</p>
                {ios ? (
                  <p className="mt-1 text-sm text-ink-500">
                    Tap <Share className="inline size-4 align-text-bottom" aria-label="Share" /> then <strong>Add to Home Screen</strong>.
                  </p>
                ) : (
                  <p className="mt-1 text-sm text-ink-500">Faster ordering, works offline, one tap from your home screen.</p>
                )}
                {!ios && (
                  <Button size="sm" className="mt-3" onClick={install}>
                    <Download className="size-4" aria-hidden /> Install
                  </Button>
                )}
              </div>
              <button type="button" onClick={dismiss} aria-label="Dismiss" className="rounded-full p-1 text-ink-500 hover:bg-ink-100">
                <X className="size-4" />
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
