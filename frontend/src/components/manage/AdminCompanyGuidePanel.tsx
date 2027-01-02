import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Field, Input, Textarea } from '@/components/ui/Field';
import { DEFAULT_COMPANY_GUIDE } from '@/lib/companyGuide';
import { useCompanyGuide, useUpdateCompanyGuide } from '@/lib/staffQueries';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { CompanyGuideData } from '@/types/api';

type EditorTab = 'reminders' | 'sops' | 'role';

function cloneGuide(source: CompanyGuideData): CompanyGuideData {
  return {
    quick_reminders: source.quick_reminders.map((r) => ({ ...r })),
    sop_rules: source.sop_rules.map((rule, idx) => ({
      num: idx + 1,
      title: rule.title,
      points: [...rule.points],
    })),
    role_handbook: {
      title: source.role_handbook.title,
      location: source.role_handbook.location,
      summary: source.role_handbook.summary,
      responsibilities: [...source.role_handbook.responsibilities],
      requirements: [...source.role_handbook.requirements],
    },
    updated_at: source.updated_at ?? null,
  };
}

function linesToList(raw: string): string[] {
  return raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

export function AdminCompanyGuidePanel() {
  const { data: liveGuide = DEFAULT_COMPANY_GUIDE, isFetched } = useCompanyGuide();
  const updateGuide = useUpdateCompanyGuide();

  const [draft, setDraft] = useState<CompanyGuideData>(() => cloneGuide(liveGuide));
  const [respText, setRespText] = useState(() => liveGuide.role_handbook.responsibilities.join('\n'));
  const [reqText, setReqText] = useState(() => liveGuide.role_handbook.requirements.join('\n'));
  const [editorTab, setEditorTab] = useState<EditorTab>('sops');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isFetched) return;
    setDraft(cloneGuide(liveGuide));
    setRespText(liveGuide.role_handbook.responsibilities.join('\n'));
    setReqText(liveGuide.role_handbook.requirements.join('\n'));
  }, [isFetched, liveGuide]);

  const moveReminder = (idx: number, dir: -1 | 1) => {
    setDraft((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.quick_reminders.length) return prev;
      const next = [...prev.quick_reminders];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, quick_reminders: next };
    });
  };

  const moveRule = (idx: number, dir: -1 | 1) => {
    setDraft((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.sop_rules.length) return prev;
      const next = [...prev.sop_rules];
      [next[idx], next[target]] = [next[target], next[idx]];
      return {
        ...prev,
        sop_rules: next.map((r, i) => ({ ...r, num: i + 1 })),
      };
    });
  };

  const handleLoadDefaults = () => {
    const def = cloneGuide(DEFAULT_COMPANY_GUIDE);
    setDraft(def);
    setRespText(def.role_handbook.responsibilities.join('\n'));
    setReqText(def.role_handbook.requirements.join('\n'));
    setSavedMsg('Official defaults loaded into editor. Click "Save Company Guide" to publish.');
    setErrMsg(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    setErrMsg(null);

    const payload: CompanyGuideData = {
      quick_reminders: draft.quick_reminders
        .map((r) => ({ label: r.label.trim(), text: r.text.trim() }))
        .filter((r) => r.label && r.text),
      sop_rules: draft.sop_rules
        .map((rule, i) => ({
          num: i + 1,
          title: rule.title.trim(),
          points: rule.points.map((pt) => pt.trim()).filter(Boolean),
        }))
        .filter((rule) => rule.title && rule.points.length > 0),
      role_handbook: {
        title: draft.role_handbook.title.trim() || DEFAULT_COMPANY_GUIDE.role_handbook.title,
        location: draft.role_handbook.location.trim(),
        summary: draft.role_handbook.summary.trim() || DEFAULT_COMPANY_GUIDE.role_handbook.summary,
        responsibilities: linesToList(respText),
        requirements: linesToList(reqText),
      },
    };

    if (payload.sop_rules.length === 0) {
      setErrMsg('Add at least one SOP rule with a title and at least one bullet point.');
      return;
    }

    try {
      await updateGuide.mutateAsync(payload);
      setSavedMsg('Company Guide published! All staff consoles and the Quick Guide drawer now show your updates.');
    } catch (err) {
      setErrMsg(errorMessage(err, 'Failed to save Company Guide.'));
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSave(e)}
      className="space-y-4 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-leaf-50 text-brand-green-dark">
            <BookOpen className="size-5" aria-hidden />
          </span>
          <div>
            <h2 className="font-display text-lg font-bold text-brand-black sm:text-2xl">
              Company Guide &amp; Bar SOP Editor
            </h2>
            <p className="text-xs text-ink-500">
              Updates sync instantly to <strong>/staff/guide</strong> and the <strong>Quick Guide drawer</strong> inside POS, Barista Queue, Kitchen KDS, and Management.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleLoadDefaults}>
            <RotateCcw className="size-3.5" aria-hidden /> Load Defaults
          </Button>
          <Link
            to="/staff/guide"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink-200 bg-white px-3.5 text-xs font-semibold text-ink-700 hover:bg-ink-50"
          >
            <ExternalLink className="size-3.5" aria-hidden /> Preview Guide
          </Link>
        </div>
      </div>

      {savedMsg && (
        <p role="status" className="flex items-center gap-2 rounded-2xl border border-brand-green/30 bg-leaf-50 px-3.5 py-2.5 text-xs font-medium text-brand-green-dark sm:text-sm">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden /> {savedMsg}
        </p>
      )}
      {errMsg && (
        <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 sm:text-sm">
          {errMsg}
        </p>
      )}

      {/* Editor Sub-Tabs */}
      <div className="inline-flex flex-wrap gap-1 rounded-2xl border border-ink-200 bg-ink-50 p-1">
        {(
          [
            { id: 'sops', label: `Bar SOP Rules (${draft.sop_rules.length})` },
            { id: 'reminders', label: `Quick Reminders (${draft.quick_reminders.length})` },
            { id: 'role', label: 'Role Handbook' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setEditorTab(t.id)}
            className={cn(
              'rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors sm:text-sm',
              editorTab === t.id
                ? 'bg-brand-green-dark text-white shadow-xs'
                : 'text-ink-600 hover:text-brand-black',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Quick Reminders Editor */}
      {editorTab === 'reminders' && (
        <div className="space-y-3">
          {draft.quick_reminders.map((rem, idx) => (
            <div
              key={idx}
              className="space-y-2.5 rounded-2xl border border-ink-200 bg-ink-50/60 p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-ink-500">
                  Reminder #{idx + 1}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveReminder(idx, -1)}
                    aria-label="Move reminder up"
                    className="rounded-lg p-1.5 text-ink-500 hover:bg-white hover:text-brand-black disabled:opacity-30"
                  >
                    <ArrowUp className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === draft.quick_reminders.length - 1}
                    onClick={() => moveReminder(idx, 1)}
                    aria-label="Move reminder down"
                    className="rounded-lg p-1.5 text-ink-500 hover:bg-white hover:text-brand-black disabled:opacity-30"
                  >
                    <ArrowDown className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        quick_reminders: prev.quick_reminders.filter((_, i) => i !== idx),
                      }))
                    }
                    aria-label="Remove reminder"
                    className="rounded-lg p-1.5 text-ink-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-3">
                <Field label="Label">
                  {(p) => (
                    <Input
                      {...p}
                      value={rem.label}
                      maxLength={80}
                      placeholder="e.g., Water Refill"
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          quick_reminders: prev.quick_reminders.map((r, i) =>
                            i === idx ? { ...r, label: e.target.value } : r,
                          ),
                        }))
                      }
                    />
                  )}
                </Field>
                <div className="sm:col-span-2">
                  <Field label="Reminder Text">
                    {(p) => (
                      <Input
                        {...p}
                        value={rem.text}
                        maxLength={400}
                        placeholder="Short action staff should remember every shift..."
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            quick_reminders: prev.quick_reminders.map((r, i) =>
                              i === idx ? { ...r, text: e.target.value } : r,
                            ),
                          }))
                        }
                      />
                    )}
                  </Field>
                </div>
              </div>
            </div>
          ))}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setDraft((prev) => ({
                ...prev,
                quick_reminders: [...prev.quick_reminders, { label: '', text: '' }],
              }))
            }
          >
            <Plus className="size-4" aria-hidden /> Add Quick Reminder
          </Button>
        </div>
      )}

      {/* SOP Rules Editor */}
      {editorTab === 'sops' && (
        <div className="space-y-3">
          {draft.sop_rules.map((rule, idx) => (
            <div
              key={idx}
              className="space-y-2.5 rounded-2xl border border-ink-200 bg-ink-50/60 p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-full bg-brand-green-dark text-xs font-bold text-white tabular-nums">
                    {idx + 1}
                  </span>
                  <span className="text-xs font-bold text-ink-600">SOP Rule</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveRule(idx, -1)}
                    aria-label="Move rule up"
                    className="rounded-lg p-1.5 text-ink-500 hover:bg-white hover:text-brand-black disabled:opacity-30"
                  >
                    <ArrowUp className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === draft.sop_rules.length - 1}
                    onClick={() => moveRule(idx, 1)}
                    aria-label="Move rule down"
                    className="rounded-lg p-1.5 text-ink-500 hover:bg-white hover:text-brand-black disabled:opacity-30"
                  >
                    <ArrowDown className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={draft.sop_rules.length <= 1}
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        sop_rules: prev.sop_rules
                          .filter((_, i) => i !== idx)
                          .map((r, i) => ({ ...r, num: i + 1 })),
                      }))
                    }
                    aria-label="Remove rule"
                    className="rounded-lg p-1.5 text-ink-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>

              <Field label="Rule Title">
                {(p) => (
                  <Input
                    {...p}
                    value={rule.title}
                    maxLength={140}
                    placeholder="e.g., Hygiene & Sanitation"
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        sop_rules: prev.sop_rules.map((r, i) =>
                          i === idx ? { ...r, title: e.target.value } : r,
                        ),
                      }))
                    }
                  />
                )}
              </Field>

              <Field label="Bullet Points (one per line)" hint={`${rule.points.filter((pt) => pt.trim()).length} item(s)`}>
                {(p) => (
                  <Textarea
                    {...p}
                    rows={Math.max(2, Math.min(8, rule.points.length + 1))}
                    value={rule.points.join('\n')}
                    placeholder="Enter each guideline on its own line..."
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        sop_rules: prev.sop_rules.map((r, i) =>
                          i === idx ? { ...r, points: e.target.value.split('\n') } : r,
                        ),
                      }))
                    }
                  />
                )}
              </Field>
            </div>
          ))}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setDraft((prev) => ({
                ...prev,
                sop_rules: [
                  ...prev.sop_rules,
                  { num: prev.sop_rules.length + 1, title: '', points: [''] },
                ],
              }))
            }
          >
            <Plus className="size-4" aria-hidden /> Add SOP Rule
          </Button>
        </div>
      )}

      {/* Role Handbook Editor */}
      {editorTab === 'role' && (
        <div className="space-y-3 rounded-2xl border border-ink-200 bg-ink-50/60 p-3.5 sm:p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Role Title">
              {(p) => (
                <Input
                  {...p}
                  value={draft.role_handbook.title}
                  maxLength={140}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      role_handbook: { ...prev.role_handbook, title: e.target.value },
                    }))
                  }
                />
              )}
            </Field>
            <Field label="Location">
              {(p) => (
                <Input
                  {...p}
                  value={draft.role_handbook.location}
                  maxLength={180}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      role_handbook: { ...prev.role_handbook, location: e.target.value },
                    }))
                  }
                />
              )}
            </Field>
          </div>

          <Field label="Summary">
            {(p) => (
              <Textarea
                {...p}
                rows={3}
                value={draft.role_handbook.summary}
                maxLength={1200}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    role_handbook: { ...prev.role_handbook, summary: e.target.value },
                  }))
                }
              />
            )}
          </Field>

          <div className="grid gap-3 lg:grid-cols-2">
            <Field label="Responsibilities (one per line)" hint={`${linesToList(respText).length} item(s)`}>
              {(p) => (
                <Textarea
                  {...p}
                  rows={8}
                  value={respText}
                  onChange={(e) => setRespText(e.target.value)}
                />
              )}
            </Field>
            <Field label="Requirements (one per line)" hint={`${linesToList(reqText).length} item(s)`}>
              {(p) => (
                <Textarea
                  {...p}
                  rows={8}
                  value={reqText}
                  onChange={(e) => setReqText(e.target.value)}
                />
              )}
            </Field>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-3">
        <span className="text-[11px] text-ink-500">
          {draft.quick_reminders.length} reminders · {draft.sop_rules.length} SOP rules
        </span>
        <Button type="submit" loading={updateGuide.isPending}>
          <Save className="size-4" aria-hidden /> Save Company Guide
        </Button>
      </div>
    </form>
  );
}
