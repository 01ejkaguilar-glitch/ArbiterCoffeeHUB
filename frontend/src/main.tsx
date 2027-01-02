import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { CartProvider } from '@/context/CartContext';
import { RealtimeProvider } from '@/context/RealtimeContext';
import { ImpersonationBanner } from '@/components/system/ImpersonationBanner';
import { PwaPrompts } from '@/components/pwa/PwaPrompts';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { initGlobalErrorHandlers } from '@/lib/monitoring';
import { initNativeShell } from '@/lib/nativeApp';
import { registerAppNavigator } from '@/lib/navigation';
import { initPwaInstallCapture } from '@/lib/pwaInstall';
import { initAudioUnlock } from '@/lib/utils';
import { router } from '@/app/router';
import '@/styles/index.css';

initGlobalErrorHandlers();
initNativeShell();
initPwaInstallCapture();
initAudioUnlock();
registerAppNavigator((path) => router.navigate(path));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      networkMode: 'offlineFirst',
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <RealtimeProvider>
            <CartProvider>
              <RouterProvider router={router} />
              <ImpersonationBanner />
              <PwaPrompts />
            </CartProvider>
          </RealtimeProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>,
);
