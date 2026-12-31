/**
 * Build-time static HTML shell for the homepage (`/`), emitted into `dist/home.html`
 * and replaced seamlessly when React mounts onto `#root`.
 *
 * Classes mirror `PublicLayout`, `Header`, and `HomePage` (`Hero` + `ServiceModes`)
 * so FCP/LCP paint immediately on CSS arrival with zero layout shift and strict CSP compliance
 * (no inline scripts or event handlers).
 */
export function renderHomeStaticHtml(): string {
  const navLinks: Array<{ href: string; label: string; active?: boolean }> = [
    { href: '/', label: 'Home', active: true },
    { href: '/menu', label: 'Menu' },
    { href: '/beans', label: 'Our Beans' },
    { href: '/about', label: 'About' },
    { href: '/news', label: 'News' },
    { href: '/visit', label: 'Visit Us' },
    { href: '/contact', label: 'Contact' },
  ];

  const navItemsHtml = navLinks
    .map((l) => {
      const cls = l.active
        ? 'relative inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-2 text-sm font-medium transition-colors xl:px-3.5 text-white'
        : 'relative inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-2 text-sm font-medium transition-colors xl:px-3.5 text-white/85 hover:text-white';
      const underline = l.active
        ? '<span class="absolute inset-x-2.5 -bottom-0.5 h-0.5 rounded-full transition-colors xl:inset-x-3 bg-white"></span>'
        : '';
      return `<li><a href="${l.href}" class="${cls}">${l.label}${underline}</a></li>`;
    })
    .join('');

  return [
    '<div class="flex min-h-dvh flex-col">',
    '<a href="#main" class="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-brand-green-dark focus:px-4 focus:py-2 focus:text-white">Skip to content</a>',
    '<header class="pt-safe fixed inset-x-0 top-0 z-40 bg-transparent transition-all duration-300">',
    '<div class="container-page flex h-14 items-center justify-between gap-2 lg:h-20 lg:gap-3 xl:gap-4">',
    '<div class="shrink-0">',
    '<a href="/" class="group inline-flex items-center gap-2.5" aria-label="Arbiter Coffee Shop — home">',
    '<img src="/icons/mark-white.png" alt="" width="28" height="36" class="h-9 w-auto shrink-0 object-contain" />',
    '<span class="flex flex-col leading-none">',
    '<span class="whitespace-nowrap font-display text-lg font-bold text-white">Arbiter Coffee</span>',
    '<span class="text-[10px] font-semibold uppercase tracking-[0.28em] text-white/70">SHOP</span>',
    '</span>',
    '</a>',
    '</div>',
    `<nav aria-label="Primary" class="hidden lg:block"><ul class="flex items-center gap-0.5 xl:gap-1">${navItemsHtml}</ul></nav>`,
    '<div class="flex shrink-0 items-center gap-1.5 xl:gap-2">',
    '<a href="/?auth=login" class="hidden whitespace-nowrap md:inline-flex items-center justify-center h-9 px-4 text-sm rounded-full font-semibold bg-white text-brand-green-dark">Sign In</a>',
    '</div>',
    '</div>',
    '</header>',
    '<main id="main" class="flex-1">',
    '<section class="relative isolate overflow-hidden bg-brand-black text-white">',
    '<div aria-hidden="true" class="absolute inset-0 -z-10">',
    '<div class="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(0,146,69,0.5),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(0,104,55,0.58),transparent_60%)]"></div>',
    '<svg class="absolute inset-0 h-full w-full opacity-[0.05]"><defs><pattern id="hero-grid" width="44" height="44" patternUnits="userSpaceOnUse"><path d="M44 0H0v44" fill="none" stroke="white" stroke-width="1" /></pattern></defs><rect width="100%" height="100%" fill="url(#hero-grid)" /></svg>',
    '</div>',
    '<div class="container-page grid items-center gap-6 pt-20 pb-16 sm:min-h-svh sm:gap-12 sm:pt-28 sm:pb-24 lg:grid-cols-12 lg:pt-32">',
    '<div class="lg:col-span-7">',
    '<div class="flex flex-wrap items-center gap-2.5">',
    '<span class="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset bg-white/10 text-white ring-white/20 backdrop-blur-md">',
    '<span class="relative flex size-2"><span class="relative inline-flex size-2 rounded-full bg-brand-green"></span></span>',
    '<span class="font-semibold">Tue–Sun</span>',
    '<span class="opacity-70">· 9AM–9PM</span>',
    '</span>',
    '<span class="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/8 px-3 py-1 text-xs font-semibold text-white/85 backdrop-blur-xs">Bongabong, Oriental Mindoro</span>',
    '</div>',
    '<h1 class="mt-3.5 text-3xl leading-[1.08] font-bold sm:mt-6 sm:text-6xl lg:text-7xl">Be an <span class="italic text-emerald-400">Arbiter</span> of Coffee.</h1>',
    '<p class="mt-3 max-w-xl text-sm text-white/85 sm:mt-6 sm:text-xl">Third-wave single-origin specialty coffee with no artificial syrups, paired with homemade pastries and Japanese-inspired fare in Bongabong. Dine in, take out, or get it delivered.</p>',
    '<div class="mt-5 grid grid-cols-2 gap-2.5 sm:mt-9 sm:flex sm:gap-3">',
    '<a href="/menu" class="inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-all duration-200 select-none whitespace-nowrap bg-brand-green-dark text-white shadow-soft hover:bg-brand-green h-11 px-4 text-sm sm:h-13 sm:px-8 sm:text-base">Explore the Menu</a>',
    '<a href="/visit" class="inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-all duration-200 select-none whitespace-nowrap border border-white/30 text-white hover:border-white hover:bg-white hover:text-brand-black h-11 px-4 text-sm sm:h-13 sm:px-8 sm:text-base">Visit Us</a>',
    '</div>',
    '<dl class="mt-6 grid max-w-lg grid-cols-3 gap-3 border-t border-white/10 pt-4 sm:mt-12 sm:gap-6 sm:pt-8">',
    '<div><dt class="sr-only">Days a week</dt><dd class="font-display text-xl font-bold text-white tabular-nums sm:text-3xl">6</dd><dd class="mt-0.5 text-[11px] text-white/80 sm:mt-1 sm:text-sm">Days a week</dd></div>',
    '<div><dt class="sr-only">Daily service</dt><dd class="font-display text-xl font-bold text-white tabular-nums sm:text-3xl">12h</dd><dd class="mt-0.5 text-[11px] text-white/80 sm:mt-1 sm:text-sm">Daily service</dd></div>',
    '<div><dt class="sr-only">Stamp rewards</dt><dd class="font-display text-xl font-bold text-white tabular-nums sm:text-3xl">10</dd><dd class="mt-0.5 text-[11px] text-white/80 sm:mt-1 sm:text-sm">Stamp rewards</dd></div>',
    '</dl>',
    '</div>',
    '<div class="relative hidden lg:col-span-5 lg:block">',
    '<div class="relative mx-auto aspect-4/5 max-w-md">',
    '<div class="absolute inset-0 rotate-3 rounded-[2.5rem] bg-brand-green/30"></div>',
    '<img src="/images/signature-latte.jpg" alt="Arbiter Coffee Cold Drip signature coffee" width="1092" height="1365" fetchpriority="high" class="absolute inset-0 h-full w-full rounded-[2.5rem] object-cover shadow-2xl" />',
    '<div class="absolute -bottom-6 -left-8 flex items-center gap-3 rounded-2xl bg-white p-4 text-brand-black shadow-lift">',
    '<span class="flex size-11 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark" aria-hidden="true"></span>',
    '<div><p class="text-sm font-bold">Delivery available</p><p class="text-xs text-ink-500">Around Bongabong</p></div>',
    '</div>',
    '<div class="absolute -top-5 -right-5 flex items-center gap-2 rounded-2xl bg-brand-green-dark px-4 py-3 shadow-lift ring-1 ring-white/15">',
    '<span class="text-sm font-semibold">Freshly brewed</span>',
    '</div>',
    '</div>',
    '</div>',
    '</div>',
    '</section>',
    '<section class="relative z-10 -mt-8 sm:-mt-12">',
    '<div class="container-page">',
    '<h2 class="sr-only">How to order</h2>',
    '<div class="grid gap-1.5 rounded-2xl bg-white p-2.5 shadow-lift ring-1 ring-ink-100 sm:gap-4 sm:rounded-3xl sm:p-6 md:grid-cols-3">',
    '<a href="/visit" class="group flex gap-2.5 rounded-xl p-2.5 transition-colors hover:bg-leaf-50 sm:gap-4 sm:rounded-2xl sm:p-4"><span class="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-green-dark text-white sm:size-12 sm:rounded-2xl" aria-hidden="true"></span><div><h3 class="flex items-center gap-1.5 font-sans text-sm font-bold text-brand-black group-hover:text-brand-green-dark sm:text-base">Dine in</h3><p class="mt-0.5 text-xs leading-snug text-ink-500 sm:mt-1 sm:text-sm sm:leading-relaxed">Settle into a cozy corner with great conversation and a dialed-in shot.</p></div></a>',
    '<a href="/menu" class="group flex gap-2.5 rounded-xl p-2.5 transition-colors hover:bg-leaf-50 sm:gap-4 sm:rounded-2xl sm:p-4"><span class="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-green-dark text-white sm:size-12 sm:rounded-2xl" aria-hidden="true"></span><div><h3 class="flex items-center gap-1.5 font-sans text-sm font-bold text-brand-black group-hover:text-brand-green-dark sm:text-base">Take out</h3><p class="mt-0.5 text-xs leading-snug text-ink-500 sm:mt-1 sm:text-sm sm:leading-relaxed">Order ahead and skip the line — ready when you arrive.</p></div></a>',
    '<a href="/menu" class="group flex gap-2.5 rounded-xl p-2.5 transition-colors hover:bg-leaf-50 sm:gap-4 sm:rounded-2xl sm:p-4"><span class="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-green-dark text-white sm:size-12 sm:rounded-2xl" aria-hidden="true"></span><div><h3 class="flex items-center gap-1.5 font-sans text-sm font-bold text-brand-black group-hover:text-brand-green-dark sm:text-base">Delivery</h3><p class="mt-0.5 text-xs leading-snug text-ink-500 sm:mt-1 sm:text-sm sm:leading-relaxed">Craving coffee at home? Delivered around Bongabong, hot or iced.</p></div></a>',
    '</div>',
    '</div>',
    '</section>',
    '</main>',
    '</div>',
  ].join('');
}
