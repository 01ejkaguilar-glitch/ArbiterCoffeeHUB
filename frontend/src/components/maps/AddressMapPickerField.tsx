import { Suspense, lazy } from 'react';
import { Skeleton } from '@/components/ui/primitives';
import type { AddressPinPickerProps } from './AddressPinPicker';

const LazyAddressPinPicker = lazy(() => import('./AddressPinPicker'));

export function AddressMapPickerField(props: AddressPinPickerProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-500">
          Delivery Pin Location <span className="text-red-500">*</span>
        </p>
        <span className="text-[10px] font-medium text-ink-400">Drag pin to fine-tune</span>
      </div>
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-2xl" />}>
        <LazyAddressPinPicker {...props} />
      </Suspense>
    </div>
  );
}
