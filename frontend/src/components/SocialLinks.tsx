import { Facebook, Instagram } from 'lucide-react';
import { ensureUrl, type ContactInfo } from '@/config/brand';
import { cn } from '@/lib/utils';

function TikTokIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48Z" />
    </svg>
  );
}

export function SocialLinks({ social, variant = 'dark', className }: { social: ContactInfo['social_media']; variant?: 'dark' | 'light'; className?: string }) {
  const items = [
    { href: ensureUrl(social.facebook), label: 'Facebook', Icon: Facebook },
    { href: ensureUrl(social.instagram), label: 'Instagram', Icon: Instagram },
    { href: ensureUrl(social.tiktok), label: 'TikTok', Icon: TikTokIcon },
  ].filter((i) => i.href);

  return (
    <ul className={cn('flex items-center gap-2', className)}>
      {items.map(({ href, label, Icon }) => (
        <li key={label}>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Arbiter Coffee on ${label}`}
            className={cn(
              'flex size-10 items-center justify-center rounded-full transition-colors',
              variant === 'dark'
                ? 'bg-white/10 text-white hover:bg-brand-green'
                : 'bg-leaf-50 text-brand-green-dark hover:bg-brand-green-dark hover:text-white',
            )}
          >
            <Icon className="size-[18px]" />
          </a>
        </li>
      ))}
    </ul>
  );
}
