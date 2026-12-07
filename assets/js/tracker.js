(function () {
  'use strict';

  var ENDPOINT = 'https://gtccctajvobfvhlonaot.supabase.co/functions/v1/track-event';
  var ARTIST_ID = 11;

  // ── Consent ──────────────────────────────────────────────────────────────
  // Nothing is stored, sent or loaded from a third party until the visitor
  // accepts. The only exception is the cookie that remembers their answer.
  // "_v2": the banner now names analytics and the Meta Pixel, so anyone who
  // answered the older wording is asked again.
  var CONSENT_COOKIE = 'so_consent_v2';

  function getConsent() {
    var m = document.cookie.match(new RegExp('(?:^|;\\s*)' + CONSENT_COOKIE + '=([^;]*)'));
    return m ? m[1] : null; // null = no decision yet
  }

  function setConsent(val) {
    var exp = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toUTCString();
    document.cookie = CONSENT_COOKIE + '=' + val + '; expires=' + exp + '; path=/; SameSite=Lax';
  }

  var consentGiven = false;
  var started = false; // tracking has run on this page load
  var sessionToken = null;
  var isReturning = false;
  var sessionStart = 0;

  // ── UTM params (from URL — user chose to include these, no consent needed) ──
  var urlParams = new URLSearchParams(window.location.search);

  // ── Page slug ────────────────────────────────────────────────────────────
  var pageSlug = window.location.pathname
    .replace(/^\//, '')
    .replace(/\.html$/, '')
    .replace(/\/$/, '') || 'index';

  // ── Core send function ───────────────────────────────────────────────────
  function send(payload) {
    var body = Object.assign({
      artist_id:       ARTIST_ID,
      session_token:   sessionToken,
      page_slug:       pageSlug,
      referrer_url:    document.referrer ? document.referrer.slice(0, 500) : null,
      utm_source:      urlParams.get('utm_source'),
      utm_medium:      urlParams.get('utm_medium'),
      utm_campaign:    urlParams.get('utm_campaign'),
      utm_content:     urlParams.get('utm_content'),
      utm_term:        urlParams.get('utm_term'),
      screen_width_px: window.screen ? window.screen.width : null,
      language:        navigator.language || null,
      consent_given:   consentGiven,
      is_returning:    isReturning,
    }, payload);

    try {
      // keepalive: true ensures the request completes even if the page unloads
      return fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        keepalive: true,
      }).catch(function () {});
    } catch (e) {}
    return Promise.resolve();
  }

  // ── Public API ───────────────────────────────────────────────────────────
  // Calls made without consent are dropped. The cookie is re-read because
  // consent may have been withdrawn in another tab.
  function track(eventType, props) {
    if (!consentGiven || getConsent() !== 'true') return Promise.resolve();
    return send(Object.assign({ event_type: eventType }, props || {}));
  }

  window.SilverOmenTrack = track;

  // ── Meta Pixel (IDs are declared per page in window.soPixelIds) ──────────
  function loadMetaPixel(ids) {
    if (!ids || !ids.length) return;
    !function(f,b,e,v,n,t,s)
    {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
    n.callMethod.apply(n,arguments):n.queue.push(arguments)};
    if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
    n.queue=[];t=b.createElement(e);t.async=!0;
    t.src=v;s=b.getElementsByTagName(e)[0];
    s.parentNode.insertBefore(t,s)}(window, document,'script',
    'https://connect.facebook.net/en_US/fbevents.js');
    ids.forEach(function (id) { window.fbq('init', id); });
    window.fbq('track', 'PageView');
  }

  // ── Link click tracking (data-track-* attributes) ───────────────────────
  function onClick(e) {
    var el = e.target;
    // Walk up to find the nearest element with data-track-type
    while (el && el !== document.body) {
      if (el.dataset && el.dataset.trackType) {
        track('click_' + el.dataset.trackType, {
          link_label:       el.dataset.trackLabel       || (el.textContent || '').trim().slice(0, 100),
          link_destination: el.dataset.trackDest        || el.href         || null,
          link_platform:    el.dataset.trackPlatform    || null,
          link_category:    el.dataset.trackCategory    || el.dataset.trackType || null,
        });
        return;
      }
      el = el.parentElement;
    }
  }

  // ── Session duration patch on page hide ──────────────────────────────────
  function patchDuration() {
    var secs = Math.round((Date.now() - sessionStart) / 1000);
    track('_session_end', { duration_seconds: secs });
  }

  // ── Withdrawal ───────────────────────────────────────────────────────────
  function stopTracking() {
    consentGiven = false;
    if (window.fbq) window.fbq('consent', 'revoke');
  }

  // Removes what tracking left on the device. Meta sets its cookies on the
  // parent domain, so each level of the hostname is cleared.
  function clearTrackingData() {
    var parts = window.location.hostname.split('.');
    var domains = [''];
    for (var i = 0; i < parts.length - 1; i++) domains.push('; domain=.' + parts.slice(i).join('.'));
    ['so_ret', '_fbp', '_fbc'].forEach(function (name) {
      domains.forEach(function (domain) {
        document.cookie = name + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + domain;
      });
    });
    try {
      sessionStorage.removeItem('so_sess');
      localStorage.removeItem('laf_sid');
    } catch (e) {}
  }

  // ── Start everything (only ever called with consent) ─────────────────────
  // Returns the pageview request, so a follow-up event can wait for the
  // session to exist.
  function startTracking() {
    consentGiven = true;
    started = true;
    sessionStart = Date.now();

    // Session token (sessionStorage, clears on tab close)
    sessionToken = sessionStorage.getItem('so_sess');
    if (!sessionToken) {
      sessionToken = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : Math.random().toString(36).slice(2) + Date.now().toString(36);
      sessionStorage.setItem('so_sess', sessionToken);
    }

    // Returning visitor (first-party cookie)
    isReturning = !!document.cookie.match(/(?:^|;\s*)so_ret=1/);
    if (!isReturning) {
      var retExp = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toUTCString();
      document.cookie = 'so_ret=1; expires=' + retExp + '; path=/; SameSite=Lax';
    }

    var pageview = track('pageview');

    document.addEventListener('click', onClick);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') patchDuration();
      else if (getConsent() !== 'true') stopTracking(); // withdrawn in another tab
    });
    window.addEventListener('pagehide', patchDuration);

    // Scroll depth milestones
    var scrollFired = {};
    var milestones = [25, 50, 75, 90];

    window.addEventListener('scroll', function () {
      var scrolled = window.scrollY + window.innerHeight;
      var total    = document.documentElement.scrollHeight || 1;
      var pct      = Math.round((scrolled / total) * 100);

      milestones.forEach(function (m) {
        if (!scrollFired[m] && pct >= m) {
          scrollFired[m] = true;
          track('scroll_milestone', { scroll_depth_pct: m });
        }
      });
    }, { passive: true });

    // Time-on-page milestones
    [15, 30, 60, 120].forEach(function (secs) {
      setTimeout(function () {
        if (document.visibilityState !== 'hidden') {
          track('engagement', { time_on_page_seconds: secs });
        }
      }, secs * 1000);
    });

    loadMetaPixel(window.soPixelIds);

    // Other scripts that need consent queue a function on window.soOnConsent
    var queued = window.soOnConsent || [];
    window.soOnConsent = { push: function (fn) { fn(); } };
    queued.forEach(function (fn) { fn(); });

    return pageview;
  }

  if (getConsent() === 'true') startTracking();

  // ── Consent banner ───────────────────────────────────────────────────────
  // Shown on the first visit, and again from any [data-cookie-settings]
  // control, so a choice can be changed as easily as it was made.
  // Both buttons share one style: neither answer is pushed over the other.
  var BUTTON_STYLE = [
    'padding:0.55rem 1rem',
    'border:1px solid #2C89D3',
    'background:#2C89D3',
    'color:#f8f8f8',
    'cursor:pointer',
    'font-family:Brans,sans-serif',
    'font-size:0.7rem',
    'letter-spacing:0.1em',
    'text-transform:uppercase',
    'border-radius:3px',
  ].join(';');

  function showBanner() {
    if (document.getElementById('so-consent-banner')) return;
    var choice = getConsent();

    var banner = document.createElement('div');
    banner.id = 'so-consent-banner';
    banner.style.cssText = [
      'position:fixed',
      'bottom:0',
      'left:0',
      'right:0',
      'z-index:99999',
      'background:rgba(11,27,40,0.97)',
      'border-top:1px solid rgba(44,137,211,0.4)',
      'padding:1rem 1.5rem',
      'display:flex',
      'align-items:center',
      'justify-content:space-between',
      'flex-wrap:wrap',
      'gap:0.75rem',
      'font-family:Brans,sans-serif',
      'font-size:0.72rem',
      'letter-spacing:0.1em',
      'color:#f8f8f8',
    ].join(';');

    banner.innerHTML = [
      '<span>With your OK, we use cookies and similar storage for our own site analytics and the',
      ' Meta Pixel (to measure and target our ads). Nothing is tracked unless you accept.',
      choice === null ? '' : ' <strong>Your current choice: ' + (choice === 'true' ? 'Accept' : 'Essential only') + '.</strong>',
      ' <a href="/privacy" style="color:#2C89D3;text-decoration:underline">Privacy policy</a></span>',
      '<span style="display:grid;grid-template-columns:1fr 1fr;gap:0.6rem;flex-shrink:0">',
      '  <button type="button" id="so-consent-decline" style="' + BUTTON_STYLE + '">Essential only</button>',
      '  <button type="button" id="so-consent-accept" style="' + BUTTON_STYLE + '">Accept</button>',
      '</span>',
    ].join('');

    document.body.appendChild(banner);

    document.getElementById('so-consent-accept').addEventListener('click', function () {
      setConsent('true');
      banner.remove();
      if (consentGiven) return;
      if (started) window.location.reload(); // stopped from another tab: start clean
      else startTracking().then(function () { track('consent_granted'); });
    });

    document.getElementById('so-consent-decline').addEventListener('click', function () {
      setConsent('false');
      banner.remove();
      stopTracking();
      clearTrackingData();
      // Reload if tracking ran here, so no listener or pixel is left behind
      if (started) window.location.reload();
    });
  }

  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('[data-cookie-settings]')) showBanner();
  });

  // Pages without footer.js or their own control get a link under the content
  if (!document.querySelector('[data-cookie-settings]')) {
    var settings = document.createElement('button');
    settings.type = 'button';
    settings.setAttribute('data-cookie-settings', '');
    settings.textContent = 'Cookie settings';
    settings.style.cssText = 'position:relative;z-index:1;flex-shrink:0;margin-top:1.5rem;padding:0.5rem;'
      + 'background:none;border:0;cursor:pointer;color:rgba(248,248,248,0.6);text-decoration:underline;'
      + 'font-family:Brans,sans-serif;font-size:0.7rem;letter-spacing:0.1em';
    document.body.appendChild(settings);
  }

  if (getConsent() === null) showBanner();
})();
