import React from 'react';
import { FaCoffee, FaThermometerHalf, FaBalanceScale, FaStopwatch, FaCheckCircle } from 'react-icons/fa';
import PageShell from '../../components/layout/PageShell';
import { ResponsiveRow, ResponsiveCol, ResponsiveCard } from '../../components/responsive';

const BREW_STANDARDS = [
  {
    icon: FaBalanceScale,
    title: 'Espresso Dial-In',
    metric: '18g in → 36g out',
    detail: 'Target 26–30s extraction at 93°C (200°F). Check grind calibration every morning shift and after humidity changes.',
  },
  {
    icon: FaThermometerHalf,
    title: 'Milk Texturing',
    metric: '58°C – 63°C',
    detail: 'Stretch early while milk is cool, spin for silky microfoam, and purge/wipe the steam wand immediately after every pour.',
  },
  {
    icon: FaStopwatch,
    title: 'Pour-Over & Filter',
    metric: '1:15 – 1:16 Ratio',
    detail: 'Bloom 30–45s with 2× coffee weight in water, then pour steadily in concentric pulses finishing around 2:45–3:15.',
  },
  {
    icon: FaCoffee,
    title: 'Cold Brew & Signature',
    metric: '18h Steep / Fresh Ice',
    detail: 'Verify batch concentrate dilution ratio and FIFO date labels during pre-open station setup.',
  },
];

const SHIFT_CHECKLIST = [
  'Purge group heads and calibrate grinder dose on Today’s Featured Origin',
  'Verify milk chiller temperature and restock oat/soy/whole dairy backups',
  'Inspect pastry & syrup dating labels and sanitize portafilter baskets',
  'Review pending customer notes and allergen flags in Order Queue',
];

const TrainingInsights = () => {
  return (
    <PageShell
      title="Barista Standards & Training"
      subtitle="Core extraction benchmarks, milk calibration, and shift quality checklist"
    >
      <ResponsiveRow className="g-3 mb-4">
        {BREW_STANDARDS.map((item) => {
          const Icon = item.icon;
          return (
            <ResponsiveCol key={item.title} xs={12} md={6}>
              <ResponsiveCard className="h-100 shadow-sm">
                <ResponsiveCard.Body>
                  <div className="d-flex align-items-center gap-3 mb-2">
                    <div
                      className="d-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
                      style={{ width: 42, height: 42, background: 'var(--portal-tint)', color: 'var(--color-dark-green)' }}
                    >
                      <Icon size={18} />
                    </div>
                    <div>
                      <h5 className="mb-0 fw-bold" style={{ color: 'var(--color-primary-black)' }}>{item.title}</h5>
                      <span className="small fw-semibold" style={{ color: 'var(--color-medium-green)' }}>{item.metric}</span>
                    </div>
                  </div>
                  <p className="text-muted small mb-0">{item.detail}</p>
                </ResponsiveCard.Body>
              </ResponsiveCard>
            </ResponsiveCol>
          );
        })}
      </ResponsiveRow>

      <ResponsiveCard className="shadow-sm">
        <ResponsiveCard.Header>
          <h5 className="mb-0 fw-bold" style={{ color: 'var(--color-primary-black)' }}>
            Daily Quality Assurance Checklist
          </h5>
        </ResponsiveCard.Header>
        <ResponsiveCard.Body>
          <ul className="list-unstyled mb-0 d-flex flex-column gap-2">
            {SHIFT_CHECKLIST.map((line) => (
              <li key={line} className="d-flex align-items-start gap-2">
                <FaCheckCircle className="mt-1 flex-shrink-0" style={{ color: 'var(--color-dark-green)' }} />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </ResponsiveCard.Body>
      </ResponsiveCard>
    </PageShell>
  );
};

export default TrainingInsights;
