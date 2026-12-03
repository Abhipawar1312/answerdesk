import 'server-only';
import { streamText } from 'ai';
import { CHAT_CONFIG } from '@/lib/constants';
import { classifyAIError, googleAI } from '@/services/embedding-service';

export interface StreamChatWithFallbackOptions {
  systemPrompt: string;
  userPrompt: string;
  step: string;
  maxOutputTokens?: number;
  onDelta: (delta: string) => void;
}

export type StreamChatWithFallbackResult =
  | { ok: true; text: string; modelUsed: string }
  | { ok: false; error: string };

/**
 * Streams a chat completion across CHAT_CONFIG.model and its Flash-Lite fallback models.
 * Captures stream errors via both fullStream and onError (since AI SDK v7 textStream silently drops error parts)
 * and fails over immediately when Google returns 503/429/404 before any token is emitted.
 */
export async function streamChatWithFallback(
  options: StreamChatWithFallbackOptions
): Promise<StreamChatWithFallbackResult> {
  const { systemPrompt, userPrompt, step, maxOutputTokens = 500, onDelta } = options;
  const candidateModels = Array.from(new Set([CHAT_CONFIG.model, ...CHAT_CONFIG.fallbackModels]));

  let usedFinalRetry = false;
  let index = 0;

  while (index < candidateModels.length) {
    const modelId = candidateModels[index];
    let fullText = '';
    let capturedError: unknown = undefined;

    try {
      const result = streamText({
        model: googleAI(modelId),
        system: systemPrompt,
        prompt: userPrompt,
        maxOutputTokens,
        // Disable SDK retries so overloaded models (e.g. 503) fail over fast instead of waiting ~12s
        maxRetries: 0,
        onError: ({ error }) => {
          if (capturedError === undefined) {
            capturedError = error;
          }
        },
      });

      const maybeFullStream = (result as { fullStream?: AsyncIterable<{ type: string; text?: string; error?: unknown }> })
        .fullStream;

      if (maybeFullStream) {
        for await (const part of maybeFullStream) {
          if (part.type === 'text-delta' && part.text) {
            fullText += part.text;
            onDelta(part.text);
          } else if (part.type === 'error') {
            throw part.error ?? new Error('Upstream stream error');
          }
        }
      } else {
        for await (const delta of result.textStream) {
          if (!delta) continue;
          fullText += delta;
          onDelta(delta);
        }
      }

      if (capturedError !== undefined) {
        throw capturedError;
      }

      return { ok: true, text: fullText, modelUsed: modelId };
    } catch (err: unknown) {
      const rootErr = capturedError !== undefined ? capturedError : err;
      const classified = classifyAIError(rootErr, step);
      const canFailover =
        fullText.length === 0 && (classified.isRateLimit || classified.isModelNotFound);

      if (!canFailover) {
        return { ok: false, error: classified.friendlyMessage };
      }

      if (index + 1 < candidateModels.length) {
        console.warn(
          `[AI Chat Fallback]: step=${step}, model=${modelId}, nextModel=${candidateModels[index + 1]}`
        );
        index++;
        await new Promise((resolve) => setTimeout(resolve, 150));
        continue;
      }

      if (!usedFinalRetry && classified.isRateLimit) {
        usedFinalRetry = true;
        await new Promise((resolve) => setTimeout(resolve, 350));
        continue;
      }

      return { ok: false, error: classified.friendlyMessage };
    }
  }

  return { ok: false, error: 'The assistant is temporarily unavailable. Please try again shortly.' };
}
