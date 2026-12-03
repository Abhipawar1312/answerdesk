export type WorkspacePlan = 'free' | 'pro' | 'premium';
export type BillingInterval = 'monthly' | 'yearly';

export const RESERVED_SLUGS = [
  'login',
  'signup',
  'auth',
  'api',
  'widget',
  'embed',
  'onboarding',
  'dashboard',
  'settings',
  'admin',
  'account',
  'pricing',
  'terms',
  'privacy',
  'docs',
  'status',
  'support',
  'help',
  'billing',
  'webhooks',
] as const;

export const PLAN_LIMITS = {
  free: {
    maxWorkspaces: 1,
    monthlyMessages: 100,
    dailyMessages: 50,
    maxDocuments: 5,
    maxChunks: 200,
    maxFileSizeMB: 5,
    maxIngestionAttemptsPerHour: 10,
    maxChunksPerMinute: 15,
    testMessagesPerHour: 20,
    allowedFileTypes: ['application/pdf', 'text/plain', 'text/markdown'],
  },
  pro: {
    maxWorkspaces: 1,
    monthlyMessages: 2500,
    dailyMessages: 500,
    maxDocuments: 50,
    maxChunks: 2500,
    maxFileSizeMB: 20,
    maxIngestionAttemptsPerHour: 60,
    maxChunksPerMinute: 30,
    testMessagesPerHour: 20,
    allowedFileTypes: ['application/pdf', 'text/plain', 'text/markdown'],
  },
  premium: {
    maxWorkspaces: 1,
    monthlyMessages: 5000,
    dailyMessages: 1000,
    maxDocuments: 100,
    maxChunks: 5000,
    maxFileSizeMB: 25,
    maxIngestionAttemptsPerHour: 120,
    maxChunksPerMinute: 40,
    testMessagesPerHour: 50,
    allowedFileTypes: ['application/pdf', 'text/plain', 'text/markdown'],
  },
} as const;

export interface PlanFeatureItem {
  prefix?: string;
  emphasis?: string;
  suffix?: string;
  secondaryEmphasis?: string;
  trailing?: string;
}

export const PLAN_CATALOG: Record<
  WorkspacePlan,
  {
    id: WorkspacePlan;
    name: string;
    billingLabel: string | null;
    floatingBadge: string | null;
    description: string;
    periodLabel: string;
    subNote: string;
    defaultPrice: string;
    features: readonly PlanFeatureItem[];
    compactFeatures: readonly PlanFeatureItem[];
  }
> = {
  free: {
    id: 'free',
    name: 'Free',
    billingLabel: null,
    floatingBadge: null,
    description: 'For small websites, testing, and prototypes.',
    periodLabel: '/ month',
    subNote: 'Free forever · No credit card required',
    defaultPrice: '₹0',
    features: [
      { emphasis: `${PLAN_LIMITS.free.monthlyMessages} AI answers`, suffix: ' every month' },
      { emphasis: `${PLAN_LIMITS.free.dailyMessages} questions/day`, suffix: ' burst cap' },
      {
        prefix: 'Up to ',
        emphasis: `${PLAN_LIMITS.free.maxDocuments} source documents`,
        suffix: ' (',
        secondaryEmphasis: `${PLAN_LIMITS.free.maxFileSizeMB}MB`,
        trailing: ' each)',
      },
      { emphasis: `${PLAN_LIMITS.free.maxChunks} searchable vector chunks` },
      { emphasis: 'English, Hindi & Marathi', suffix: ' processing' },
      { emphasis: `${PLAN_LIMITS.free.testMessagesPerHour} sandbox test chats`, suffix: ' / hour' },
    ],
    compactFeatures: [
      { emphasis: `${PLAN_LIMITS.free.monthlyMessages}`, suffix: ` messages/month · ${PLAN_LIMITS.free.dailyMessages}/day` },
      { emphasis: `${PLAN_LIMITS.free.maxDocuments} docs`, suffix: ` (${PLAN_LIMITS.free.maxFileSizeMB}MB max) · ${PLAN_LIMITS.free.maxChunks} chunks` },
      { emphasis: `${PLAN_LIMITS.free.testMessagesPerHour}`, suffix: ' sandbox test chats/hr' },
    ],
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    billingLabel: 'MONTHLY',
    floatingBadge: 'MOST POPULAR',
    description: 'For growing websites needing flexible monthly billing.',
    periodLabel: '/ month',
    subNote: 'Billed monthly · Cancel anytime',
    defaultPrice: '₹999',
    features: [
      { emphasis: `${PLAN_LIMITS.pro.monthlyMessages.toLocaleString('en-IN')} AI answers`, suffix: ' every month' },
      { emphasis: `${PLAN_LIMITS.pro.dailyMessages.toLocaleString('en-IN')} questions/day`, suffix: ' burst protection' },
      {
        prefix: 'Up to ',
        emphasis: `${PLAN_LIMITS.pro.maxDocuments} knowledge documents`,
        suffix: ' (',
        secondaryEmphasis: `${PLAN_LIMITS.pro.maxFileSizeMB}MB`,
        trailing: ' each)',
      },
      { emphasis: `${PLAN_LIMITS.pro.maxChunks.toLocaleString('en-IN')} searchable vector chunks` },
      { suffix: 'Strict origin domain security locking' },
      { emphasis: `${PLAN_LIMITS.pro.testMessagesPerHour} sandbox test chats`, suffix: ' / hour' },
    ],
    compactFeatures: [
      {
        emphasis: PLAN_LIMITS.pro.monthlyMessages.toLocaleString('en-IN'),
        suffix: ` messages/month · ${PLAN_LIMITS.pro.dailyMessages}/day`,
      },
      {
        emphasis: `${PLAN_LIMITS.pro.maxDocuments} docs`,
        suffix: ` (${PLAN_LIMITS.pro.maxFileSizeMB}MB max) · ${PLAN_LIMITS.pro.maxChunks.toLocaleString('en-IN')} chunks`,
      },
      { emphasis: `${PLAN_LIMITS.pro.testMessagesPerHour}`, suffix: ' sandbox test chats/hr' },
    ],
  },
  premium: {
    id: 'premium',
    name: 'Business',
    billingLabel: 'ANNUAL · SAVE 25%',
    floatingBadge: null,
    description: 'For high-traffic support teams needing higher limits and annual savings.',
    periodLabel: '/ year',
    subNote: '₹750/month equivalent · Save ₹2,989/year',
    defaultPrice: '₹8,999',
    features: [
      {
        emphasis: `${PLAN_LIMITS.premium.monthlyMessages.toLocaleString('en-IN')} AI answers`,
        suffix: ' every month (2× Pro)',
      },
      {
        emphasis: `${PLAN_LIMITS.premium.dailyMessages.toLocaleString('en-IN')} questions/day`,
        suffix: ' burst protection',
      },
      {
        prefix: 'Up to ',
        emphasis: `${PLAN_LIMITS.premium.maxDocuments} knowledge documents`,
        suffix: ' (',
        secondaryEmphasis: `${PLAN_LIMITS.premium.maxFileSizeMB}MB`,
        trailing: ' each)',
      },
      { emphasis: `${PLAN_LIMITS.premium.maxChunks.toLocaleString('en-IN')} searchable vector chunks` },
      { emphasis: `${PLAN_LIMITS.premium.testMessagesPerHour} sandbox test chats`, suffix: ' / hour (2.5× Pro)' },
      { suffix: 'All Pro security & citation privacy controls' },
    ],
    compactFeatures: [
      {
        emphasis: PLAN_LIMITS.premium.monthlyMessages.toLocaleString('en-IN'),
        suffix: ` msgs/mo · ${PLAN_LIMITS.premium.dailyMessages.toLocaleString('en-IN')}/day`,
      },
      {
        emphasis: `${PLAN_LIMITS.premium.maxDocuments} docs`,
        suffix: ` (${PLAN_LIMITS.premium.maxFileSizeMB}MB max) · ${PLAN_LIMITS.premium.maxChunks.toLocaleString('en-IN')} chunks`,
      },
      { emphasis: `${PLAN_LIMITS.premium.testMessagesPerHour} sandbox tests/hr`, suffix: ' (2.5× Pro)' },
    ],
  },
} as const;

export const FAQ_LIMITS = {
  maxTitleLength: 200,
  minTextLength: 10,
  maxTextLength: 10000, // 10,000 characters (~1,500-2,500 words / ~2,000 tokens)
} as const;

export const EMBEDDING_CONFIG = {
  model: 'gemini-embedding-001',
  dimensions: 768,
  batchSize: 8,
  interBatchDelayMs: 1500,
} as const;

export const CHAT_CONFIG = {
  model: 'gemini-3.1-flash-lite',
  fallbackModels: ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest'],
  unansweredFallbackMessage:
    'I do not have enough information in the knowledge base to answer this question. Please reach out to customer support for further assistance.',
} as const;

export const INGESTION_LIMITS = {
  maxChunksPerMinutePerWorkspace: 15, // Raised from 10 to 15 so max-length 10k-char Marathi/Hindi entries (11-12 chunks) always fit
  maxAttemptsPerHourPerWorkspace: 10,
  globalTpmBudget: 30000,
  globalTpmThresholdPercent: 0.6, // 18,000 tokens (60% of 30,000)
  lockDurationMs: 5 * 60 * 1000, // 5 minutes
  processingTimeoutMs: 5 * 60 * 1000, // 5 minutes timeout (matching lockDurationMs)
} as const;

export const RETRIEVAL_CONFIG = {
  vectorIndexName: 'vector_index',
  dimensions: 768,
  numCandidates: 40,
  limit: 6,
  similarityThreshold: 0.80, // Calibrated on Atlas vectorSearchScore scale (1 + cosine)/2: 100% injection & off-topic block
} as const;

export const TEST_CHAT_LIMITS = {
  maxMessagesPerHourPerWorkspace: 20, // 20 test chats per hour for workspace owner
  globalDailyTestChatBudget: 100, // Prevents test chats from burning the shared 500 RPD
  maxQueryLength: 500, // Query character cap
} as const;
