'use server';

import { verifyWorkspaceOwner } from '@/lib/auth/dal';
import type { BillingInterval } from '@/lib/constants';
import { connectDB } from '@/lib/db/mongoose';
import { getStripe, STRIPE_CONFIG } from '@/lib/stripe/client';
import { updateWorkspaceSubscription } from '@/lib/db/scoped-queries';
import { headers } from 'next/headers';

type PaidPlanTarget = 'pro' | 'premium' | BillingInterval;

function resolveCheckoutTarget(target: PaidPlanTarget): {
  targetPlan: 'pro' | 'premium';
  interval: BillingInterval;
  priceId: string;
} {
  if (target === 'premium' || target === 'yearly') {
    return {
      targetPlan: 'premium',
      interval: 'yearly',
      priceId: STRIPE_CONFIG.premiumPriceId,
    };
  }
  return {
    targetPlan: 'pro',
    interval: 'monthly',
    priceId: STRIPE_CONFIG.proPriceId,
  };
}

async function createSubscriptionCheckoutSession(
  stripe: ReturnType<typeof getStripe>,
  params: {
    customerId: string;
    priceId: string;
    targetPlan: 'pro' | 'premium';
    interval: BillingInterval;
    workspaceId: string;
    workspaceSlug: string;
    appBaseUrl: string;
  }
) {
  return stripe.checkout.sessions.create({
    customer: params.customerId,
    mode: 'subscription',
    allow_promotion_codes: true,
    line_items: [
      {
        price: params.priceId,
        quantity: 1,
      },
    ],
    client_reference_id: params.workspaceId,
    metadata: {
      workspaceId: params.workspaceId,
      workspaceSlug: params.workspaceSlug,
      targetPlan: params.targetPlan,
      billingInterval: params.interval,
    },
    subscription_data: {
      metadata: {
        workspaceId: params.workspaceId,
        workspaceSlug: params.workspaceSlug,
        targetPlan: params.targetPlan,
        billingInterval: params.interval,
      },
    },
    success_url: `${params.appBaseUrl}/dashboard/${params.workspaceSlug}/settings?upgrade=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${params.appBaseUrl}/dashboard/${params.workspaceSlug}/settings?upgrade=cancelled`,
  });
}

/**
 * Creates a Stripe Checkout Session for upgrading a Free workspace to Pro (Monthly) or Premium (Yearly).
 */
export async function createCheckoutSessionAction(
  workspaceSlug: string,
  planOrInterval: PaidPlanTarget = 'pro'
): Promise<{ success: boolean; url?: string; error?: string }> {
  try {
    const { targetPlan, interval, priceId } = resolveCheckoutTarget(planOrInterval);

    const { workspace, session } = await verifyWorkspaceOwner(workspaceSlug);

    if (workspace.plan === 'pro' && targetPlan === 'pro') {
      return { success: false, error: 'Your workspace is already on the Pro plan.' };
    }
    if (workspace.plan === 'premium') {
      return { success: false, error: 'Your workspace is already on the Business plan.' };
    }
    if (workspace.plan !== 'free') {
      return {
        success: false,
        error: 'You already have an active paid subscription. Use Manage Billing to switch plans.',
      };
    }

    await connectDB();
    const stripe = getStripe();

    const headersList = await headers();
    const host = headersList.get('host') || 'localhost:3000';
    const proto = headersList.get('x-forwarded-proto') || 'http';
    const appBaseUrl = `${proto}://${host}`;
    const workspaceIdStr = workspace._id.toString();

    // 1. Create or retrieve Stripe Customer
    let customerId = workspace.stripeCustomerId;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: session.user?.email || undefined,
        name: workspace.name,
        metadata: {
          workspaceId: workspaceIdStr,
          workspaceSlug: workspace.slug,
          ownerId: workspace.ownerId.toString(),
        },
      });
      customerId = customer.id;

      // Persist customer ID on workspace
      await updateWorkspaceSubscription(workspace._id, {
        plan: 'free',
        stripeCustomerId: customerId,
        messageLimit: workspace.messageLimit,
        dailyMessageCap: workspace.dailyMessageCap || 50,
      });
    }

    // 2. Create Stripe Checkout Session
    let checkoutSession;
    try {
      checkoutSession = await createSubscriptionCheckoutSession(stripe, {
        customerId,
        priceId,
        targetPlan,
        interval,
        workspaceId: workspaceIdStr,
        workspaceSlug: workspace.slug,
        appBaseUrl,
      });
    } catch (checkoutErr: unknown) {
      const isMissingCustomer =
        checkoutErr instanceof Error &&
        (checkoutErr.message.includes('No such customer') ||
          ('code' in checkoutErr && (checkoutErr as { code: string }).code === 'resource_missing'));

      if (isMissingCustomer) {
        // Stale customer ID from another Stripe account or sandbox. Re-create customer in active account.
        const freshCustomer = await stripe.customers.create({
          email: session.user?.email || undefined,
          name: workspace.name,
          metadata: {
            workspaceId: workspaceIdStr,
            workspaceSlug: workspace.slug,
            ownerId: workspace.ownerId.toString(),
          },
        });
        customerId = freshCustomer.id;

        await updateWorkspaceSubscription(workspace._id, {
          plan: 'free',
          stripeCustomerId: customerId,
          messageLimit: workspace.messageLimit,
          dailyMessageCap: workspace.dailyMessageCap || 50,
        });

        checkoutSession = await createSubscriptionCheckoutSession(stripe, {
          customerId,
          priceId,
          targetPlan,
          interval,
          workspaceId: workspaceIdStr,
          workspaceSlug: workspace.slug,
          appBaseUrl,
        });
      } else {
        throw checkoutErr;
      }
    }

    if (!checkoutSession.url) {
      return { success: false, error: 'Failed to generate Stripe checkout URL.' };
    }

    return { success: true, url: checkoutSession.url };
  } catch (err: unknown) {
    console.error('[Billing Action Error]:', err instanceof Error ? err.message : 'Unknown error');
    return {
      success: false,
      error: 'An unexpected error occurred while initiating upgrade. Please try again.',
    };
  }
}

/**
 * Creates a Stripe Customer Billing Portal Session for managing active subscriptions.
 */
export async function createCustomerPortalAction(
  workspaceSlug: string
): Promise<{ success: boolean; url?: string; error?: string }> {
  try {
    const { workspace } = await verifyWorkspaceOwner(workspaceSlug);

    if (!workspace.stripeCustomerId) {
      return {
        success: false,
        error: 'No active billing profile found for this workspace. Please upgrade first.',
      };
    }

    const stripe = getStripe();
    const headersList = await headers();
    const host = headersList.get('host') || 'localhost:3000';
    const proto = headersList.get('x-forwarded-proto') || 'http';
    const returnUrl = `${proto}://${host}/dashboard/${workspace.slug}/settings?portal_return=1`;

    const portalSession = await stripe.billingPortal.sessions.create({
      customer: workspace.stripeCustomerId,
      return_url: returnUrl,
    });

    return { success: true, url: portalSession.url };
  } catch (err: unknown) {
    console.error('[Portal Action Error]:', err instanceof Error ? err.message : 'Unknown error');
    return {
      success: false,
      error: 'An unexpected error occurred opening the billing portal. Please try again.',
    };
  }
}

