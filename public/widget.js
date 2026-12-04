(function () {
  'use strict';

  // Find the executing script tag to extract workspace slug and optional theme config
  var currentScript =
    document.currentScript ||
    (function () {
      var byId = document.getElementById('answerdesk-widget-script');
      if (byId) return byId;
      var scripts = document.getElementsByTagName('script');
      return scripts[scripts.length - 1];
    })();

  if (!currentScript) return;

  var workspaceSlug = currentScript.getAttribute('data-workspace');
  if (!workspaceSlug) {
    console.error('[AnswerDesk] Missing data-workspace attribute on script tag.');
    return;
  }

  // Prevent duplicate widget initialization
  if (document.getElementById('answerdesk-widget-container')) {
    return;
  }

  // Derive host origin from script src (e.g. https://answerdesk.app or http://localhost:3000)
  var scriptUrl = new URL(currentScript.src, window.location.href);
  var appHost = scriptUrl.origin;

  // Retrieve or create persistent visitor ID in localStorage
  var storageKey = 'answerdesk_visitor_id';
  var visitorId;
  try {
    visitorId = localStorage.getItem(storageKey);
    if (!visitorId) {
      visitorId = 'vis_' + Math.random().toString(36).substring(2, 15) + Date.now().toString(36);
      localStorage.setItem(storageKey, visitorId);
    }
  } catch {
    visitorId = 'vis_' + Math.random().toString(36).substring(2, 15);
  }

  // --- Safe CSS token helpers ---
  var UNSAFE_CSS = /url\s*\(|expression\s*\(|javascript:|data:|[;{}\\<>]/i;
  var SAFE_COLOR = /^(#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?|oklch)\([^;{}<>]+\)|linear-gradient\([^;{}<>]+\))$/;
  var SAFE_BORDER = /^(?:none|\d+(?:\.\d+)?px\s+(?:solid|dashed)\s+(?:#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?|oklch)\([^;{}<>]+\)))$/;
  var SAFE_SHADOW = /^(?:none|[0-9a-zA-Z.,()\s#-]+)$/;
  var SAFE_LENGTH = /^\d+(?:\.\d+)?(?:px|rem|em|%)$/;

  function safeColor(v) {
    if (typeof v !== 'string') return '';
    var s = v.trim();
    if (!s || s.length > 160 || UNSAFE_CSS.test(s) || !SAFE_COLOR.test(s)) return '';
    return s;
  }

  function safeBorder(v) {
    if (typeof v !== 'string') return '';
    var s = v.trim();
    if (!s || s.length > 120 || UNSAFE_CSS.test(s) || !SAFE_BORDER.test(s)) return '';
    return s;
  }

  function safeShadow(v) {
    if (typeof v !== 'string') return '';
    var s = v.trim();
    if (!s || s.length > 220 || UNSAFE_CSS.test(s) || !SAFE_SHADOW.test(s)) return '';
    return s;
  }

  function safeLength(v) {
    if (typeof v !== 'string') return '';
    var s = v.trim();
    return SAFE_LENGTH.test(s) ? s : '';
  }

  function parseRawTheme(rawAttr) {
    if (!rawAttr) return null;
    var trimmed = rawAttr.trim();
    if (trimmed === 'default' || trimmed === 'slate') {
      return { preset: trimmed };
    }
    try {
      var parsed = JSON.parse(trimmed);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }

  function detectHostDarkMode() {
    var root = document.documentElement;
    if (root.classList.contains('dark')) return 'dark';
    if (root.classList.contains('light')) return 'light';
    var dataTheme = root.getAttribute('data-theme');
    if (dataTheme === 'dark' || dataTheme === 'light') return dataTheme;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  }

  var configuredMode = currentScript.getAttribute('data-theme-mode') || 'auto';
  if (configuredMode !== 'light' && configuredMode !== 'dark' && configuredMode !== 'auto') {
    configuredMode = 'auto';
  }

  var themeConfig = parseRawTheme(currentScript.getAttribute('data-theme'));
  var accentAttr = safeColor(currentScript.getAttribute('data-accent'));
  if (accentAttr) {
    themeConfig = themeConfig || {};
    themeConfig.light = Object.assign({ accent: accentAttr, userBubble: accentAttr, accentGradient: accentAttr }, themeConfig.light);
    themeConfig.dark = Object.assign({ accent: accentAttr, userBubble: accentAttr, accentGradient: accentAttr }, themeConfig.dark);
  }

  function getResolvedMode() {
    if (configuredMode === 'light' || configuredMode === 'dark') return configuredMode;
    return detectHostDarkMode();
  }

  // Extract lightweight iframe-safe subset for URL query & widget styling
  function serializeThemeForUrl(cfg) {
    if (!cfg) return '';
    if (typeof cfg === 'string') return cfg;
    try {
      return JSON.stringify({
        preset: cfg.preset,
        radius: cfg.radius,
        fontFamily: cfg.fontFamily,
        light: cfg.light,
        dark: cfg.dark,
      });
    } catch {
      return '';
    }
  }

  function buildDefaultsForMode(mode) {
    if (mode === 'dark') {
      return {
        bg: '#09090b',
        launcherBg: '#fafafa',
        launcherText: '#18181b',
        launcherBorder: '1px solid rgba(255, 255, 255, 0.16)',
        launcherShadow: '0 8px 24px rgba(0, 0, 0, 0.45)',
        frameBorder: '1px solid #27272a',
        frameShadow: '0 20px 48px rgba(0, 0, 0, 0.55)',
      };
    }
    return {
      bg: '#ffffff',
      launcherBg: '#18181b',
      launcherText: '#ffffff',
      launcherBorder: '1px solid rgba(255, 255, 255, 0.12)',
      launcherShadow: '0 8px 24px rgba(0, 0, 0, 0.22)',
      frameBorder: '1px solid #e4e4e7',
      frameShadow: '0 18px 42px rgba(15, 23, 42, 0.16)',
    };
  }

  function resolveHostTokens(mode) {
    var d = buildDefaultsForMode(mode);
    if (!themeConfig) return d;

    var palette = (mode === 'dark' ? themeConfig.dark : themeConfig.light) || {};
    var hostSection = (themeConfig.host && (mode === 'dark' ? themeConfig.host.dark : themeConfig.host.light)) || {};

    var accent = safeColor(palette.accentGradient) || safeColor(palette.accent);
    var bg = safeColor(palette.bg);
    var borderColor = safeColor(palette.border);

    return {
      bg: bg || d.bg,
      launcherBg: safeColor(hostSection.launcherBg) || accent || d.launcherBg,
      launcherText: safeColor(hostSection.launcherText) || safeColor(palette.accentForeground) || d.launcherText,
      launcherBorder: safeBorder(hostSection.launcherBorder) || d.launcherBorder,
      launcherShadow: safeShadow(hostSection.launcherShadow) || d.launcherShadow,
      launcherRadius: safeLength(themeConfig.launcherRadius) || '50%',
      dotColor: safeColor(hostSection.dotColor) || safeColor(palette.statusOnline) || '#10b981',
      frameBorder:
        safeBorder(hostSection.frameBorder) ||
        (borderColor && borderColor.indexOf('linear-gradient') === -1 ? '1px solid ' + borderColor : d.frameBorder),
      frameShadow: safeShadow(hostSection.frameShadow) || d.frameShadow,
      frameRadius: safeLength(themeConfig.radius) || '16px',
    };
  }

  // Inject clean scoped responsive styles for host page container/iframe/launcher
  var styleId = 'answerdesk-widget-styles';
  var styleEl = document.getElementById(styleId);
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = styleId;
    styleEl.textContent = [
      '#answerdesk-widget-container {',
      '  position: fixed;',
      '  bottom: max(20px, env(safe-area-inset-bottom));',
      '  right: 20px;',
      '  z-index: 2147483647;',
      '  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;',
      '}',
      '#answerdesk-launcher-btn {',
      '  position: relative;',
      '  width: 54px;',
      '  height: 54px;',
      '  cursor: pointer;',
      '  display: flex;',
      '  align-items: center;',
      '  justify-content: center;',
      '  outline: none;',
      '  padding: 0;',
      '  transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.2s ease, opacity 0.2s ease;',
      '}',
      '#answerdesk-launcher-btn:hover {',
      '  transform: translateY(-2px) scale(1.04);',
      '}',
      '#answerdesk-launcher-btn:active {',
      '  transform: scale(0.96);',
      '}',
      '#answerdesk-launcher-btn:focus-visible {',
      '  outline: 2px solid currentColor;',
      '  outline-offset: 2px;',
      '}',
      '#answerdesk-minimized-dot {',
      '  position: absolute;',
      '  top: -1px;',
      '  right: -1px;',
      '  width: 12px;',
      '  height: 12px;',
      '  border-radius: 9999px;',
      '  border: 2px solid #ffffff;',
      '  display: none;',
      '  pointer-events: none;',
      '}',
      '#answerdesk-chat-iframe {',
      '  position: absolute;',
      '  bottom: 68px;',
      '  right: 0;',
      '  width: 380px;',
      '  height: 552px;',
      '  max-width: calc(100vw - 32px);',
      '  max-height: calc(100dvh - 104px);',
      '  overflow: hidden;',
      '  display: none;',
      '  opacity: 0;',
      '  transform: translateY(10px) scale(0.97);',
      '  transform-origin: bottom right;',
      '  transition: opacity 0.2s ease, transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);',
      '}',
      '#answerdesk-chat-iframe.ad-open {',
      '  opacity: 1;',
      '  transform: translateY(0) scale(1);',
      '}',
      '@media (max-width: 1024px) {',
      '  #answerdesk-chat-iframe {',
      '    width: 360px;',
      '    height: 500px;',
      '    max-height: calc(100dvh - 96px);',
      '  }',
      '}',
      '@media (max-width: 640px) {',
      '  #answerdesk-widget-container {',
      '    bottom: max(12px, env(safe-area-inset-bottom));',
      '    right: 12px;',
      '  }',
      '  #answerdesk-launcher-btn {',
      '    width: 48px;',
      '    height: 48px;',
      '  }',
      '  #answerdesk-chat-iframe {',
      '    bottom: 60px;',
      '    right: 0;',
      '    width: calc(100vw - 24px);',
      '    max-width: 400px;',
      '    height: min(74dvh, 510px);',
      '    max-height: calc(100dvh - 84px);',
      '  }',
      '}',
      '@media (prefers-reduced-motion: reduce) {',
      '  #answerdesk-launcher-btn, #answerdesk-chat-iframe {',
      '    transition: none !important;',
      '  }',
      '}',
    ].join('\n');
    document.head.appendChild(styleEl);
  }

  // Container
  var container = document.createElement('div');
  container.id = 'answerdesk-widget-container';

  // Launcher Button
  var button = document.createElement('button');
  button.id = 'answerdesk-launcher-btn';
  button.type = 'button';
  button.setAttribute('aria-label', 'Open support chat');
  button.setAttribute('aria-expanded', 'false');

  var minimizedDot = document.createElement('span');
  minimizedDot.id = 'answerdesk-minimized-dot';

  var chatIconSvg =
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>' +
    '</svg>';

  var closeIconSvg =
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<line x1="18" y1="6" x2="6" y2="18"></line>' +
    '<line x1="6" y1="6" x2="18" y2="18"></line>' +
    '</svg>';

  button.innerHTML = chatIconSvg;
  button.appendChild(minimizedDot);

  // Iframe
  var iframe = document.createElement('iframe');
  iframe.id = 'answerdesk-chat-iframe';
  var hostOrigin = window.location.origin;
  var initialMode = getResolvedMode();
  var serializedTheme = serializeThemeForUrl(themeConfig);

  var srcUrl =
    appHost +
    '/widget/' +
    encodeURIComponent(workspaceSlug) +
    '?visitorId=' +
    encodeURIComponent(visitorId) +
    '&hostOrigin=' +
    encodeURIComponent(hostOrigin) +
    '&themeMode=' +
    encodeURIComponent(initialMode);

  if (serializedTheme) {
    srcUrl += '&theme=' + encodeURIComponent(serializedTheme);
  }

  iframe.src = srcUrl;
  iframe.title = 'Support Chat';

  function applyHostThemeStyles() {
    var mode = getResolvedMode();
    var tokens = resolveHostTokens(mode);

    button.style.background = tokens.launcherBg;
    button.style.color = tokens.launcherText;
    button.style.border = tokens.launcherBorder;
    button.style.boxShadow = tokens.launcherShadow;
    button.style.borderRadius = tokens.launcherRadius;

    minimizedDot.style.backgroundColor = tokens.dotColor;
    minimizedDot.style.borderColor = mode === 'dark' ? '#0f172a' : '#ffffff';

    iframe.style.backgroundColor = tokens.bg;
    iframe.style.border = tokens.frameBorder;
    iframe.style.boxShadow = tokens.frameShadow;
    iframe.style.borderRadius = tokens.frameRadius;
  }

  function postThemeToIframe() {
    if (!iframe.contentWindow) return;
    try {
      iframe.contentWindow.postMessage(
        {
          type: 'answerdesk:set-theme-mode',
          mode: getResolvedMode(),
          theme: themeConfig ? serializeThemeForUrl(themeConfig) : undefined,
        },
        appHost
      );
    } catch {
      // Ignore cross-origin posting error while iframe initializes
    }
  }

  applyHostThemeStyles();

  var isOpen = false;
  var isMinimized = false;
  var hideTimer = null;

  function renderLauncherState() {
    var svg = isOpen ? closeIconSvg : chatIconSvg;
    if (button.firstChild && button.firstChild !== minimizedDot && button.firstChild.nodeType === 1) {
      button.removeChild(button.firstChild);
    }
    button.insertAdjacentHTML('afterbegin', svg);
    minimizedDot.style.display = !isOpen && isMinimized ? 'block' : 'none';
    button.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    button.setAttribute(
      'aria-label',
      isOpen ? 'Close support chat' : isMinimized ? 'Restore support chat' : 'Open support chat'
    );
  }

  function openWidget() {
    if (isOpen) return;
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
    isOpen = true;
    isMinimized = false;
    iframe.style.display = 'block';
    requestAnimationFrame(function () {
      iframe.classList.add('ad-open');
    });
    renderLauncherState();
    postThemeToIframe();
  }

  function hidePanel(minimized) {
    if (!isOpen) return;
    isOpen = false;
    isMinimized = Boolean(minimized);
    iframe.classList.remove('ad-open');
    renderLauncherState();
    hideTimer = setTimeout(function () {
      if (!isOpen) {
        iframe.style.display = 'none';
      }
    }, 200);
  }

  function closeWidget() {
    hidePanel(false);
  }

  function minimizeWidget() {
    hidePanel(true);
  }

  function toggleWidget() {
    if (isOpen) {
      closeWidget();
    } else {
      openWidget();
    }
  }

  button.addEventListener('click', toggleWidget);

  iframe.addEventListener('load', function () {
    postThemeToIframe();
  });

  // Listen for close/minimize events securely from the embedded AnswerDesk iframe only
  function onWindowMessage(event) {
    if (event.origin !== appHost) return;
    if (iframe.contentWindow && event.source !== iframe.contentWindow) return;

    if (event.data === 'answerdesk:close' || (event.data && event.data.type === 'answerdesk:close')) {
      closeWidget();
    } else if (
      event.data === 'answerdesk:minimize' ||
      (event.data && event.data.type === 'answerdesk:minimize')
    ) {
      minimizeWidget();
    }
  }

  window.addEventListener('message', onWindowMessage);

  // Sync automatically with host page <html class="dark"> / prefers-color-scheme when mode === 'auto'
  var rootObserver = new MutationObserver(function () {
    if (configuredMode === 'auto') {
      applyHostThemeStyles();
      postThemeToIframe();
    }
  });
  rootObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'data-theme'],
  });

  var mediaQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function onMediaChange() {
    if (configuredMode === 'auto') {
      applyHostThemeStyles();
      postThemeToIframe();
    }
  }
  if (mediaQuery && mediaQuery.addEventListener) {
    mediaQuery.addEventListener('change', onMediaChange);
  }

  // Expose lightweight host control & theme sync API
  window.AnswerDesk = {
    open: openWidget,
    close: closeWidget,
    minimize: minimizeWidget,
    toggle: toggleWidget,
    setThemeMode: function (mode) {
      if (mode !== 'light' && mode !== 'dark' && mode !== 'auto') return;
      configuredMode = mode;
      applyHostThemeStyles();
      postThemeToIframe();
    },
    setTheme: function (nextTheme) {
      themeConfig = typeof nextTheme === 'string' ? parseRawTheme(nextTheme) : nextTheme;
      applyHostThemeStyles();
      postThemeToIframe();
    },
  };

  container.appendChild(iframe);
  container.appendChild(button);
  document.body.appendChild(container);

  // Tear down listeners cleanly if host SPA unmounts the container
  var cleanupObserver = new MutationObserver(function () {
    if (!document.body.contains(container)) {
      window.removeEventListener('message', onWindowMessage);
      rootObserver.disconnect();
      cleanupObserver.disconnect();
      if (mediaQuery && mediaQuery.removeEventListener) {
        mediaQuery.removeEventListener('change', onMediaChange);
      }
      if (window.AnswerDesk) {
        delete window.AnswerDesk;
      }
    }
  });
  cleanupObserver.observe(document.body, { childList: true });
})();
