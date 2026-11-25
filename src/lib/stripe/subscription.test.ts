import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Workspace, type IWorkspace } from '@/models/Workspace';
import { syncWorkspaceSubscriptionFromStripe } from './subscription';

const mockCheckoutSessionsRetrieve = vi.fn();
const mockSubscriptionsRetrieve = vi.fn();
const mockSubscriptionsList = vi.fn();

vi.mock('@/lib/stripe/client', () => ({
  STRIPE_CONFIG: {
    proPriceId: 'price_pro_monthly',
    premiumPriceId: 'price_business_yearly',
    webhookSecret: 'whsec_test_secret',
  },
  getStripe: () => ({
    checkout: {
      sessions: {
        retrieve: mockCheckoutSessionsRetrieve,
      },
    },
    subscriptions: {
      retrieve: mockSubscriptionsRetrieve,
      list: mockSubscriptionsList,
    },
  }),
}));

vi.mock('@/lib/db/mongoose', () => ({
  connectDB: vi.fn().mockResolvedValue(undefined),
}));

describe('Stripe Subscription Return Sync', () => {
  let mongoServer: MongoMemoryServer;
  const ownerId = new mongoose.Types.ObjectId();
  let workspaceId: mongoose.Types.ObjectId;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());

    const ws = await Workspace.create({
      name: 'Sync Test WS',
      slug: 'sync-test-ws',
      ownerId,
      plan: 'pro',
      billingInterval: 'monthly',
      stripeCustomerId: 'cus_sync_123',
      stripeSubscriptionId: 'sub_sync_123',
      monthlyMessageCount: 19,
      messageLimit: 2500,
      dailyMessageCap: 500,
    });
    workspaceId = ws._id;
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    vi.clearAllMocks();
    await Workspace.updateOne(
      { _id: workspaceId },
      {
        $set: {
          plan: 'pro',
          billingInterval: 'monthly',
          stripeCustomerId: 'cus_sync_123',
          stripeSubscriptionId: 'sub_sync_123',
          messageLimit: 2500,
          dailyMessageCap: 500,
        },
      }
    );
  });

  it('upgrades Pro workspace to Business (premium) when Stripe shows active annual subscription on Portal return', async () => {
    mockSubscriptionsList.mockResolvedValueOnce({
      data: [
        {
          id: 'sub_sync_123',
          customer: 'cus_sync_123',
          status: 'active',
          items: {
            data: [
              {
                price: {
                  id: 'price_business_yearly',
                  recurring: { interval: 'year' },
                },
              },
            ],
          },
        },
      ],
    });

    const initialWs = (await Workspace.findById(workspaceId).lean()) as IWorkspace;
    const synced = await syncWorkspaceSubscriptionFromStripe(initialWs);

    expect(synced.plan).toBe('premium');
    expect(synced.billingInterval).toBe('yearly');
    expect(synced.messageLimit).toBe(5000);
    expect(synced.dailyMessageCap).toBe(1000);

    const dbWs = await Workspace.findById(workspaceId).lean();
    expect(dbWs?.plan).toBe('premium');
    expect(dbWs?.messageLimit).toBe(5000);
  });

  it('ignores checkout session belonging to a different workspace (IDOR protection)', async () => {
    mockCheckoutSessionsRetrieve.mockResolvedValueOnce({
      id: 'cs_other_ws',
      client_reference_id: new mongoose.Types.ObjectId().toString(),
      customer: 'cus_sync_123',
      subscription: {
        id: 'sub_other',
        customer: 'cus_sync_123',
        status: 'active',
        items: {
          data: [{ price: { id: 'price_business_yearly', recurring: { interval: 'year' } } }],
        },
      },
    });

    const initialWs = (await Workspace.findById(workspaceId).lean()) as IWorkspace;
    const synced = await syncWorkspaceSubscriptionFromStripe(initialWs, 'cs_other_ws');

    expect(synced.plan).toBe('pro');
    expect(synced.messageLimit).toBe(2500);
  });

  it('downgrades workspace to free if Stripe subscription is canceled', async () => {
    mockSubscriptionsList.mockResolvedValueOnce({
      data: [
        {
          id: 'sub_sync_123',
          customer: 'cus_sync_123',
          status: 'canceled',
          items: { data: [] },
        },
      ],
    });

    const initialWs = (await Workspace.findById(workspaceId).lean()) as IWorkspace;
    const synced = await syncWorkspaceSubscriptionFromStripe(initialWs);

    expect(synced.plan).toBe('free');
    expect(synced.billingInterval).toBeNull();
    expect(synced.scheduledPlan).toBeNull();
    expect(synced.scheduledChangeAt).toBeNull();
    expect(synced.messageLimit).toBe(100);
    expect(synced.dailyMessageCap).toBe(50);
  });

  it('records scheduled downgrade to Pro when Stripe SubscriptionSchedule has an upcoming monthly phase', async () => {
    const renewTimestamp = Math.floor(new Date('2027-11-25T00:00:00Z').getTime() / 1000);
    const currentStartTimestamp = Math.floor(new Date('2026-11-25T00:00:00Z').getTime() / 1000);

    await Workspace.updateOne(
      { _id: workspaceId },
      {
        $set: {
          plan: 'premium',
          billingInterval: 'yearly',
          messageLimit: 5000,
          dailyMessageCap: 1000,
        },
      }
    );

    mockSubscriptionsList.mockResolvedValueOnce({
      data: [
        {
          id: 'sub_sync_123',
          customer: 'cus_sync_123',
          status: 'active',
          cancel_at_period_end: false,
          cancel_at: null,
          items: {
            data: [
              {
                price: { id: 'price_business_yearly', recurring: { interval: 'year' } },
              },
            ],
          },
          schedule: {
            id: 'sub_sched_1',
            status: 'active',
            current_phase: { start_date: currentStartTimestamp, end_date: renewTimestamp },
            phases: [
              {
                start_date: currentStartTimestamp,
                end_date: renewTimestamp,
                items: [{ price: 'price_business_yearly' }],
              },
              {
                start_date: renewTimestamp,
                end_date: renewTimestamp + 30 * 86400,
                items: [{ price: 'price_pro_monthly' }],
              },
            ],
          },
        },
      ],
    });

    const initialWs = (await Workspace.findById(workspaceId).lean()) as IWorkspace;
    const synced = await syncWorkspaceSubscriptionFromStripe(initialWs);

    expect(synced.plan).toBe('premium');
    expect(synced.scheduledPlan).toBe('pro');
    expect(synced.scheduledChangeAt).toEqual(new Date(renewTimestamp * 1000));

    const dbWs = await Workspace.findById(workspaceId).lean();
    expect(dbWs?.scheduledPlan).toBe('pro');
    expect(dbWs?.scheduledChangeAt).toEqual(new Date(renewTimestamp * 1000));
  });

  it('records scheduled cancellation when cancel_at_period_end is true', async () => {
    const periodEndTimestamp = Math.floor(new Date('2027-11-25T00:00:00Z').getTime() / 1000);

    await Workspace.updateOne(
      { _id: workspaceId },
      {
        $set: {
          plan: 'premium',
          billingInterval: 'yearly',
          messageLimit: 5000,
          dailyMessageCap: 1000,
        },
      }
    );

    mockSubscriptionsList.mockResolvedValueOnce({
      data: [
        {
          id: 'sub_sync_123',
          customer: 'cus_sync_123',
          status: 'active',
          cancel_at_period_end: true,
          cancel_at: periodEndTimestamp,
          items: {
            data: [
              {
                current_period_end: periodEndTimestamp,
                price: { id: 'price_business_yearly', recurring: { interval: 'year' } },
              },
            ],
          },
          schedule: null,
        },
      ],
    });

    const initialWs = (await Workspace.findById(workspaceId).lean()) as IWorkspace;
    const synced = await syncWorkspaceSubscriptionFromStripe(initialWs);

    expect(synced.plan).toBe('premium');
    expect(synced.scheduledPlan).toBe('free');
    expect(synced.scheduledChangeAt).toEqual(new Date(periodEndTimestamp * 1000));
  });
});
