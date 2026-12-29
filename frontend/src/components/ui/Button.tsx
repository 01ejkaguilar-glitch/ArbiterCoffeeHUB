import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'light';
type Size = 'sm' | 'md' | 'lg';

const base =
  'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-all duration-200 ' +
  'disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] select-none whitespace-nowrap';

const variants: Record<Variant, string> = {
  primary: 'bg-brand-green-dark text-white shadow-soft hover:bg-brand-green hover:shadow-lift',
  secondary: 'bg-brand-black text-white hover:bg-ink-700',
  outline: 'border border-brand-green-dark text-brand-green-dark hover:bg-brand-green-dark hover:text-white',
  ghost: 'text-brand-black hover:bg-ink-100',
  light: 'bg-white text-brand-green-dark hover:bg-leaf-50',
};

const sizes: Record<Size, string> = {
  sm: 'h-8 px-3 text-xs sm:h-9 sm:px-4 sm:text-sm',
  md: 'h-10 px-4 text-sm sm:h-11 sm:px-6',
  lg: 'h-11 px-5 text-sm sm:h-13 sm:px-8 sm:text-base',
};

export function buttonClasses(variant: Variant = 'primary', size: Size = 'md', className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant, size, loading, className, children, disabled, ...props },
  ref,
) {
  return (
    <button ref={ref} className={buttonClasses(variant, size, className)} disabled={disabled || loading} {...props}>
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
});

interface ButtonLinkProps extends LinkProps {
  variant?: Variant;
  size?: Size;
  children: ReactNode;
}

export function ButtonLink({ variant, size, className, ...props }: ButtonLinkProps) {
  return <Link className={buttonClasses(variant, size, className as string)} {...props} />;
}
