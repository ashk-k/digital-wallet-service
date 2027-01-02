// Preserve the system/light/dark appearance in the browser's installed window.
function syncThemeColor() {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (!meta) return
  const theme = document.documentElement.dataset.theme
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)')
  function update() {
    const selected = document.documentElement.dataset.theme ?? theme
    const dark = selected === 'dark' || (selected !== 'light' && systemDark.matches)
    meta!.content = dark ? '#19182b' : '#eeedf9'
  }
  update()
  new MutationObserver(update).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  })
  systemDark.addEventListener('change', update)
}

export function initPwa() {
  syncThemeColor()
  // Do not cache the Vite development server or register on insecure origins.
  if (!import.meta.env.PROD || !window.isSecureContext || !('serviceWorker' in navigator)) return

  const register = () => {
    navigator.serviceWorker.register('/sw.js', {
      scope: '/',
      updateViaCache: 'none',
    }).catch(error => console.warn('Digital Wallet offline shell unavailable:', error))
  }
  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register, { once: true })
}
