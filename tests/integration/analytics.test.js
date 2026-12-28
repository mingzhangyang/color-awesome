import { afterEach, expect, it, vi } from 'vitest'
import { copyText } from '../../src/utils/clipboard.js'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.resetModules()
  document.body.innerHTML = ''
  history.replaceState(null, '', '/')
})

it('does not install the production tag on localhost or previews', async () => {
  vi.stubEnv('PROD', true)
  const { startAnalytics } = await import('../../src/utils/analytics.js')
  startAnalytics()
  expect(window.gtag).toBeUndefined()
  expect(document.querySelector('script[src*="googletagmanager"]')).toBeNull()
})

it('leaves subsequent views to enhanced measurement by default', async () => {
  vi.stubEnv('VITE_GA_MANUAL_VIEWS', 'false')
  vi.stubGlobal('gtag', vi.fn())
  const { trackView } = await import('../../src/utils/analytics.js')
  trackView()
  history.pushState(null, '', '/collection')
  trackView()
  expect(window.gtag).toHaveBeenCalledTimes(1)
})

it('counts screens and Back exactly once in manual mode, omitting private URL state', async () => {
  vi.stubEnv('VITE_GA_MANUAL_VIEWS', 'true')
  vi.stubGlobal('gtag', vi.fn())
  const { trackView } = await import('../../src/utils/analytics.js')
  for (const path of ['/?utm_source=test', '/convert?hex=123456', '/convert?compare=abcdef',
    '/image-picker', '/palette?name=Private&colors=123456', '/image-picker']) {
    history.replaceState(null, '', path)
    trackView()
  }
  const views = window.gtag.mock.calls.map(([, , data]) => data)
  expect(views.map((v) => v.page_location.slice(location.origin.length)))
    .toEqual(['/?utm_source=test', '/image-picker', '/palette', '/image-picker'])
  expect(views.at(-1).page_referrer).toBe(location.origin + '/palette')
  expect(JSON.stringify(views)).not.toMatch(/123456|abcdef|Private/)
})

it('waits for the clipboard and keeps copied text out of the event', async () => {
  vi.stubGlobal('gtag', vi.fn())
  const { promise, resolve } = Promise.withResolvers()
  navigator.clipboard.writeText.mockReturnValueOnce(promise)
  history.replaceState(null, '', '/palette?name=Private')
  const pending = copyText('#112233', 'Copied', 'hex')
  expect(window.gtag).not.toHaveBeenCalled()
  expect(document.querySelector('.toast-item')).toBeNull()
  resolve()
  expect(await pending).toBe(true)
  expect(window.gtag).toHaveBeenCalledExactlyOnceWith('event', 'color_copy', {
    method: 'hex', page_location: location.origin + '/palette', page_title: document.title
  })
})

it('a failing tag does not break a successful clipboard write', async () => {
  vi.stubGlobal('gtag', () => { throw new Error('blocked') })
  expect(await copyText('example', 'Copied', 'link')).toBe(true)
})
