// The app's service worker: offline caching (as before) plus push notifications.
// Built by vite-plugin-pwa in injectManifest mode, which fills in the precache list.
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'

// Typed by hand: the app's TypeScript setup uses the DOM library, not the WebWorker one.
interface PushMessage { title?: string; body?: string; url?: string; tag?: string }
interface WindowClientLike { url: string; focus(): Promise<unknown>; navigate(url: string): Promise<unknown> }
interface SwScope {
  __WB_MANIFEST: (string | { url: string; revision: string | null })[]
  registration: ServiceWorkerRegistration
  location: Location
  clients: { matchAll(o: { type: 'window'; includeUncontrolled: boolean }): Promise<WindowClientLike[]>; openWindow(url: string): Promise<unknown>; claim(): Promise<void> }
  skipWaiting(): Promise<void>
  addEventListener(type: 'install' | 'activate', fn: (e: { waitUntil(p: Promise<unknown>): void }) => void): void
  addEventListener(type: 'push', fn: (e: { data: { json(): unknown } | null; waitUntil(p: Promise<unknown>): void }) => void): void
  addEventListener(type: 'notificationclick', fn: (e: { notification: Notification; waitUntil(p: Promise<unknown>): void }) => void): void
}
const sw = self as unknown as SwScope

// update straight away, like the old generated worker (registerType: 'autoUpdate')
sw.addEventListener('install', () => { void sw.skipWaiting() })
sw.addEventListener('activate', (e) => e.waitUntil(sw.clients.claim()))

cleanupOutdatedCaches()
precacheAndRoute((self as unknown as SwScope).__WB_MANIFEST) // must read exactly self.__WB_MANIFEST: the build fills it in
// every page is the one app (hash routes), so navigations get index.html even offline
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')))

sw.addEventListener('push', (e) => {
  let msg: PushMessage
  try { msg = (e.data?.json() ?? {}) as PushMessage } catch { msg = { body: 'Open Studyboard.' } }
  const base = sw.registration.scope
  e.waitUntil(sw.registration.showNotification(msg.title || 'Studyboard', {
    body: msg.body || '',
    icon: `${base}icon-192.png`,
    badge: `${base}icon-192.png`,
    tag: msg.tag || 'studyboard',
    data: { url: base + (msg.url && msg.url.startsWith('#') ? msg.url : '') },
  }))
})

sw.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const target = (e.notification.data as { url?: string } | null)?.url || sw.registration.scope
  e.waitUntil((async () => {
    // reuse an open Studyboard window when there is one
    const open = await sw.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const win = open.find((c) => c.url.startsWith(sw.registration.scope))
    if (win) { await win.navigate(target).catch(() => undefined); await win.focus(); return }
    await sw.clients.openWindow(target)
  })())
})
