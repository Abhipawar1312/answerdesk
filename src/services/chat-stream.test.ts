import { describe, it, expect, vi, beforeEach } from 'vitest';
import { APICallError } from 'ai';
import * as aiModule from 'ai';
import { streamChatWithFallback } from './chat-stream';

vi.mock('ai', async (importOriginal) => {
  const actual = await importOriginal<typeof import('ai')>();
  return {
    ...actual,
    streamText: vi.fn(),
  };
});

vi.mock('@/services/embedding-service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/embedding-service')>();
  return {
    ...actual,
    googleAI: vi.fn((modelId: string) => ({ modelId })),
  };
});

describe('Chat Stream Failover Service (streamChatWithFallback)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('captures AI SDK v7 fullStream/onError 503 failure even when textStream would close empty and fails over to gemini-3.5-flash-lite', async () => {
    const err503 = new APICallError({
      message: 'This model is currently experiencing high demand.',
      url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:streamGenerateContent?alt=sse',
      requestBodyValues: {},
      statusCode: 503,
      isRetryable: true,
    });

    vi.mocked(aiModule.streamText)
      .mockImplementationOnce((opts) => {
        opts.onError?.({ error: err503 });
        return {
          textStream: (async function* () {})(),
          fullStream: (async function* () {
            yield { type: 'start-step' };
            yield { type: 'error', error: err503 };
          })(),
        } as unknown as ReturnType<typeof aiModule.streamText>;
      })
      .mockImplementationOnce(() => ({
        textStream: (async function* () {
          yield 'Recovered answer.';
        })(),
        fullStream: (async function* () {
          yield { type: 'text-delta', text: 'Recovered answer.' };
          yield { type: 'finish' };
        })(),
      } as unknown as ReturnType<typeof aiModule.streamText>));

    const emitted: string[] = [];
    const res = await streamChatWithFallback({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      step: 'test-failover',
      onDelta: (d) => emitted.push(d),
    });

    expect(res).toEqual({
      ok: true,
      text: 'Recovered answer.',
      modelUsed: 'gemini-3.5-flash-lite',
    });
    expect(emitted.join('')).toBe('Recovered answer.');
    expect(aiModule.streamText).toHaveBeenCalledTimes(2);
  });

  it('captures onError when textStream-only stream closes empty without throwing', async () => {
    const err503 = new APICallError({
      message: 'Overloaded',
      url: 'https://generativelanguage.googleapis.com',
      requestBodyValues: {},
      statusCode: 503,
      isRetryable: true,
    });

    vi.mocked(aiModule.streamText)
      .mockImplementationOnce((opts) => {
        opts.onError?.({ error: err503 });
        return {
          textStream: (async function* () {})(),
        } as unknown as ReturnType<typeof aiModule.streamText>;
      })
      .mockImplementationOnce(() => ({
        textStream: (async function* () {
          yield 'Fallback via onError.';
        })(),
      } as unknown as ReturnType<typeof aiModule.streamText>));

    const emitted: string[] = [];
    const res = await streamChatWithFallback({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      step: 'test-onerror',
      onDelta: (d) => emitted.push(d),
    });

    expect(res).toEqual({
      ok: true,
      text: 'Fallback via onError.',
      modelUsed: 'gemini-3.5-flash-lite',
    });
    expect(emitted.join('')).toBe('Fallback via onError.');
  });

  it('does not switch models if failure happens after partial text was already emitted', async () => {
    const netErr = new TypeError('fetch failed');

    vi.mocked(aiModule.streamText).mockImplementationOnce((opts) => {
      return {
        textStream: (async function* () {})(),
        fullStream: (async function* () {
          yield { type: 'text-delta', text: 'Partial answer ' };
          opts.onError?.({ error: netErr });
          yield { type: 'error', error: netErr };
        })(),
      } as unknown as ReturnType<typeof aiModule.streamText>;
    });

    const emitted: string[] = [];
    const res = await streamChatWithFallback({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      step: 'test-midstream',
      onDelta: (d) => emitted.push(d),
    });

    expect(res.ok).toBe(false);
    expect(emitted).toEqual(['Partial answer ']);
    expect(aiModule.streamText).toHaveBeenCalledTimes(1);
  });
});
