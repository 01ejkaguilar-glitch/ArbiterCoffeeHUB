import { Suspense, lazy } from 'react';
import { Skeleton } from '@/components/ui/primitives';
import type { AddressPinPickerProps } from './AddressPinPicker';

const LazyAddressPinPicker = lazy(() => import('./AddressPinPicker'));

export function AddressMapPickerField({
  required = true,
  ...props
}: AddressPinPickerProps & { required?: boolean }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-500">
          Delivery Pin Location{' '}
          {required ? (
            <span className="text-red-500">*</span>
          ) : (
            <span className="font-normal normal-case text-ink-400">(optional)</span>
          )}
        </p>
        <span className="text-[10px] font-medium text-ink-400">Drag pin to fine-tune</span>
      </div>
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-2xl" />}>
        <LazyAddressPinPicker {...props} />
      </Suspense>
    </div>
  );
}
