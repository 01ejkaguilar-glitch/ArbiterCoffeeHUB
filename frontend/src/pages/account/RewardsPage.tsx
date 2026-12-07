import { useState } from 'react';
import { Award, CheckCircle2, Gift } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Badge, EmptyState, Skeleton } from '@/components/ui/primitives';
import { useRedeemReward, useRewards } from '@/lib/customerQueries';
import { errorMessage } from '@/lib/api';

export default function RewardsPage() {
  const { data, isLoading } = useRewards();
  const redeem = useRedeemReward();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRedeem = async (id: number, name: string) => {
    setError(null);
    setMessage(null);
    try {
      const res = await redeem.mutateAsync(id);
      setMessage(`Redeemed "${name}"! Remaining points: ${res.data.remaining_points}.`);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-44 rounded-3xl" />
        <Skeleton className="h-56 rounded-3xl" />
      </div>
    );
  }

  const points = data?.points ?? 0;
  const pct = Math.min(100, Math.max(0, data?.progress_percentage ?? 0));
  const rewards = data?.available_rewards ?? [];

  return (
    <div className="space-y-6">
      <Seo title="Rewards" path="/account/rewards" />

      <div className="rounded-3xl bg-brand-black p-6 text-white shadow-soft sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Badge tone="light">{data?.current_tier ?? 'Bronze'} Tier</Badge>
            <p className="mt-4 font-display text-5xl font-bold">{points.toLocaleString()} <span className="text-xl font-normal text-white/70">pts</span></p>
            <p className="mt-1.5 text-sm text-white/70">{data?.tier_benefits}</p>
          </div>
          <Award className="size-16 text-brand-green opacity-85" aria-hidden />
        </div>

        <div className="mt-6">
          <div className="mb-2 flex justify-between text-xs text-white/75">
            <span>Progress to next tier</span>
            <span>{data?.pointsToNextTier ? `${data.pointsToNextTier} pts to go` : 'Top tier reached!'}</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/15">
            <div className="h-full rounded-full bg-brand-green transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      {message && (
        <div role="status" className="flex items-center gap-2.5 rounded-2xl border border-brand-green/30 bg-leaf-50 px-4 py-3 text-sm font-medium text-brand-green-dark">
          <CheckCircle2 className="size-5 shrink-0" /> {message}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
        <h2 className="font-display text-2xl font-bold">Available Rewards</h2>
        <p className="mt-1 text-sm text-ink-500">Rewards unlocked with your current points balance.</p>

        {rewards.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              icon={<Gift className="size-6" />}
              title="Keep earning points"
              description="Rewards start unlocking at 100 points. Place paid orders to build your balance!"
            />
          </div>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {rewards.map((r) => (
              <div key={r.id} className="flex flex-col justify-between rounded-2xl border border-ink-100 bg-ink-50 p-5">
                <div>
                  <Badge tone="green">{r.points} pts</Badge>
                  <h3 className="mt-3 font-display text-xl font-bold">{r.name}</h3>
                  <p className="mt-1 text-sm text-ink-500">{r.description}</p>
                </div>
                <Button
                  size="sm"
                  className="mt-4 self-start"
                  loading={redeem.isPending}
                  onClick={() => void handleRedeem(r.id, r.name)}
                >
                  Redeem Reward
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
