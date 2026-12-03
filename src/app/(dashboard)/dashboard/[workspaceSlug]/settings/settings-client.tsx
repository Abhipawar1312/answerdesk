'use client';

import { useState, useEffect, useSyncExternalStore } from 'react';
import { Globe, Plus, Trash2, Check, Copy, Shield, Gauge, CreditCard, Loader2, AlertTriangle, Calendar } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { updateAllowedOriginsAction, updateWidgetDisplaySettingsAction } from '@/actions/settings';
import { createCheckoutSessionAction, createCustomerPortalAction } from '@/actions/billing';
import { PLAN_CATALOG, type BillingInterval, type WorkspacePlan } from '@/lib/constants';
import { formatDate } from '@/lib/date';
import { isValidAllowedOrigin } from '@/lib/origins';
import { useWorkspaceUsage } from '@/components/dashboard/dashboard-shell';

const emptySubscribe = () => () => {};
const getClientOrigin = () => (typeof window !== 'undefined' ? window.location.origin : 'https://answerdesk.app');
const getServerOrigin = () => 'https://answerdesk.app';

interface SettingsClientProps {
  workspaceSlug: string;
  workspaceName?: string;
  allowedOrigins: string[];
  hideCitationsInWidget?: boolean;
  hideSourcesInWidget?: boolean;
  plan: WorkspacePlan;
  billingInterval?: BillingInterval | null;
  scheduledPlan?: WorkspacePlan | null;
  scheduledChangeAt?: string | null;
  monthlyPrice?: string;
  premiumPrice?: string;
  monthlyMessageCount: number;
  messageLimit: number;
}

export function SettingsClient({
  workspaceSlug,
  allowedOrigins: initialOrigins,
  hideCitationsInWidget: initialHideCitations = false,
  hideSourcesInWidget: initialHideSources = false,
  plan: initialPlan,
  billingInterval: initialBillingInterval = null,
  scheduledPlan: initialScheduledPlan = null,
  scheduledChangeAt: initialScheduledChangeAt = null,
  monthlyPrice = '₹999',
  premiumPrice = '₹8,999',
  monthlyMessageCount: initialMonthlyMessageCount,
  messageLimit: initialMessageLimit,
}: SettingsClientProps) {
  // Synchronized single source of truth shared with dashboard sidebar
  const usage = useWorkspaceUsage();
  const monthlyMessageCount = usage?.monthlyMessageCount ?? initialMonthlyMessageCount;
  const messageLimit = usage?.messageLimit ?? initialMessageLimit;
  const plan = (usage?.plan ?? initialPlan) as WorkspacePlan;
  const billingInterval = usage?.billingInterval ?? initialBillingInterval;
  const scheduledPlan = (usage?.scheduledPlan ?? initialScheduledPlan) as WorkspacePlan | null;
  const scheduledChangeAt = usage?.scheduledChangeAt ?? initialScheduledChangeAt;
  useEffect(() => {
    usage?.refreshUsage?.();
  }, [usage]);
  const [origins, setOrigins] = useState<string[]>(initialOrigins);
  const [hideCitations, setHideCitations] = useState(initialHideCitations);
  const [hideSources, setHideSources] = useState(initialHideSources);
  const [isSavingDisplay, setIsSavingDisplay] = useState(false);
  const [displaySuccess, setDisplaySuccess] = useState(false);
  const [newOrigin, setNewOrigin] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [loadingBillingTarget, setLoadingBillingTarget] = useState<
    'pro' | 'premium' | 'portal-pro' | 'portal-premium' | null
  >(null);
  const [billingError, setBillingError] = useState<string | null>(null);

  const handleCheckout = async (targetPlan: 'pro' | 'premium') => {
    setLoadingBillingTarget(targetPlan);
    setBillingError(null);
    try {
      const res = await createCheckoutSessionAction(workspaceSlug, targetPlan);
      if (res.success && res.url) {
        window.location.href = res.url;
      } else {
        setBillingError(res.error || 'Failed to start checkout.');
      }
    } catch {
      setBillingError('An unexpected error occurred contacting the payment server.');
    } finally {
      setLoadingBillingTarget(null);
    }
  };

  const handleOpenPortal = async (target: 'portal-pro' | 'portal-premium') => {
    setLoadingBillingTarget(target);
    setBillingError(null);
    try {
      const res = await createCustomerPortalAction(workspaceSlug);
      if (res.success && res.url) {
        window.location.href = res.url;
      } else {
        setBillingError(res.error || 'Failed to open billing portal.');
      }
    } catch {
      setBillingError('An unexpected error occurred contacting the payment server.');
    } finally {
      setLoadingBillingTarget(null);
    }
  };

  const usagePercent =
    messageLimit > 0
      ? Math.min(100, Math.round((monthlyMessageCount / messageLimit) * 100))
      : 0;

  const handleAddOrigin = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newOrigin.trim();
    if (!trimmed) return;

    const validation = isValidAllowedOrigin(trimmed);
    if (!validation.valid || !validation.normalized) {
      setErrorMessage(validation.error || 'Invalid origin format.');
      return;
    }

    const normalized = validation.normalized;
    if (origins.includes(normalized)) {
      setErrorMessage('This domain is already in your allowed list.');
      return;
    }

    setOrigins((prev) => [...prev, normalized]);
    setNewOrigin('');
    setErrorMessage(null);
  };

  const handleRemoveOrigin = (indexToRemove: number) => {
    setOrigins((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleSaveOrigins = async () => {
    setIsSaving(true);
    setErrorMessage(null);
    setSaveSuccess(false);

    try {
      const res = await updateAllowedOriginsAction(workspaceSlug, origins);
      if (!res.success) {
        setErrorMessage(res.error || 'Failed to save allowed origins.');
      } else {
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
      }
    } catch {
      setErrorMessage('An unexpected error occurred while saving.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveDisplaySettings = async () => {
    setIsSavingDisplay(true);
    setDisplaySuccess(false);

    try {
      const res = await updateWidgetDisplaySettingsAction(workspaceSlug, hideCitations, hideSources);
      if (res.success) {
        setDisplaySuccess(true);
        setTimeout(() => setDisplaySuccess(false), 3000);
      }
    } finally {
      setIsSavingDisplay(false);
    }
  };

  const origin = useSyncExternalStore(emptySubscribe, getClientOrigin, getServerOrigin);
  const embedSnippet = `<script\n  src="${origin}/widget.js"\n  data-workspace="${workspaceSlug}"\n  async>\n</script>`;

  const handleCopySnippet = () => {
    navigator.clipboard.writeText(embedSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-8 max-w-4xl">
      {/* Header */}
      <div className="pb-4 border-b border-border/60">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
            <Shield className="h-4 w-4" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Workspace Settings
          </h1>
        </div>
        <p className="text-xs text-muted-foreground mt-1.5 ml-10">
          Manage embedding security, configure domain allowlists, and monitor plan message quotas.
        </p>
      </div>

      {/* Plan Usage & Limits Card */}
      <div className="rounded-2xl border border-border/70 bg-card p-6 space-y-5 shadow-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
              <Gauge className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-foreground">Subscription & Message Quota</h2>
              <span className="text-[10px] font-mono text-muted-foreground">
                Billing environment: Live & Stripe Webhooks active
              </span>
            </div>
          </div>
          <span className="uppercase text-[10px] font-mono font-bold px-2.5 py-1 rounded-full bg-primary/10 text-primary border border-primary/20">
            {plan === 'free'
              ? PLAN_CATALOG.free.name
              : plan === 'premium'
                ? `${PLAN_CATALOG.premium.name} · Annual`
                : billingInterval === 'yearly'
                  ? `${PLAN_CATALOG.pro.name} · Annual`
                  : `${PLAN_CATALOG.pro.name} · Monthly`}{' '}
            Tier
          </span>
        </div>

        <div className="space-y-2">
          <div className="flex justify-between text-xs">
            <span className="text-muted-foreground">Monthly Customer Messages</span>
            <span className="font-mono text-xs font-semibold text-foreground">
              {monthlyMessageCount} / {messageLimit} ({usagePercent}%)
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                usagePercent >= 90 ? 'bg-amber-500' : 'bg-primary'
              }`}
              style={{ width: `${Math.max(3, usagePercent)}%` }}
            />
          </div>
        </div>

        {scheduledPlan && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl border border-amber-500/25 bg-amber-500/10 text-xs">
            <Calendar className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <div className="text-muted-foreground leading-relaxed">
              {scheduledPlan === 'free' ? (
                <>
                  <span className="font-semibold text-foreground">Scheduled cancellation:</span>{' '}
                  Your subscription will end{' '}
                  {scheduledChangeAt ? (
                    <>
                      on <strong className="text-foreground">{formatDate(scheduledChangeAt)}</strong>
                    </>
                  ) : (
                    'at the end of your current billing period'
                  )}
                  . You retain full {PLAN_CATALOG[plan].name} access until then.
                </>
              ) : (
                <>
                  <span className="font-semibold text-foreground">Scheduled plan change:</span>{' '}
                  Your workspace will switch to{' '}
                  <strong className="text-foreground">{PLAN_CATALOG[scheduledPlan].name}</strong>{' '}
                  {scheduledChangeAt ? (
                    <>
                      on <strong className="text-foreground">{formatDate(scheduledChangeAt)}</strong>
                    </>
                  ) : (
                    'at the end of your current billing period'
                  )}
                  . You retain full {PLAN_CATALOG[plan].name} features until then.
                </>
              )}
            </div>
          </div>
        )}

        {/* 3 Direct Plan Cards: Free, Pro (Recommended), Business (Annual) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-3 border-t border-border/60 items-stretch">
          {/* Card 1: Free */}
          <div
            className={`rounded-xl border p-4 flex flex-col justify-between gap-4 ${
              plan === 'free'
                ? 'border-primary/60 bg-primary/5'
                : 'border-border/70 bg-muted/20'
            }`}
          >
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">{PLAN_CATALOG.free.name}</h3>
                {plan === 'free' && (
                  <span className="rounded-full bg-primary/15 text-primary px-2 py-0.5 text-[10px] font-semibold">
                    Current Plan
                  </span>
                )}
              </div>
              <div className="flex items-baseline gap-1">
                <span className="text-2xl font-bold text-foreground">
                  {PLAN_CATALOG.free.defaultPrice}
                </span>
                <span className="text-xs text-muted-foreground">
                  {PLAN_CATALOG.free.periodLabel}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                {PLAN_CATALOG.free.description}
              </p>
              <ul className="space-y-1.5 text-[11px] text-muted-foreground">
                {PLAN_CATALOG.free.compactFeatures.map((item, idx) => (
                  <li key={idx} className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>
                      {item.emphasis && (
                        <strong className="font-semibold text-foreground">{item.emphasis}</strong>
                      )}
                      {item.suffix}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="text-[11px] text-muted-foreground font-medium pt-2 border-t border-border/50">
              {plan === 'free' ? 'Active free baseline tier' : 'Included baseline'}
            </div>
          </div>

          {/* Card 2: Pro (Recommended Monthly) */}
          <div
            className={`relative rounded-xl p-4 flex flex-col justify-between gap-4 ${
              plan === 'pro'
                ? 'border-2 border-primary bg-primary/5 shadow-md shadow-primary/10'
                : 'border-2 border-primary/80 bg-card shadow-md shadow-primary/10 ring-1 ring-primary/15'
            }`}
          >
            <div className="absolute -top-2.5 right-4 rounded-full bg-primary px-2.5 py-0.5 text-[9px] font-semibold tracking-wider text-primary-foreground uppercase shadow-xs">
              {PLAN_CATALOG.pro.floatingBadge}
            </div>
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">{PLAN_CATALOG.pro.name}</h3>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                    plan === 'pro'
                      ? 'bg-primary/15 text-primary'
                      : 'bg-muted text-muted-foreground'
                  }`}
                >
                  {plan === 'pro' ? 'Current Plan' : PLAN_CATALOG.pro.billingLabel}
                </span>
              </div>
              <div className="flex items-baseline gap-1">
                <span className="text-2xl font-bold text-foreground">{monthlyPrice}</span>
                <span className="text-xs text-muted-foreground">
                  {PLAN_CATALOG.pro.periodLabel}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                {PLAN_CATALOG.pro.description}
              </p>
              <ul className="space-y-1.5 text-[11px] text-muted-foreground">
                {PLAN_CATALOG.pro.compactFeatures.map((item, idx) => (
                  <li key={idx} className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>
                      {item.emphasis && (
                        <strong className="font-semibold text-foreground">{item.emphasis}</strong>
                      )}
                      {item.suffix}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {plan === 'free' ? (
              <Button
                size="sm"
                onClick={() => handleCheckout('pro')}
                disabled={loadingBillingTarget !== null}
                className="w-full text-xs flex items-center justify-center gap-1.5 h-8.5 rounded-xl font-semibold shadow-sm"
              >
                {loadingBillingTarget === 'pro' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Connecting...
                  </>
                ) : (
                  <>
                    <CreditCard className="w-3.5 h-3.5" />
                    Upgrade to Pro
                  </>
                )}
              </Button>
            ) : (
              <Button
                size="sm"
                variant={plan === 'pro' ? 'default' : 'secondary'}
                onClick={() => handleOpenPortal('portal-pro')}
                disabled={loadingBillingTarget !== null}
                className="w-full text-xs flex items-center justify-center gap-1.5 h-8.5 rounded-xl font-medium"
              >
                {loadingBillingTarget === 'portal-pro' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Connecting...
                  </>
                ) : (
                  <>
                    <CreditCard className="w-3.5 h-3.5" />
                    {plan === 'pro' ? 'Manage Pro Billing' : 'Switch to Pro via Portal'}
                  </>
                )}
              </Button>
            )}
          </div>

          {/* Card 3: Business (Annual 1-Year) */}
          <div
            className={`rounded-xl border p-4 flex flex-col justify-between gap-4 ${
              plan === 'premium'
                ? 'border-primary/70 bg-primary/5 shadow-sm'
                : 'border-border bg-card shadow-sm hover:border-foreground/30 transition-colors'
            }`}
          >
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">
                  {PLAN_CATALOG.premium.name}
                </h3>
                <span className="rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap">
                  {plan === 'premium' ? 'Current · Annual' : PLAN_CATALOG.premium.billingLabel}
                </span>
              </div>
              <div>
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl font-bold text-foreground">{premiumPrice}</span>
                  <span className="text-xs text-muted-foreground">
                    {PLAN_CATALOG.premium.periodLabel}
                  </span>
                </div>
                <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium mt-0.5">
                  {PLAN_CATALOG.premium.subNote}
                </p>
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                {PLAN_CATALOG.premium.description}
              </p>
              <ul className="space-y-1.5 text-[11px] text-muted-foreground">
                {PLAN_CATALOG.premium.compactFeatures.map((item, idx) => (
                  <li key={idx} className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>
                      {item.emphasis && (
                        <strong className="font-semibold text-foreground">{item.emphasis}</strong>
                      )}
                      {item.suffix}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {plan === 'free' ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => handleCheckout('premium')}
                disabled={loadingBillingTarget !== null}
                className="w-full text-xs flex items-center justify-center gap-1.5 h-8.5 rounded-xl font-medium border border-border/80"
              >
                {loadingBillingTarget === 'premium' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Connecting...
                  </>
                ) : (
                  <>
                    <CreditCard className="w-3.5 h-3.5" />
                    Upgrade to Business
                  </>
                )}
              </Button>
            ) : (
              <Button
                size="sm"
                variant={plan === 'premium' ? 'default' : 'secondary'}
                onClick={() => handleOpenPortal('portal-premium')}
                disabled={loadingBillingTarget !== null}
                className="w-full text-xs flex items-center justify-center gap-1.5 h-8.5 rounded-xl font-medium border border-border/80"
              >
                {loadingBillingTarget === 'portal-premium' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Connecting...
                  </>
                ) : (
                  <>
                    <CreditCard className="w-3.5 h-3.5" />
                    {plan === 'premium' ? 'Manage Business Billing' : 'Upgrade to Business via Portal'}
                  </>
                )}
              </Button>
            )}
          </div>
        </div>

        {billingError && (
          <p className="text-xs text-rose-500 bg-rose-500/10 p-3 rounded-xl border border-rose-500/20 font-medium">
            {billingError}
          </p>
        )}
      </div>

      {/* Allowed Origins (Security) */}
      <div className="rounded-2xl border border-border/70 bg-card p-6 space-y-4 shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-foreground">Allowed Domain Allowlist (CORS & CSP)</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Restrict iframe framing to authorized websites only to prevent quota theft.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddOrigin} className="flex gap-2">
          <Input
            value={newOrigin}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewOrigin(e.target.value)}
            placeholder="e.g. https://mycompany.com or sub.example.com"
            className="text-xs h-9 bg-background"
          />
          <Button type="submit" size="sm" variant="outline" className="text-xs shrink-0 h-9 rounded-xl border-border/80 shadow-2xs font-medium">
            <Plus className="w-3.5 h-3.5 mr-1" />
            Add Domain
          </Button>
        </form>

        {origins.length === 0 ? (
          <div className="flex items-start gap-3 p-3.5 rounded-xl border border-amber-500/20 bg-amber-500/10 text-amber-500 text-xs">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-foreground">
                Empty allowlist: embedding on external websites is restricted in production.
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
                In production, an empty allowlist serves <code className="font-mono text-[10px] px-1 py-0.5 rounded bg-muted/60 text-foreground">frame-ancestors &apos;self&apos;</code>. To allow your website to embed this widget in production, add your domain above.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {origins.map((originItem, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between p-3 rounded-xl border border-border/60 bg-muted/20 text-xs shadow-2xs"
              >
                <div className="flex items-center gap-2.5">
                  <Globe className="w-4 h-4 text-primary" />
                  <span className="font-mono text-foreground font-medium">{originItem}</span>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => handleRemoveOrigin(idx)}
                  className="h-7 w-7 rounded-lg text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                  aria-label={`Remove origin ${originItem}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            ))}
          </div>
        )}

        {errorMessage && (
          <p className="text-xs text-rose-500 bg-rose-500/10 p-3 rounded-xl border border-rose-500/20 font-medium">
            {errorMessage}
          </p>
        )}

        {saveSuccess && (
          <p className="text-xs text-emerald-500 bg-emerald-500/10 p-3 rounded-xl border border-emerald-500/20 flex items-center gap-1.5 font-medium">
            <Check className="w-3.5 h-3.5" /> Allowed origins updated successfully.
          </p>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-border/60">
          <span className="text-[11px] text-muted-foreground">
            Changes take effect immediately on new widget loads.
          </span>
          <Button
            size="sm"
            onClick={handleSaveOrigins}
            disabled={isSaving}
            className="text-xs min-w-28 h-8.5 rounded-xl font-medium shadow-2xs"
          >
            {isSaving ? (
              'Saving...'
            ) : saveSuccess ? (
              <span className="flex items-center gap-1">
                <Check className="w-3.5 h-3.5 text-emerald-500" /> Saved
              </span>
            ) : (
              'Save Origins'
            )}
          </Button>
        </div>
      </div>

      {/* Widget Display & Privacy Settings */}
      <div className="rounded-2xl border border-border/70 bg-card p-6 space-y-4 shadow-xs">
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold text-foreground">Widget Source Citation Excerpts</h2>
            <p className="text-xs text-muted-foreground">
              By default, visitors can click citations to view 120-character excerpts. Enable this to hide snippets and protect sensitive internal text.
            </p>
          </div>
          <Button
            size="sm"
            onClick={handleSaveDisplaySettings}
            disabled={isSavingDisplay}
            className="text-xs min-w-28 h-8.5 rounded-xl font-medium shadow-2xs shrink-0 ml-4"
          >
            {isSavingDisplay ? (
              'Saving...'
            ) : displaySuccess ? (
              <span className="flex items-center gap-1">
                <Check className="w-3.5 h-3.5 text-emerald-500" /> Saved
              </span>
            ) : (
              'Save Display'
            )}
          </Button>
        </div>

        <label className="flex items-center gap-3 p-3.5 rounded-xl border border-border/70 bg-muted/20 cursor-pointer hover:bg-muted/30 transition-colors">
          <input
            type="checkbox"
            checked={hideCitations}
            onChange={(e) => setHideCitations(e.target.checked)}
            className="rounded border-border text-primary focus:ring-0 w-4 h-4"
          />
          <div className="text-xs">
            <span className="font-semibold text-foreground block">Hide document text snippets in public widget</span>
            <span className="text-muted-foreground">Only document titles will appear as references without raw body excerpts.</span>
          </div>
        </label>

        <label className="flex items-center gap-3 p-3.5 rounded-xl border border-border/70 bg-muted/20 cursor-pointer hover:bg-muted/30 transition-colors">
          <input
            type="checkbox"
            checked={hideSources}
            onChange={(e) => setHideSources(e.target.checked)}
            className="rounded border-border text-primary focus:ring-0 w-4 h-4"
          />
          <div className="text-xs">
            <span className="font-semibold text-foreground block">Hide Sources completely in public widget</span>
            <span className="text-muted-foreground">Visitors see only the AI reply with no Sources pills or document titles underneath.</span>
          </div>
        </label>

        {displaySuccess && (
          <p className="text-xs text-emerald-500 bg-emerald-500/10 p-3 rounded-xl border border-emerald-500/20 flex items-center gap-1.5 font-medium">
            <Check className="w-3.5 h-3.5" /> Display settings saved successfully.
          </p>
        )}
      </div>

      {/* Embed Code Snippet Card */}
      <div className="rounded-2xl border border-border/70 bg-card p-6 space-y-4 shadow-xs">
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold text-foreground">Embed HTML Script Tag</h2>
            <p className="text-xs text-muted-foreground">
              Paste this HTML snippet right before the closing &lt;/body&gt; tag on your website.
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={handleCopySnippet}
            className="text-xs flex items-center gap-1.5 h-8.5 rounded-xl border-border/80 shadow-2xs"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5 text-muted-foreground" />}
            <span className={copied ? 'text-emerald-500 font-medium' : ''}>{copied ? 'Copied!' : 'Copy Code'}</span>
          </Button>
        </div>

        <pre className="p-4 rounded-xl bg-muted/40 text-foreground text-xs font-mono overflow-x-auto border border-border/60 leading-relaxed shadow-inner">
          <code suppressHydrationWarning>{embedSnippet}</code>
        </pre>
      </div>
    </div>
  );
}
