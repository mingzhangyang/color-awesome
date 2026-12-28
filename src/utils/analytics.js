const ID = 'G-4PN95KG4J7'
const HOSTS = ['color-awesome.orangely.xyz', 'color.orangely.xyz', 'colors.orangely.xyz']
// Enable only together with disabling history-based page views in the web stream.
const manual = import.meta.env.VITE_GA_MANUAL_VIEWS === 'true'
let previous = ''

function pageUrl(landing = false) {
  const url = new URL(location.origin)
  url.pathname = location.pathname
  if (landing) {
    for (const [key, value] of new URLSearchParams(location.search)) {
      if (/^(utm_[a-z_]+|gclid|dclid|gbraid|wbraid)$/.test(key)) url.searchParams.set(key, value)
    }
  }
  return url.href
}

// Called once, after the route and title are ready, for all three Vite entries.
export function startAnalytics() {
  if (!import.meta.env.PROD || !HOSTS.includes(location.hostname) || window.gtag) return
  try {
    window.dataLayer ??= []
    window.gtag = function () { window.dataLayer.push(arguments) }
    window.gtag('js', new Date())
    // Supply a clean first view without pinning page_location for later events.
    window.gtag('config', ID, { send_page_view: false })
    trackView()
    const script = document.createElement('script')
    script.async = true
    script.src = `https://www.googletagmanager.com/gtag/js?id=${ID}`
    document.head.appendChild(script)
  } catch {
    // A disabled tag must not prevent the app from starting.
  }
}

export function trackView() {
  if (!window.gtag || (previous && !manual)) return
  const current = pageUrl()
  // The home page is the converter. Editing a color can change / to /convert.
  const converter = (url) => url === location.origin + '/' || url === location.origin + '/convert'
  if (current === previous || (converter(current) && converter(previous))) return
  try {
    window.gtag('event', 'page_view', {
      page_location: pageUrl(!previous), page_title: document.title,
      ...(previous ? { page_referrer: previous } : {})
    })
    previous = current
  } catch {
    // Analytics is optional.
  }
}

// Callers pass fixed categories only, never user text, image data or color values.
export function track(name, method) {
  try {
    window.gtag?.('event', name, { method, page_location: pageUrl(), page_title: document.title })
  } catch {
    // Counting an action must never change its outcome.
  }
}
