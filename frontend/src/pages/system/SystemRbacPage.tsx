import { Fragment, useEffect, useMemo, useState } from 'react';
import { Lock, Plus, RotateCcw, Save, Shield, Users } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Input } from '@/components/ui/Field';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { useSystemControlMutations, useSystemRbac } from '@/lib/systemQueries';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { SystemRbacPermission } from '@/types/api';

const ROLE_LABELS: Record<string, string> = {
  'super-admin': 'Super Admin',
  admin: 'Admin',
  'workforce-manager': 'Workforce Manager',
  barista: 'Barista',
  'kitchen-staff': 'Kitchen Staff',
  customer: 'Customer',
};

const GROUP_ORDER = [
  'Staff Operations',
  'Workforce Manager',
  'Admin Console',
  'Custom Permissions',
] as const;

const PERMISSION_FALLBACKS: Record<string, { label: string; group: string; description: string }> = {
  // Staff Operations
  'use pos': {
    group: 'Staff Operations',
    label: 'POS — Register & Loyalty Scanner',
    description: 'Take walk-in sales, hold/resume, void, view POS summary, and scan/claim Loyalty QR',
  },
  'use barista queue': {
    group: 'Staff Operations',
    label: 'Barista Queue',
    description: 'Prepare drinks, view barista dashboard, manage bean stock, and checklist',
  },
  'use kitchen kds': {
    group: 'Staff Operations',
    label: 'Kitchen KDS',
    description: 'Prepare food orders, view kitchen dashboard, and checklist',
  },

  // Workforce Manager
  'view employees': {
    group: 'Workforce Manager',
    label: 'Overview, Shifts & Team — View',
    description: 'View Overview, Team & Approvals, Attendance, Shift Scheduler, and Tasks',
  },
  'manage employees': {
    group: 'Workforce Manager',
    label: 'Overview, Shifts & Team — Manage',
    description: 'Schedule shifts, mark attendance, assign tasks, approve leaves, and submit reviews',
  },
  'manage inventory': {
    group: 'Workforce Manager',
    label: 'Inventory',
    description: 'View, add, edit, delete, and adjust stock items and view stock logs',
  },

  // Admin Console
  'view analytics': {
    group: 'Admin Console',
    label: 'Analytics & Reports (CSV)',
    description: 'View Analytics dashboard, KPIs, and export Operational Reports',
  },
  'view orders': {
    group: 'Admin Console',
    label: 'Orders (Admin) — View',
    description: 'View full order history and details in the Admin Console',
  },
  'manage orders': {
    group: 'Admin Console',
    label: 'Orders (Admin) — Update Status',
    description: 'Advance, complete, or cancel orders in the Admin Console',
  },
  'view customers': {
    group: 'Admin Console',
    label: 'Users — View',
    description: 'View Users & Roles directory and account statistics',
  },
  'manage customers': {
    group: 'Admin Console',
    label: 'Users — Manage Accounts & Roles',
    description: 'Create/edit accounts, assign roles, and deactivate/reactivate users',
  },
  'manage inbox': {
    group: 'Admin Console',
    label: 'Inbox (Contacts & Inquiries)',
    description: 'View, reply, update, and delete customer contact messages and inquiries',
  },
  'view products': {
    group: 'Admin Console',
    label: 'Catalog — View',
    description: 'View Menu items, categories, and coffee beans',
  },
  'manage products': {
    group: 'Admin Console',
    label: 'Catalog CRUD — Edit & Upload',
    description: "Add, edit, or delete products, categories, beans, and Today's Origin",
  },
  'manage announcements': {
    group: 'Admin Console',
    label: 'Announcements',
    description: 'Create, edit, publish, and delete news, promos, and event posts',
  },
  'manage settings': {
    group: 'Admin Console',
    label: 'System Settings',
    description: 'Edit business hours, site config, timeline, team members, and payment logs',
  },
};

function roleLabel(name: string): string {
  return ROLE_LABELS[name] ?? name.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function resolvePermissionMeta(perm: SystemRbacPermission) {
  const fb = PERMISSION_FALLBACKS[perm.name];
  return {
    id: perm.id,
    name: perm.name,
    label: perm.label ?? fb?.label ?? perm.name.replace(/[-_.]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    group: perm.group ?? fb?.group ?? 'Custom Permissions',
    description: perm.description ?? fb?.description ?? 'Custom permission',
  };
}

export default function SystemRbacPage() {
  const { data, isLoading } = useSystemRbac();
  const { updateRolePermissions, createPermission } = useSystemControlMutations();

  const [drafts, setDrafts] = useState<Record<number, string[]>>({});
  const [newPermName, setNewPermName] = useState('');
  const [activeRoleId, setActiveRoleId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);

  const roles = data?.roles ?? [];

  const groupedPermissions = useMemo(() => {
    const map = new Map<string, ReturnType<typeof resolvePermissionMeta>[]>();
    for (const raw of data?.permissions ?? []) {
      const meta = resolvePermissionMeta(raw);
      const list = map.get(meta.group) ?? [];
      list.push(meta);
      map.set(meta.group, list);
    }

    const orderedKeys = [
      ...GROUP_ORDER.filter((g) => map.has(g)),
      ...Array.from(map.keys()).filter((g) => !(GROUP_ORDER as readonly string[]).includes(g)),
    ];

    return orderedKeys.map((group) => ({
      group,
      items: map.get(group) ?? [],
    }));
  }, [data?.permissions]);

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
      setFeedback({ tone: 'green', text: `Saved permissions for "${roleLabel(roleName)}".` });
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
      setFeedback({ tone: 'green', text: `Permission "${cleaned}" created and granted to Super Admin.` });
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
              Role &amp; Permission Matrix
            </h2>
            <p className="text-[11px] text-ink-500 sm:text-xs">
              Grouped by sidebar tab. Toggle role access live — changes are audit-logged and flush permission caches immediately.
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

      {/* Mobile: Role Switcher + Grouped Card */}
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
                <span>{roleLabel(role.name)}</span>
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
                  <h3 className="font-display text-base font-bold sm:text-lg">{roleLabel(activeMobileRole.name)}</h3>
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

            <div className="mt-2.5 space-y-3">
              {groupedPermissions.map(({ group, items }) => (
                <div key={group} className="space-y-1">
                  <p className="rounded-lg bg-ink-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-brand-green-dark">
                    {group}
                  </p>
                  <div className="divide-y divide-ink-100">
                    {items.map((perm) => {
                      const checked = activeMobileRole.locked || (drafts[activeMobileRole.id] ?? []).includes(perm.name);
                      return (
                        <label
                          key={perm.id}
                          className={cn(
                            'flex items-start justify-between gap-3 px-1 py-2',
                            activeMobileRole.locked ? 'opacity-70' : 'cursor-pointer',
                          )}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold leading-snug text-brand-black sm:text-sm">{perm.label}</p>
                            <p className="mt-0.5 text-[11px] leading-snug text-ink-500">{perm.description}</p>
                            <code className="mt-0.5 inline-block font-mono text-[10px] text-ink-400">{perm.name}</code>
                          </div>
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={activeMobileRole.locked}
                            onChange={() => togglePermission(activeMobileRole.id, perm.name)}
                            className="mt-0.5 size-4 shrink-0 accent-brand-green-dark"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </article>
        )}
      </div>

      {/* Desktop: Grouped Matrix Table */}
      <div className="hidden overflow-hidden rounded-3xl border border-ink-100 bg-white shadow-soft lg:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-ink-100 bg-ink-50">
                <th className="sticky left-0 z-10 min-w-52 bg-ink-50 px-3.5 py-3 text-[11px] font-bold uppercase tracking-wider text-ink-500">
                  Sidebar Feature / Permission
                </th>
                {roles.map((role) => (
                  <th key={role.id} className="min-w-24 px-2 py-2.5 text-center align-top">
                    <div className="flex flex-col items-center gap-1">
                      <span className="inline-flex items-center gap-1 font-bold text-brand-black">
                        {role.locked && <Lock className="size-3.5 text-brand-green-dark" aria-hidden />}
                        {roleLabel(role.name)}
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
              {groupedPermissions.map(({ group, items }) => (
                <Fragment key={group}>
                  <tr className="bg-ink-50/80">
                    <td
                      colSpan={roles.length + 1}
                      className="sticky left-0 z-10 bg-ink-50/80 px-5 py-2 text-[11px] font-bold uppercase tracking-wider text-brand-green-dark"
                    >
                      {group}
                    </td>
                  </tr>
                  {items.map((perm) => (
                    <tr key={perm.id} className="hover:bg-ink-50/60">
                      <td className="sticky left-0 z-10 bg-white px-5 py-3">
                        <p className="font-semibold text-brand-black">{perm.label}</p>
                        <p className="mt-0.5 text-xs text-ink-500">{perm.description}</p>
                        <code className="mt-0.5 inline-block font-mono text-[10px] text-ink-400">{perm.name}</code>
                      </td>
                      {roles.map((role) => {
                        const checked = role.locked || (drafts[role.id] ?? []).includes(perm.name);
                        return (
                          <td key={role.id} className="px-3 py-3 text-center">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={role.locked}
                              aria-label={`${perm.label} for ${roleLabel(role.name)}`}
                              onChange={() => togglePermission(role.id, perm.name)}
                              className="size-4 cursor-pointer accent-brand-green-dark disabled:cursor-not-allowed disabled:opacity-60"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
