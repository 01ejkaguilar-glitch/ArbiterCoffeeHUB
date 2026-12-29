import { useEffect, useMemo, useState } from 'react';
import { Lock, Plus, RotateCcw, Save, Shield, Users } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Input } from '@/components/ui/Field';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { useSystemControlMutations, useSystemRbac } from '@/lib/systemQueries';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';

export default function SystemRbacPage() {
  const { data, isLoading } = useSystemRbac();
  const { updateRolePermissions, createPermission } = useSystemControlMutations();

  const [drafts, setDrafts] = useState<Record<number, string[]>>({});
  const [newPermName, setNewPermName] = useState('');
  const [activeRoleId, setActiveRoleId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);

  const roles = data?.roles ?? [];
  const permissions = data?.permissions ?? [];

  useEffect(() => {
    if (!data) return;
    const next: Record<number, string[]> = {};
    for (const r of data.roles) {
      next[r.id] = [...r.permissions].sort();
    }
    setDrafts(next);
    if (activeRoleId === null && data.roles.length > 0) {
      const firstEditable = data.roles.find((r) => !r.locked) ?? data.roles[0];
      setActiveRoleId(firstEditable.id);
    }
  }, [data, activeRoleId]);

  const dirtyRoleIds = useMemo(() => {
    const dirty = new Set<number>();
    for (const role of roles) {
      if (role.locked) continue;
      const orig = [...role.permissions].sort().join('|');
      const curr = [...(drafts[role.id] ?? [])].sort().join('|');
      if (orig !== curr) dirty.add(role.id);
    }
    return dirty;
  }, [roles, drafts]);

  const togglePermission = (roleId: number, permName: string) => {
    setDrafts((prev) => {
      const current = prev[roleId] ?? [];
      const exists = current.includes(permName);
      const next = exists ? current.filter((p) => p !== permName) : [...current, permName];
      return { ...prev, [roleId]: next.sort() };
    });
  };

  const handleSaveRole = async (roleId: number, roleName: string) => {
    setFeedback(null);
    try {
      await updateRolePermissions.mutateAsync({
        roleId,
        permissions: drafts[roleId] ?? [],
      });
      setFeedback({ tone: 'green', text: `Saved permissions for "${roleName}".` });
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    }
  };

  const handleResetRole = (roleId: number, original: string[]) => {
    setDrafts((prev) => ({ ...prev, [roleId]: [...original].sort() }));
  };

  const handleCreatePermission = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newPermName.trim().toLowerCase();
    if (cleaned.length < 2) return;
    setFeedback(null);
    try {
      await createPermission.mutateAsync(cleaned);
      setNewPermName('');
      setFeedback({ tone: 'green', text: `Permission "${cleaned}" created and granted to super-admin.` });
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 rounded-3xl" />
        <Skeleton className="h-96 rounded-3xl" />
      </div>
    );
  }

  const activeMobileRole = roles.find((r) => r.id === activeRoleId) ?? roles[0];

  return (
    <div className="space-y-3 sm:space-y-5">
      {/* Add Permission Bar */}
      <section className="rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:rounded-3xl sm:p-5">
        <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between md:gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-brand-black sm:text-lg">
              <Shield className="size-4.5 text-brand-green-dark sm:size-5" aria-hidden />
              Spatie Role &amp; Permission Matrix
            </h2>
            <p className="text-[11px] text-ink-500 sm:text-xs">
              Toggle role permissions live. Every edit is audit-logged and flushes Spatie permission cache automatically.
            </p>
          </div>

          <form onSubmit={(e) => void handleCreatePermission(e)} className="flex items-center gap-2">
            <Input
              value={newPermName}
              onChange={(e) => setNewPermName(e.target.value)}
              placeholder="e.g. export audit logs"
              className="h-9 flex-1 text-xs sm:h-10 sm:w-56 sm:flex-initial sm:text-sm"
              aria-label="New permission name"
            />
            <Button type="submit" size="sm" className="h-9 shrink-0 sm:h-10" disabled={createPermission.isPending || newPermName.trim().length < 2}>
              <Plus className="size-4" aria-hidden />
              Add
            </Button>
          </form>
        </div>
      </section>

      {feedback && (
        <div
          className={cn(
            'rounded-2xl border px-4 py-3 text-sm font-medium',
            feedback.tone === 'green' ? 'border-brand-green/30 bg-leaf-50 text-brand-green-dark' : 'border-red-200 bg-red-50 text-red-700',
          )}
        >
          {feedback.text}
        </div>
      )}

      {/* Mobile: Role Switcher + Card */}
      <div className="space-y-2.5 lg:hidden">
        <ScrollStrip fadeFrom="ink-50" contentClassName="pb-1">
          {roles.map((role) => {
            const active = activeMobileRole?.id === role.id;
            const dirty = dirtyRoleIds.has(role.id);
            return (
              <button
                key={role.id}
                type="button"
                onClick={() => setActiveRoleId(role.id)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors',
                  active ? 'bg-brand-black text-white' : 'bg-white text-ink-700 ring-1 ring-ink-200',
                )}
              >
                {role.locked && <Lock className="size-3" aria-hidden />}
                <span>{role.name}</span>
                {dirty && <span className="size-2 rounded-full bg-amber-400" aria-label="Unsaved changes" />}
              </button>
            );
          })}
        </ScrollStrip>

        {activeMobileRole && (
          <article className="rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:rounded-3xl sm:p-4">
            <div className="flex items-center justify-between gap-2 border-b border-ink-100 pb-2.5">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-display text-base font-bold sm:text-lg">{activeMobileRole.name}</h3>
                  {activeMobileRole.locked && <Badge tone="dark"><Lock className="size-3" aria-hidden /> Locked</Badge>}
                </div>
                <p className="mt-0.5 flex items-center gap-1 text-[11px] text-ink-500 sm:text-xs">
                  <Users className="size-3" aria-hidden /> {activeMobileRole.users_count} user(s)
                </p>
              </div>

              {!activeMobileRole.locked && dirtyRoleIds.has(activeMobileRole.id) && (
                <div className="flex gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleResetRole(activeMobileRole.id, activeMobileRole.permissions)}
                  >
                    <RotateCcw className="size-3.5" aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={updateRolePermissions.isPending}
                    onClick={() => void handleSaveRole(activeMobileRole.id, activeMobileRole.name)}
                  >
                    <Save className="size-3.5" aria-hidden /> Save
                  </Button>
                </div>
              )}
            </div>

            <div className="mt-2 divide-y divide-ink-100">
              {permissions.map((perm) => {
                const checked = activeMobileRole.locked || (drafts[activeMobileRole.id] ?? []).includes(perm.name);
                return (
                  <label
                    key={perm.id}
                    className={cn(
                      'flex items-center justify-between py-2 text-xs sm:text-sm',
                      activeMobileRole.locked ? 'opacity-70' : 'cursor-pointer',
                    )}
                  >
                    <span className="font-medium text-ink-800">{perm.name}</span>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={activeMobileRole.locked}
                      onChange={() => togglePermission(activeMobileRole.id, perm.name)}
                      className="size-4 accent-brand-green-dark"
                    />
                  </label>
                );
              })}
            </div>
          </article>
        )}
      </div>

      {/* Desktop: Matrix Table */}
      <div className="hidden overflow-hidden rounded-3xl border border-ink-100 bg-white shadow-soft lg:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-ink-100 bg-ink-50">
                <th className="sticky left-0 z-10 min-w-52 bg-ink-50 px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-500">
                  Permission
                </th>
                {roles.map((role) => (
                  <th key={role.id} className="min-w-36 px-3 py-3 text-center align-top">
                    <div className="flex flex-col items-center gap-1">
                      <span className="inline-flex items-center gap-1 font-bold text-brand-black">
                        {role.locked && <Lock className="size-3.5 text-brand-green-dark" aria-hidden />}
                        {role.name}
                      </span>
                      <span className="text-[11px] font-medium text-ink-500 tabular-nums">
                        {role.users_count} user(s)
                      </span>
                      {role.locked ? (
                        <span className="mt-1 rounded-full bg-brand-black px-2 py-0.5 text-[10px] font-semibold text-white">
                          All enforced
                        </span>
                      ) : dirtyRoleIds.has(role.id) ? (
                        <div className="mt-1 flex gap-1">
                          <button
                            type="button"
                            onClick={() => void handleSaveRole(role.id, role.name)}
                            disabled={updateRolePermissions.isPending}
                            className="inline-flex items-center gap-1 rounded-full bg-brand-green-dark px-2.5 py-0.5 text-[10px] font-semibold text-white hover:bg-brand-green"
                          >
                            <Save className="size-3" aria-hidden /> Save
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResetRole(role.id, role.permissions)}
                            className="rounded-full bg-ink-200 px-2 py-0.5 text-[10px] font-semibold text-ink-700 hover:bg-ink-300"
                          >
                            Reset
                          </button>
                        </div>
                      ) : (
                        <span className="mt-1 text-[10px] text-ink-400">Synced</span>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {permissions.map((perm) => (
                <tr key={perm.id} className="hover:bg-ink-50/60">
                  <td className="sticky left-0 z-10 bg-white px-5 py-3 font-medium text-ink-800">
                    {perm.name}
                  </td>
                  {roles.map((role) => {
                    const checked = role.locked || (drafts[role.id] ?? []).includes(perm.name);
                    return (
                      <td key={role.id} className="px-3 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={role.locked}
                          aria-label={`${perm.name} for ${role.name}`}
                          onChange={() => togglePermission(role.id, perm.name)}
                          className="size-4 cursor-pointer accent-brand-green-dark disabled:cursor-not-allowed disabled:opacity-60"
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
