import { Suspense } from 'react';
import { connection } from 'next/server';
import { verifyWorkspaceOwner } from '@/lib/auth/dal';
import { syncWorkspaceSubscriptionFromStripe } from '@/lib/stripe/subscription';
import { SettingsClient } from './settings-client';

interface PageProps {
  params: Promise<{ workspaceSlug: string }>;
  searchParams: Promise<{ portal_return?: string; upgrade?: string; session_id?: string; sync?: string }>;
}

export default function SettingsPage(props: PageProps) {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <SettingsData params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function SettingsData({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string }>;
  searchParams: Promise<{ portal_return?: string; upgrade?: string; session_id?: string; sync?: string }>;
}) {
  await connection();
  const { workspaceSlug } = await params;
  const resolvedSearchParams = await searchParams;

  // Strict owner authorization check via DAL
  const { workspace: initialWorkspace } = await verifyWorkspaceOwner(workspaceSlug);

  // Reconcile subscription with Stripe directly when returning from Billing Portal or Checkout
  const shouldSyncWithStripe =
    resolvedSearchParams?.portal_return === '1' ||
    resolvedSearchParams?.upgrade === 'success' ||
    resolvedSearchParams?.sync === '1';

  const workspace = shouldSyncWithStripe
    ? await syncWorkspaceSubscriptionFromStripe(initialWorkspace, resolvedSearchParams?.session_id)
    : initialWorkspace;

  return (
    <div className="max-w-5xl mx-auto w-full">
      <SettingsClient
        workspaceSlug={workspace.slug}
        workspaceName={workspace.name}
        allowedOrigins={workspace.allowedOrigins || []}
        hideCitationsInWidget={Boolean(workspace.hideCitationsInWidget)}
        hideSourcesInWidget={Boolean(workspace.hideSourcesInWidget)}
        plan={workspace.plan}
        billingInterval={workspace.billingInterval ?? null}
        scheduledPlan={workspace.scheduledPlan ?? null}
        scheduledChangeAt={
          workspace.scheduledChangeAt ? new Date(workspace.scheduledChangeAt).toISOString() : null
        }
        monthlyPrice={process.env.NEXT_PUBLIC_STRIPE_PRO_PRICE || '₹999'}
        premiumPrice={process.env.NEXT_PUBLIC_STRIPE_BUSINESS_PRICE || '₹8,999'}
        monthlyMessageCount={workspace.monthlyMessageCount || 0}
        messageLimit={workspace.messageLimit || 100}
      />
    </div>
  );
}

function SettingsSkeleton() {
  return (
    <div className="max-w-5xl mx-auto w-full space-y-8 animate-pulse">
      <div className="h-8 w-48 bg-muted rounded" />
      <div className="space-y-6">
        <div className="h-44 rounded-xl border border-border bg-card/40" />
        <div className="h-56 rounded-xl border border-border bg-card/40" />
      </div>
    </div>
  );
}
