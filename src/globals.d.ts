interface Window {
  /** Queue of the Google AdSense script, once it has loaded */
  adsbygoogle?: object[]
  adRefreshTimeout?: ReturnType<typeof setTimeout>
  dataLayer?: unknown[]
  gtag?: (...args: unknown[]) => void
}
