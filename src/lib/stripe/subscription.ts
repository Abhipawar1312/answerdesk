import type Stripe from 'stripe';
import { connectDB } from '@/lib/db/mongoose';
import { updateWorkspaceSubscription } from '@/lib/db/scoped-queries';
import { BillingInterval, PLAN_LIMITS, WorkspacePlan } from '@/lib/constants';
import { getStripe, STRIPE_CONFIG } from '@/lib/stripe/client';

export interface SyncableWorkspace {
  _id: string | { toString(): string };
  plan: WorkspacePlan;
  billingInterval?: BillingInterval | null;
  scheduledPlan?: WorkspacePlan | null;
  scheduledChangeAt?: Date | string | null;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  messageLimit: number;
  dailyMessageCap?: number;
}

export interface ResolvedPaidTier {
  plan: 'pro' | 'premium';
  billingInterval: BillingInterval;
  messageLimit: number;
  dailyMessageCap: number;
}

export function parseBillingInterval(value: unknown): BillingInterval | undefined {
  return value === 'yearly' ? 'yearly' : value === 'monthly' ? 'monthly' : undefined;
}

export function parsePaidPlan(value: unknown): 'pro' | 'premium' | undefined {
  return value === 'premium' ? 'premium' : value === 'pro' ? 'pro' : undefined;
}

export function resolvePaidTierDetails(input: {
  plan?: 'pro' | 'premium';
  interval?: BillingInterval;
}): ResolvedPaidTier {
  const isPremium = input.plan === 'premium' || input.interval === 'yearly';
  if (isPremium) {
    return {
      plan: 'premium',
      billingInterval: 'yearly',
      messageLimit: PLAN_LIMITS.premium.monthlyMessages,
      dailyMessageCap: PLAN_LIMITS.premium.dailyMessages,
    };
  }
  return {
    plan: 'pro',
    billingInterval: 'monthly',
    messageLimit: PLAN_LIMITS.pro.monthlyMessages,
    dailyMessageCap: PLAN_LIMITS.pro.dailyMessages,
  };
}

export function resolveSubscriptionTier(
  subscription: Stripe.Subscription,
  fallbackPlan: 'pro' | 'premium' = 'pro',
  fallbackInterval: BillingInterval = 'monthly'
): ResolvedPaidTier {
  const firstItemPrice = subscription.items?.data?.[0]?.price;

  if (firstItemPrice?.id && firstItemPrice.id === STRIPE_CONFIG.premiumPriceId) {
    return resolvePaidTierDetails({ plan: 'premium', interval: 'yearly' });
  }
  if (firstItemPrice?.id && firstItemPrice.id === STRIPE_CONFIG.proPriceId) {
    return resolvePaidTierDetails({ plan: 'pro', interval: 'monthly' });
  }

  const recurringInterval = firstItemPrice?.recurring?.interval;
  if (recurringInterval === 'year') {
    return resolvePaidTierDetails({ plan: 'premium', interval: 'yearly' });
  }
  if (recurringInterval === 'month') {
    return resolvePaidTierDetails({ plan: 'pro', interval: 'monthly' });
  }

  const metaPlan = parsePaidPlan(subscription.metadata?.targetPlan);
  const metaInterval = parseBillingInterval(subscription.metadata?.billingInterval);
  return resolvePaidTierDetails({
    plan: metaPlan ?? fallbackPlan,
    interval: metaInterval ?? fallbackInterval,
  });
}

function getStripeCustomerIdFromSub(subscription: Stripe.Subscription): string | undefined {
  return typeof subscription.customer === 'string'
    ? subscription.customer
    : subscription.customer?.id;
}

function resolvePlanFromPrice(
  price: string | Stripe.Price | Stripe.DeletedPrice | null | undefined
): 'pro' | 'premium' | undefined {
  if (!price) return undefined;
  const priceId = typeof price === 'string' ? price : price.id;
  if (priceId === STRIPE_CONFIG.premiumPriceId) return 'premium';
  if (priceId === STRIPE_CONFIG.proPriceId) return 'pro';

  if (typeof price !== 'string' && !('deleted' in price)) {
    const recurringInterval = price.recurring?.interval;
    if (recurringInterval === 'year') return 'premium';
    if (recurringInterval === 'month') return 'pro';
  }
  return undefined;
}

/**
 * Inspects Stripe `cancel_at_period_end`, `cancel_at`, and attached `SubscriptionSchedule`
 * phases to detect upcoming scheduled downgrades or end-of-period cancellations.
 */
export async function extractScheduledSubscriptionChange(
  subscription: Stripe.Subscription,
  stripe: ReturnType<typeof getStripe>,
  currentPlan: 'pro' | 'premium'
): Promise<{
  scheduledPlan: WorkspacePlan | null;
  scheduledChangeAt: Date | null;
}> {
  if (subscription.cancel_at_period_end || subscription.cancel_at) {
    const cancelTimestamp =
      subscription.cancel_at ?? subscription.items?.data?.[0]?.current_period_end ?? null;
    return {
      scheduledPlan: 'free',
      scheduledChangeAt: cancelTimestamp ? new Date(cancelTimestamp * 1000) : null,
    };
  }

  let scheduleObj: Stripe.SubscriptionSchedule | null = null;
  if (subscription.schedule) {
    if (typeof subscription.schedule !== 'string') {
      scheduleObj = subscription.schedule;
    } else if (typeof stripe.subscriptionSchedules?.retrieve === 'function') {
      try {
        scheduleObj = await stripe.subscriptionSchedules.retrieve(subscription.schedule, {
          expand: ['phases.items.price'],
        });
      } catch {
        scheduleObj = null;
      }
    }
  }

  if (scheduleObj && (scheduleObj.status === 'active' || scheduleObj.status === 'not_started')) {
    const phases = scheduleObj.phases || [];
    const currentPhaseStart = scheduleObj.current_phase?.start_date;
    const currentIndex =
      currentPhaseStart !== undefined
        ? phases.findIndex((p) => p.start_date === currentPhaseStart)
        : -1;
    const nowSec = Math.floor(Date.now() / 1000);
    const nextPhase =
      currentIndex >= 0
        ? phases[currentIndex + 1]
        : phases.find((p) => p.start_date > nowSec);

    if (nextPhase) {
      const nextPlan = resolvePlanFromPrice(nextPhase.items?.[0]?.price);
      if (nextPlan && nextPlan !== currentPlan) {
        return {
          scheduledPlan: nextPlan,
          scheduledChangeAt: new Date(nextPhase.start_date * 1000),
        };
      }
    }

    if (scheduleObj.end_behavior === 'cancel' && scheduleObj.current_phase?.end_date) {
      return {
        scheduledPlan: 'free',
        scheduledChangeAt: new Date(scheduleObj.current_phase.end_date * 1000),
      };
    }
  }

  return { scheduledPlan: null, scheduledChangeAt: null };
}

/**
 * Reconciles a workspace's stored plan and limits against Stripe after returning
 * from Stripe Checkout or Customer Portal, ensuring updates apply even if a
 * webhook was delayed or skipped in local development.
 */
export async function syncWorkspaceSubscriptionFromStripe<T extends SyncableWorkspace>(
  workspace: T,
  checkoutSessionId?: string
): Promise<T> {
  if (!workspace.stripeCustomerId && !workspace.stripeSubscriptionId && !checkoutSessionId) {
    return workspace;
  }

  const stripeSecret = process.env.STRIPE_SECRET_KEY;
  if (
    process.env.NODE_ENV !== 'test' &&
    (!stripeSecret || stripeSecret.startsWith('sk_test_placeholder'))
  ) {
    return workspace;
  }

  try {
    const stripe = getStripe();
    let subscription: Stripe.Subscription | null = null;
    let resolvedCustomerId = workspace.stripeCustomerId;

    // 1. If returning directly from Checkout, verify session ownership first
    if (checkoutSessionId && typeof stripe.checkout?.sessions?.retrieve === 'function') {
      const checkoutSession = await stripe.checkout.sessions.retrieve(checkoutSessionId, {
        expand: ['subscription'],
      });
      const sessionWorkspaceId =
        checkoutSession.client_reference_id || checkoutSession.metadata?.workspaceId;
      if (sessionWorkspaceId && sessionWorkspaceId !== workspace._id.toString()) {
        return workspace;
      }

      const sessionCustomer =
        typeof checkoutSession.customer === 'string'
          ? checkoutSession.customer
          : checkoutSession.customer?.id;
      if (sessionCustomer) {
        resolvedCustomerId = sessionCustomer;
      }

      if (checkoutSession.subscription && typeof checkoutSession.subscription !== 'string') {
        subscription = checkoutSession.subscription;
      } else if (
        typeof checkoutSession.subscription === 'string' &&
        typeof stripe.subscriptions?.retrieve === 'function'
      ) {
        subscription = await stripe.subscriptions.retrieve(checkoutSession.subscription, {
          expand: ['schedule'],
        });
      }
    }

    // 2. Otherwise inspect the customer's active/latest Stripe subscription
    if (!subscription && workspace.stripeCustomerId && typeof stripe.subscriptions?.list === 'function') {
      const subsList = await stripe.subscriptions.list({
        customer: workspace.stripeCustomerId,
        status: 'all',
        limit: 10,
        expand: ['data.schedule'],
      });
      subscription =
        subsList.data.find((s) => s.status === 'active' || s.status === 'trialing') ||
        subsList.data[0] ||
        null;
    } else if (
      !subscription &&
      workspace.stripeSubscriptionId &&
      typeof stripe.subscriptions?.retrieve === 'function'
    ) {
      subscription = await stripe.subscriptions.retrieve(workspace.stripeSubscriptionId, {
        expand: ['schedule'],
      });
    }

    if (!subscription) {
      return workspace;
    }

    // Verify subscription actually belongs to this workspace's Stripe customer
    const subCustomerId = getStripeCustomerIdFromSub(subscription);
    if (resolvedCustomerId && subCustomerId && subCustomerId !== resolvedCustomerId) {
      return workspace;
    }

    const workspaceIdStr = workspace._id.toString();

    await connectDB();

    const isActive = subscription.status === 'active' || subscription.status === 'trialing';
    if (isActive) {
      const fallbackPlan: 'pro' | 'premium' = workspace.plan === 'premium' ? 'premium' : 'pro';
      const resolvedTier = resolveSubscriptionTier(
        subscription,
        fallbackPlan,
        workspace.billingInterval || (fallbackPlan === 'premium' ? 'yearly' : 'monthly')
      );
      const scheduled = await extractScheduledSubscriptionChange(
        subscription,
        stripe,
        resolvedTier.plan
      );

      await updateWorkspaceSubscription(workspaceIdStr, {
        plan: resolvedTier.plan,
        billingInterval: resolvedTier.billingInterval,
        scheduledPlan: scheduled.scheduledPlan,
        scheduledChangeAt: scheduled.scheduledChangeAt,
        stripeCustomerId: resolvedCustomerId || subCustomerId,
        stripeSubscriptionId: subscription.id,
        messageLimit: resolvedTier.messageLimit,
        dailyMessageCap: resolvedTier.dailyMessageCap,
      });

      return {
        ...workspace,
        plan: resolvedTier.plan,
        billingInterval: resolvedTier.billingInterval,
        scheduledPlan: scheduled.scheduledPlan,
        scheduledChangeAt: scheduled.scheduledChangeAt,
        stripeCustomerId: resolvedCustomerId || subCustomerId,
        stripeSubscriptionId: subscription.id,
        messageLimit: resolvedTier.messageLimit,
        dailyMessageCap: resolvedTier.dailyMessageCap,
      };
    }

    const shouldDowngrade =
      subscription.status === 'canceled' ||
      subscription.status === 'unpaid' ||
      subscription.status === 'incomplete_expired';
    if (shouldDowngrade && workspace.plan !== 'free') {
      const freePlan: WorkspacePlan = 'free';
      await updateWorkspaceSubscription(workspaceIdStr, {
        plan: freePlan,
        billingInterval: null,
        scheduledPlan: null,
        scheduledChangeAt: null,
        stripeSubscriptionId: null,
        messageLimit: PLAN_LIMITS.free.monthlyMessages,
        dailyMessageCap: PLAN_LIMITS.free.dailyMessages,
      });

      return {
        ...workspace,
        plan: freePlan,
        billingInterval: null,
        scheduledPlan: null,
        scheduledChangeAt: null,
        stripeSubscriptionId: undefined,
        messageLimit: PLAN_LIMITS.free.monthlyMessages,
        dailyMessageCap: PLAN_LIMITS.free.dailyMessages,
      };
    }

    return workspace;
  } catch (err: unknown) {
    console.warn(
      '[Stripe Return Sync Warning]:',
      err instanceof Error ? err.message : 'Unknown error'
    );
    return workspace;
  }
}
