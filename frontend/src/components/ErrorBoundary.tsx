import { Component, type ErrorInfo, type ReactNode } from 'react';
import { isRouteErrorResponse, useRouteError } from 'react-router-dom';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { captureException } from '@/lib/monitoring';

interface FallbackProps {
  title?: string;
  message?: string;
  onReset?: () => void;
}

function RecoveryScreen({
  title = 'Something went wrong',
  message = 'An unexpected error occurred. Try reloading the page or returning home.',
  onReset,
}: FallbackProps) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-brand-black p-6 text-white">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-white/5 p-8 text-center shadow-2xl">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-brand-green-dark text-white">
          <AlertTriangle className="size-7" aria-hidden />
        </div>
        <h1 className="mt-5 font-display text-3xl font-bold">{title}</h1>
        <p className="mt-3 text-sm text-white/75">{message}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Button
            onClick={() => {
              onReset?.();
              window.location.reload();
            }}
          >
            <RefreshCw className="size-4" aria-hidden /> Reload App
          </Button>
          <ButtonLink to="/" variant="light" onClick={onReset}>
            <Home className="size-4" aria-hidden /> Return Home
          </ButtonLink>
        </div>
      </div>
    </main>
  );
}

interface BoundaryProps {
  children: ReactNode;
}

interface BoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { hasError: false };

  static getDerivedStateFromError(): BoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    captureException(error, { componentStack: info.componentStack });
  }

  render() {
    if (this.state.hasError) {
      return <RecoveryScreen onReset={() => this.setState({ hasError: false })} />;
    }
    return this.props.children;
  }
}

export function RouteErrorFallback() {
  const error = useRouteError();

  if (isRouteErrorResponse(error)) {
    return (
      <RecoveryScreen
        title={`${error.status} · ${error.statusText || 'Error'}`}
        message={typeof error.data === 'string' ? error.data : 'We had trouble loading this view.'}
      />
    );
  }

  captureException(error, { source: 'RouteErrorFallback' });
  return <RecoveryScreen />;
}
