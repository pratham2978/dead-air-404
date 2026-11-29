import { MIN_STATION_SEPARATION_MHZ } from './stations.js';

// Short "tune through static" transition between real station pages (<= 220ms, skipped on reduced motion).
export function initPageTransitions() {
  for (const el of document.querySelectorAll('[data-clearance-mhz]')) {
    el.textContent = `${MIN_STATION_SEPARATION_MHZ} MHz`;
  }

  const veil = document.getElementById('static-veil');
  if (!veil) return;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) return;

  // Clear transition veil if restored from Back-Forward Cache (BFCache)
  window.addEventListener('pageshow', () => {
    veil.classList.remove('is-active');
  });

  // Brief settle-in when arriving from an intra-site transition
  if (window.sessionStorage && sessionStorage.getItem('dead-air-tuned') === '1') {
    try {
      sessionStorage.removeItem('dead-air-tuned');
    } catch {
      // Ignore storage error
    }
    veil.classList.add('is-active');
    window.requestAnimationFrame(() => {
      window.setTimeout(() => veil.classList.remove('is-active'), 110);
    });
  }

  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return;
    }
    const anchor = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (!anchor || anchor.id === 'way-home-link' || anchor.hasAttribute('download')) return;
    if (anchor.target && anchor.target !== '_self') return;

    let url;
    try {
      url = new URL(anchor.href, window.location.href);
    } catch {
      return;
    }
    if (url.origin !== window.location.origin) return;
    if (url.pathname === window.location.pathname && url.search === window.location.search) return;

    e.preventDefault();
    try {
      sessionStorage.setItem('dead-air-tuned', '1');
    } catch {
      // Ignore storage error
    }
    veil.classList.add('is-active');
    window.setTimeout(() => {
      window.location.assign(anchor.href);
    }, 200);
  });
}

initPageTransitions();
