if (
  'serviceWorker' in navigator
  && window.location.pathname !== '/_preview.html'
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { type: 'module', updateViaCache: 'none' })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {
        // Ignore registration errors in unsupported contexts
      });
  });
}
