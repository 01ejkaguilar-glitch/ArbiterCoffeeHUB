import { ArrowLeft, Coffee } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { ButtonLink } from '@/components/ui/Button';

export default function NotFoundPage() {
  return (
    <section className="flex min-h-[80dvh] items-center justify-center pt-24 pb-16">
      <Seo title="Page Not Found" path="/404" />
      <div className="container-page max-w-lg text-center">
        <div className="mx-auto flex size-20 items-center justify-center rounded-3xl bg-leaf-50 text-brand-green-dark shadow-soft">
          <Coffee className="size-10" aria-hidden />
        </div>
        <p className="eyebrow mt-6">404 · Page Not Found</p>
        <h1 className="mt-2 font-display text-4xl font-bold text-brand-black sm:text-5xl">
          Looks like this cup is empty.
        </h1>
        <p className="mt-4 text-ink-500">
          The page you're looking for may have moved or doesn't exist. Let's get you back to fresh coffee.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <ButtonLink to="/" size="lg">
            <ArrowLeft className="size-4" aria-hidden /> Back Home
          </ButtonLink>
          <ButtonLink to="/menu" variant="outline" size="lg">
            Browse Menu
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}
