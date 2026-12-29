const SHIM_MARKER = "data-sia-runtime-shim";

const SANDBOX_RUNTIME_SHIM = `<script ${SHIM_MARKER}="1">
(function(){
  try {
    function makeMemStorage(){
      var store = Object.create(null);
      return {
        getItem: function(k){ k = String(k); return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
        setItem: function(k, v){ store[String(k)] = String(v); },
        removeItem: function(k){ delete store[String(k)]; },
        clear: function(){ store = Object.create(null); },
        key: function(i){ var keys = Object.keys(store); return keys[i] || null; },
        get length(){ return Object.keys(store).length; }
      };
    }
    var needsLocal = false;
    try { var _t = window.localStorage; if (!_t) needsLocal = true; else { _t.setItem('__sia_t','1'); _t.removeItem('__sia_t'); } } catch(e) { needsLocal = true; }
    if (needsLocal) {
      try { Object.defineProperty(window, 'localStorage', { value: makeMemStorage(), configurable: true }); } catch(e){}
    }
    var needsSession = false;
    try { var _s = window.sessionStorage; if (!_s) needsSession = true; else { _s.setItem('__sia_s','1'); _s.removeItem('__sia_s'); } } catch(e) { needsSession = true; }
    if (needsSession) {
      try { Object.defineProperty(window, 'sessionStorage', { value: makeMemStorage(), configurable: true }); } catch(e){}
    }
  } catch(e){}

  // Prevent blocking dialogs inside sandboxed iframe
  try {
    window.alert = function(){};
    window.confirm = function(){ return true; };
    window.prompt = function(){ return ""; };
    window.open = function(){ return null; };
  } catch(e){}

  // Keep arrow keys and space focused inside game without scrolling parent page
  window.addEventListener('keydown', function(e){
    var tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea') return;
    if (
      e.key === 'ArrowUp' || e.key === 'ArrowDown' ||
      e.key === 'ArrowLeft' || e.key === 'ArrowRight' ||
      e.key === ' ' || e.code === 'Space'
    ) {
      e.preventDefault();
    }
  }, { passive: false });

  // Focus iframe window automatically on load and interaction so keyboard controls work instantly
  function grabFocus(){
    try { window.focus(); } catch(e){}
  }
  window.addEventListener('load', grabFocus);
  window.addEventListener('pointerdown', grabFocus, { passive: true });
  document.addEventListener('click', grabFocus, { passive: true });

  // Surface runtime errors to parent card so user can tap "Auto-fix game"
  function reportError(msg){
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'sia-game-error', message: String(msg || 'Unexpected error').slice(0, 260) }, '*');
      }
    } catch(e){}
  }
  window.addEventListener('error', function(e){
    if (e && (e.message || (e.error && e.error.message))) {
      reportError(e.message || e.error.message);
    }
  });
  window.addEventListener('unhandledrejection', function(e){
    var reason = e && e.reason;
    reportError(reason && reason.message ? reason.message : reason);
  });
})();
</script>`;

/**
 * Wraps any generated or saved game HTML with a lightweight, sandbox-safe runtime shim.
 * Fixes localStorage SecurityErrors inside sandbox="allow-scripts" iframes, stabilizes arrow/space
 * focus handling, and bridges runtime errors back to SIA for 1-click auto-repair.
 */
export function preparePlayableGameHtml(rawHtml: string): string {
  const html = (rawHtml || "").trim();
  if (!html) return "";
  if (html.includes(SHIM_MARKER)) return html;

  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head([^>]*)>/i, `<head$1>${SANDBOX_RUNTIME_SHIM}`);
  }
  if (/<html[^>]*>/i.test(html)) {
    return html.replace(/<html([^>]*)>/i, `<html$1><head>${SANDBOX_RUNTIME_SHIM}</head>`);
  }
  return `<!DOCTYPE html><html lang="en" dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${SANDBOX_RUNTIME_SHIM}</head><body style="margin:0;overflow:hidden;background:#090d16;color:#f8fafc">${html}</body></html>`;
}
