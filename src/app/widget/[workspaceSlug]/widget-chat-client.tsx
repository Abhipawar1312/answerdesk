'use client';

import { useState, useRef, useEffect, useSyncExternalStore } from 'react';
import { Send, X, Minus, ExternalLink, Bot, User, RotateCcw } from 'lucide-react';
import { cleanAnswerText } from '@/services/citation-resolver';
import {
  DEFAULT_WIDGET_THEME,
  getWidgetCssVariables,
  parseWidgetThemeMode,
  resolveWidgetTheme,
  type ResolvedThemeMode,
  type ResolvedWidgetTheme,
  type WidgetThemeMode,
} from '@/lib/widget-theme';
import './widget-theme.css';

interface Citation {
  documentId: string;
  sourceTitle: string;
  chunkIndex: number;
  textSnippet?: string;
}

interface MessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: Citation[];
  isStreaming?: boolean;
  isError?: boolean;
  retryPrompt?: string;
}

interface WidgetChatClientProps {
  workspaceName: string;
  workspaceSlug: string;
  initialVisitorId: string;
  initialHostOrigin?: string;
  hideSources?: boolean;
  initialTheme?: ResolvedWidgetTheme;
  initialThemeMode?: WidgetThemeMode;
}

function subscribeToSystemTheme(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const mediaQuery = window.matchMedia?.('(prefers-color-scheme: dark)');
  const onMediaChange = () => onStoreChange();
  mediaQuery?.addEventListener?.('change', onMediaChange);

  const observer = new MutationObserver(() => onStoreChange());
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'data-theme'],
  });

  return () => {
    mediaQuery?.removeEventListener?.('change', onMediaChange);
    observer.disconnect();
  };
}

function getSystemThemeSnapshot(): ResolvedThemeMode {
  if (typeof document !== 'undefined') {
    if (document.documentElement.classList.contains('dark')) return 'dark';
    if (document.documentElement.classList.contains('light')) return 'light';
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function getServerThemeSnapshot(): ResolvedThemeMode {
  return 'light';
}

export function WidgetChatClient({
  workspaceName,
  workspaceSlug,
  initialVisitorId,
  initialHostOrigin,
  hideSources = false,
  initialTheme = DEFAULT_WIDGET_THEME,
  initialThemeMode = 'auto',
}: WidgetChatClientProps) {
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedCitation, setSelectedCitation] = useState<Citation | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);

  const [themeConfig, setThemeConfig] = useState<ResolvedWidgetTheme>(initialTheme);
  const [themeMode, setThemeMode] = useState<WidgetThemeMode>(initialThemeMode);

  const systemMode = useSyncExternalStore(
    subscribeToSystemTheme,
    getSystemThemeSnapshot,
    getServerThemeSnapshot
  );
  const resolvedMode: ResolvedThemeMode = themeMode === 'auto' ? systemMode : themeMode;
  const cssVariables = getWidgetCssVariables(themeConfig, resolvedMode);

  const scrollRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const retryPromptRef = useRef<string>('');

  // Auto-scroll on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  // Listen for dynamic theme updates posted by the host embed loader
  useEffect(() => {
    let expectedHostOrigin: string | null = null;
    if (initialHostOrigin) {
      try {
        expectedHostOrigin = new URL(initialHostOrigin).origin;
      } catch {
        expectedHostOrigin = null;
      }
    }

    const onMessage = (event: MessageEvent) => {
      if (window.parent && event.source !== window.parent) return;
      if (
        expectedHostOrigin &&
        event.origin !== expectedHostOrigin &&
        event.origin !== window.location.origin
      ) {
        return;
      }

      const data = event.data;
      if (!data || typeof data !== 'object') return;

      if (data.type === 'answerdesk:set-theme-mode') {
        setThemeMode(parseWidgetThemeMode(data.mode));
        if (data.theme) {
          setThemeConfig(resolveWidgetTheme(data.theme));
        }
      } else if (data.type === 'answerdesk:set-theme' && data.theme) {
        setThemeConfig(resolveWidgetTheme(data.theme));
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [initialHostOrigin]);

  const handleClose = () => {
    window.parent?.postMessage('answerdesk:close', '*');
  };

  const handleMinimize = () => {
    window.parent?.postMessage({ type: 'answerdesk:minimize' }, '*');
  };

  const handleRetry = (e: React.MouseEvent<HTMLButtonElement>) => {
    const prompt = e.currentTarget.getAttribute('data-prompt');
    if (!prompt || isStreaming) return;
    retryPromptRef.current = prompt;
    formRef.current?.requestSubmit();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const promptToSend = retryPromptRef.current || input;
    retryPromptRef.current = '';
    const trimmed = promptToSend.trim();
    if (!trimmed || isStreaming) return;

    setInput('');
    setErrorMessage(null);

    const userMessage: MessageItem = {
      id: 'msg-' + Date.now(),
      role: 'user',
      content: trimmed,
    };

    const assistantPlaceholderId = 'asst-' + Date.now();
    const assistantPlaceholder: MessageItem = {
      id: assistantPlaceholderId,
      role: 'assistant',
      content: '',
      isStreaming: true,
      citations: [],
    };

    setMessages((prev) => [...prev, userMessage, assistantPlaceholder]);
    setIsStreaming(true);

    const markAssistantError = (errMsg?: string) => {
      const fallback = errMsg || 'Something went wrong. Please try again.';
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantPlaceholderId
            ? {
                ...msg,
                content: fallback,
                isStreaming: false,
                isError: true,
                retryPrompt: trimmed,
              }
            : msg
        )
      );
    };

    try {
      const response = await fetch('/api/chat/public', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceSlug,
          message: trimmed,
          visitorId: initialVisitorId,
          conversationId: conversationId || undefined,
          hostOrigin: initialHostOrigin || undefined,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        markAssistantError(typeof errorData?.error === 'string' ? errorData.error : undefined);
        return;
      }

      if (!response.body) {
        markAssistantError();
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let receivedAnyDelta = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmedLine = line.trim();
          if (!trimmedLine.startsWith('data: ')) continue;

          const dataStr = trimmedLine.slice(6);
          if (dataStr === '[DONE]') continue;

          try {
            const data = JSON.parse(dataStr);

            if (data.type === 'citations') {
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === assistantPlaceholderId
                    ? { ...msg, citations: data.citations || [] }
                    : msg
                )
              );
            } else if (data.type === 'delta') {
              receivedAnyDelta = true;
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === assistantPlaceholderId
                    ? { ...msg, content: msg.content + data.delta }
                    : msg
                )
              );
            } else if (data.type === 'done') {
              if (data.conversationId) {
                setConversationId(data.conversationId);
              }
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === assistantPlaceholderId ? { ...msg, isStreaming: false } : msg
                )
              );
            } else if (data.type === 'error') {
              markAssistantError(typeof data.error === 'string' ? data.error : undefined);
              return;
            }
          } catch {
            // Ignore partial SSE JSON parse failures
          }
        }
      }

      if (!receivedAnyDelta) {
        markAssistantError();
      }
    } catch {
      markAssistantError();
    } finally {
      setIsStreaming(false);
    }
  };

  return (
    <div
      data-ad-widget
      data-ad-mode={resolvedMode}
      style={cssVariables}
      className="flex flex-col h-full w-full overflow-hidden"
    >
      {/* Header */}
      <header
        className="px-4 py-3 shrink-0"
        style={{
          backgroundColor: 'var(--ad-surface)',
          borderBottom: '1px solid var(--ad-border)',
        }}
      >
        <div className="max-w-[760px] mx-auto w-full flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="relative w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0"
              style={{
                backgroundColor: 'var(--ad-accent-soft)',
                color: 'var(--ad-accent)',
                border: '1px solid var(--ad-accent-border)',
              }}
            >
              {workspaceName.charAt(0).toUpperCase()}
              <span
                className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full"
                style={{
                  backgroundColor: 'var(--ad-status-online)',
                  boxShadow: '0 0 0 2px var(--ad-surface)',
                }}
              />
            </div>
            <div className="min-w-0">
              <h1
                className="text-sm font-semibold tracking-tight leading-tight truncate"
                style={{ color: 'var(--ad-text)' }}
              >
                {workspaceName}
              </h1>
              <p
                className="text-[11px] flex items-center gap-1.5 font-medium mt-0.5"
                style={{ color: 'var(--ad-text-muted)' }}
              >
                <span className="inline-flex items-center gap-1">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${isStreaming ? 'animate-pulse' : ''}`}
                    style={{ backgroundColor: 'var(--ad-status-online)' }}
                  />
                  <span style={{ color: 'var(--ad-status-online)' }}>
                    {isStreaming ? 'Typing...' : 'Online'}
                  </span>
                </span>
                <span>&middot;</span>
                <span>AI Support</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleMinimize}
              aria-label="Minimize support chat"
              title="Minimize"
              className="ad-btn-ghost h-7 w-7 rounded-lg inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ad-accent)]"
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close support chat"
              title="Close"
              className="ad-btn-ghost h-7 w-7 rounded-lg inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ad-accent)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Messages Scroll Area */}
      <div
        ref={scrollRef}
        role="log"
        aria-live="polite"
        className="ad-widget-scroll flex-1 overflow-y-auto px-3.5 py-4 sm:px-4 text-sm min-h-0"
      >
        <div className="max-w-[760px] mx-auto w-full min-h-full flex flex-col space-y-3.5">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center flex-1 text-center px-4 space-y-3 py-8">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-xs"
                style={{
                  backgroundColor: 'var(--ad-accent-soft)',
                  border: '1px solid var(--ad-accent-border)',
                  color: 'var(--ad-accent)',
                }}
              >
                <Bot className="w-6 h-6" />
              </div>
              <div className="max-w-[270px]">
                <h2
                  className="text-sm font-semibold tracking-tight"
                  style={{ color: 'var(--ad-text)' }}
                >
                  How can we assist you?
                </h2>
                <p
                  className="text-xs mt-1.5 leading-relaxed"
                  style={{ color: 'var(--ad-text-muted)' }}
                >
                  Ask any question about our services, orders, or policies. Answers are grounded in official docs.
                </p>
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                } space-y-1`}
              >
                <div
                  className={`flex gap-2 max-w-[88%] sm:max-w-[85%] ${
                    msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'
                  }`}
                >
                  <div
                    className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 text-xs shadow-2xs"
                    style={
                      msg.role === 'user'
                        ? {
                            background: 'var(--ad-accent-gradient)',
                            color: 'var(--ad-accent-foreground)',
                          }
                        : {
                            backgroundColor: 'var(--ad-card)',
                            color: 'var(--ad-accent)',
                            border: '1px solid var(--ad-border)',
                          }
                    }
                  >
                    {msg.role === 'user' ? (
                      <User className="w-3.5 h-3.5" />
                    ) : (
                      <Bot className="w-3.5 h-3.5" />
                    )}
                  </div>

                  <div
                    className={`px-3.5 py-2.5 rounded-2xl text-[13px] leading-relaxed shadow-xs break-words ${
                      msg.role === 'user' ? 'rounded-tr-xs' : 'rounded-tl-xs'
                    }`}
                    style={
                      msg.role === 'user'
                        ? {
                            background: 'var(--ad-user-bubble)',
                            color: 'var(--ad-user-text)',
                          }
                        : msg.isError
                        ? {
                            backgroundColor: 'var(--ad-error-bg)',
                            color: 'var(--ad-error-text)',
                            border: '1px solid var(--ad-error-border)',
                          }
                        : {
                            backgroundColor: 'var(--ad-card)',
                            color: 'var(--ad-text)',
                            border: '1px solid var(--ad-border)',
                          }
                    }
                  >
                    {(msg.role === 'assistant'
                      ? cleanAnswerText(msg.content) ||
                        (msg.isError ? 'Something went wrong. Please try again.' : '')
                      : msg.content) ||
                      (msg.isStreaming && (
                        <span
                          className="inline-flex items-center gap-1 py-1 px-0.5"
                          aria-label="Assistant is typing"
                        >
                          <span className="ad-typing-dot" />
                          <span className="ad-typing-dot" />
                          <span className="ad-typing-dot" />
                        </span>
                      ))}

                    {msg.isError && (
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={handleRetry}
                          data-prompt={msg.retryPrompt}
                          disabled={isStreaming}
                          className="ad-btn-surface inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium disabled:opacity-50 shadow-2xs"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Retry</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Citations block for assistant responses */}
                {!hideSources && msg.citations && msg.citations.length > 0 && (
                  <div className="flex flex-col gap-1 mt-1 pl-8 max-w-[85%]">
                    <span
                      className="text-[10px] font-medium"
                      style={{ color: 'var(--ad-text-muted)' }}
                    >
                      Sources
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {msg.citations.slice(0, 3).map((cite, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            if (cite.textSnippet) {
                              setSelectedCitation(selectedCitation === cite ? null : cite);
                            }
                          }}
                          className="ad-btn-surface inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] shadow-2xs"
                          title={cite.textSnippet || cite.sourceTitle}
                        >
                          <ExternalLink className="w-2.5 h-2.5" style={{ color: 'var(--ad-accent)' }} />
                          <span className="truncate max-w-[140px] font-medium">
                            {cite.sourceTitle}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))
          )}

          {/* Selected citation drawer / modal snippet preview */}
          {selectedCitation && (
            <div
              className="p-2.5 rounded-xl text-xs shadow-xs"
              style={{
                backgroundColor: 'var(--ad-surface)',
                color: 'var(--ad-text)',
                border: '1px solid var(--ad-border)',
              }}
            >
              <div
                className="flex items-center justify-between font-semibold pb-1.5 mb-1.5"
                style={{ borderBottom: '1px solid var(--ad-border-subtle)' }}
              >
                <span className="truncate">{selectedCitation.sourceTitle}</span>
                <button
                  type="button"
                  onClick={() => setSelectedCitation(null)}
                  className="text-[10px] hover:underline"
                  style={{ color: 'var(--ad-text-muted)' }}
                >
                  Close
                </button>
              </div>
              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--ad-text-muted)' }}>
                {selectedCitation.textSnippet || 'No preview available.'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Error Notice */}
      {errorMessage && (
        <div
          className="px-4 py-1.5 text-[11px] text-center shrink-0"
          style={{
            backgroundColor: 'var(--ad-error-bg)',
            color: 'var(--ad-error-text)',
            borderTop: '1px solid var(--ad-error-border)',
          }}
        >
          <div className="max-w-[760px] mx-auto w-full">{errorMessage}</div>
        </div>
      )}

      {/* Input Footer */}
      <footer
        className="px-3.5 pt-3 pb-2.5 shrink-0"
        style={{
          backgroundColor: 'var(--ad-surface)',
          borderTop: '1px solid var(--ad-border)',
        }}
      >
        <div className="max-w-[760px] mx-auto w-full">
          <form ref={formRef} onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setInput(e.target.value)}
              placeholder="Ask a question..."
              disabled={isStreaming}
              aria-label="Ask a question"
              className="flex-1 h-9 px-3 rounded-xl text-[13px] transition-colors focus-visible:outline-none focus-visible:border-[var(--ad-accent)] focus-visible:ring-2 focus-visible:ring-[var(--ad-accent-soft)] disabled:cursor-not-allowed disabled:opacity-50 placeholder:text-[var(--ad-text-muted)]"
              style={{
                backgroundColor: 'var(--ad-input-bg)',
                border: '1px solid var(--ad-input-border)',
                color: 'var(--ad-text)',
              }}
            />
            <button
              type="submit"
              disabled={isStreaming || !input.trim()}
              aria-label="Send message"
              className="h-9 w-9 shrink-0 rounded-xl inline-flex items-center justify-center transition-all shadow-xs hover:brightness-105 active:scale-95 disabled:opacity-45 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ad-accent)]"
              style={{
                background: 'var(--ad-accent-gradient)',
                color: 'var(--ad-accent-foreground)',
              }}
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
          <div
            className="flex justify-between items-center text-[10px] mt-2 px-0.5"
            style={{ color: 'var(--ad-text-muted)' }}
          >
            <span className="flex items-center gap-1.5">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: 'var(--ad-status-online)' }}
              />
              <span>
                Powered by{' '}
                <strong className="font-semibold opacity-90" style={{ color: 'var(--ad-text)' }}>
                  AnswerDesk
                </strong>
              </span>
            </span>
            <span className="font-mono text-[9px] uppercase tracking-wider opacity-75">
              Support Assistant
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
