// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { WidgetChatClient } from './widget-chat-client';
import { resolveWidgetTheme } from '@/lib/widget-theme';

describe('WidgetChatClient UI, Controls & Theme Sync', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.matchMedia = vi.fn().mockReturnValue({
      matches: false,
      media: '(prefers-color-scheme: dark)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }) as unknown as typeof window.matchMedia;
  });

  afterEach(() => {
    cleanup();
  });

  it('renders header, empty state, subtle AnswerDesk branding, and minimize/close controls', () => {
    const theme = resolveWidgetTheme({
      preset: 'slate',
      dark: { bg: '#0f172a', accent: '#f97316' },
      light: { bg: '#f8fafc', accent: '#f97316' },
    });

    const { container } = render(
      <WidgetChatClient
        workspaceName="QuickBite Support"
        workspaceSlug="quickbite"
        initialVisitorId="vis_test123"
        initialHostOrigin="http://localhost:5173"
        initialTheme={theme}
        initialThemeMode="dark"
      />
    );

    const root = container.querySelector('[data-ad-widget]') as HTMLElement;
    expect(root).toBeInTheDocument();
    expect(root).toHaveAttribute('data-ad-mode', 'dark');
    expect(root.style.getPropertyValue('--ad-bg')).toBe('#0f172a');
    expect(root.style.getPropertyValue('--ad-accent')).toBe('#f97316');

    expect(screen.getByText('QuickBite Support')).toBeInTheDocument();
    expect(screen.getByText('How can we assist you?')).toBeInTheDocument();
    expect(screen.getByText('AnswerDesk')).toBeInTheDocument();
    expect(screen.getByLabelText('Minimize support chat')).toBeInTheDocument();
    expect(screen.getByLabelText('Close support chat')).toBeInTheDocument();
  });

  it('posts close and minimize events to parent host window', () => {
    const postMessageSpy = vi.fn();
    Object.defineProperty(window, 'parent', {
      value: { postMessage: postMessageSpy },
      configurable: true,
    });

    render(
      <WidgetChatClient
        workspaceName="Acme Help"
        workspaceSlug="acme"
        initialVisitorId="vis_test123"
      />
    );

    fireEvent.click(screen.getByLabelText('Minimize support chat'));
    expect(postMessageSpy).toHaveBeenCalledWith({ type: 'answerdesk:minimize' }, '*');

    fireEvent.click(screen.getByLabelText('Close support chat'));
    expect(postMessageSpy).toHaveBeenCalledWith('answerdesk:close', '*');
  });

  it('switches dark and light theme modes dynamically without losing chat messages', async () => {
    const encoder = new TextEncoder();
    const sseStream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"type":"citations","citations":[]}\n\n'));
        controller.enqueue(encoder.encode('data: {"type":"delta","delta":"Orders arrive in 30 mins."}\n\n'));
        controller.enqueue(
          encoder.encode('data: {"type":"done","conversationId":"conv_123","isUnanswered":false}\n\n')
        );
        controller.close();
      },
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(sseStream, { status: 200 }))
    );

    const hostTheme = resolveWidgetTheme({
      preset: 'slate',
      dark: { bg: '#0f172a', accent: '#f97316' },
      light: { bg: '#f8fafc', accent: '#f97316' },
    });

    const { container } = render(
      <WidgetChatClient
        workspaceName="QuickBite Support"
        workspaceSlug="quickbite"
        initialVisitorId="vis_test123"
        initialHostOrigin="http://localhost:5173"
        initialTheme={hostTheme}
        initialThemeMode="dark"
      />
    );

    const input = screen.getByLabelText('Ask a question');
    fireEvent.change(input, { target: { value: 'How fast is delivery?' } });
    fireEvent.submit(input.closest('form')!);

    await waitFor(() => {
      expect(screen.getByText('Orders arrive in 30 mins.')).toBeInTheDocument();
    });

    // Switch host mode from dark -> light via postMessage from parent
    fireEvent(
      window,
      new MessageEvent('message', {
        origin: 'http://localhost:5173',
        source: window.parent,
        data: { type: 'answerdesk:set-theme-mode', mode: 'light' },
      })
    );

    await waitFor(() => {
      const root = container.querySelector('[data-ad-widget]') as HTMLElement;
      expect(root).toHaveAttribute('data-ad-mode', 'light');
      expect(root.style.getPropertyValue('--ad-bg')).toBe('#f8fafc');
    });

    // Conversation messages remain intact after theme switch
    expect(screen.getByText('How fast is delivery?')).toBeInTheDocument();
    expect(screen.getByText('Orders arrive in 30 mins.')).toBeInTheDocument();
  });
});
