var CACHE_VERSION = 'emaihl-pwa-v1'
var APP_SHELL_CACHE = 'emaihl-app-shell-v1'
var APP_SHELL_URLS = ['/', '/manifest.webmanifest', '/favicon.ico']

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches
      .open(APP_SHELL_CACHE)
      .then(function (cache) {
        return cache.addAll(APP_SHELL_URLS)
      })
      .then(function () {
        return self.skipWaiting()
      })
  )
})

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches
      .keys()
      .then(function (keys) {
        return Promise.all(
          keys.map(function (key) {
            if (key !== CACHE_VERSION && key !== APP_SHELL_CACHE) {
              return caches.delete(key)
            }

            return Promise.resolve(false)
          })
        )
      })
      .then(function () {
        return self.clients.claim()
      })
  )
})

self.addEventListener('fetch', function (event) {
  if (!event.request || event.request.method !== 'GET') {
    return
  }

  var requestUrl

  try {
    requestUrl = new URL(event.request.url)
  } catch (error) {
    return
  }

  if (requestUrl.origin !== self.location.origin) {
    return
  }

  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then(function (response) {
          var responseClone = response.clone()

          caches.open(CACHE_VERSION).then(function (cache) {
            cache.put('/', responseClone)
          })

          return response
        })
        .catch(function () {
          return caches.match(event.request).then(function (cachedResponse) {
            if (cachedResponse) {
              return cachedResponse
            }

            return caches.match('/')
          })
        })
    )
    return
  }

  event.respondWith(
    caches.match(event.request).then(function (cachedResponse) {
      if (cachedResponse) {
        return cachedResponse
      }

      return fetch(event.request).then(function (response) {
        if (!response || response.status !== 200 || response.type !== 'basic') {
          return response
        }

        var responseClone = response.clone()

        caches.open(CACHE_VERSION).then(function (cache) {
          cache.put(event.request, responseClone)
        })

        return response
      })
    })
  )
})

self.addEventListener('push', function (event) {
  var defaultPayload = {
    title: 'EMAİHL Bildirim',
    body: 'Yeni bir bildirimin var.',
    icon: '/favicon.ico',
    badge: '/favicon.ico',
    url: '/',
    tag: undefined,
    requireInteraction: false,
    data: {},
  }

  var payload = defaultPayload

  if (event.data) {
    try {
      var parsedPayload = event.data.json()
      payload = Object.assign({}, defaultPayload, parsedPayload || {})
    } catch (error) {
      try {
        var textPayload = event.data.text()
        payload = Object.assign({}, defaultPayload, { body: textPayload || defaultPayload.body })
      } catch (innerError) {
        payload = defaultPayload
      }
    }
  }

  var notificationOptions = {
    body: payload.body || defaultPayload.body,
    icon: payload.icon || defaultPayload.icon,
    badge: payload.badge || defaultPayload.badge,
    data: Object.assign({}, payload.data || {}, {
      url: payload.url || '/',
    }),
    tag: payload.tag,
    requireInteraction: Boolean(payload.requireInteraction),
  }

  event.waitUntil(
    self.registration.showNotification(payload.title || defaultPayload.title, notificationOptions)
  )
})

self.addEventListener('notificationclick', function (event) {
  event.notification.close()

  var targetUrl =
    (event.notification &&
      event.notification.data &&
      event.notification.data.url) ||
    '/'

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (var i = 0; i < clientList.length; i += 1) {
        var client = clientList[i]

        if (!client || !client.url) {
          continue
        }

        try {
          var clientUrl = new URL(client.url)
          var desiredUrl = new URL(targetUrl, self.location.origin)

          if (clientUrl.href === desiredUrl.href || clientUrl.pathname === desiredUrl.pathname) {
            if ('focus' in client) {
              return client.focus()
            }

            return client
          }
        } catch (error) {
          if (client.url === targetUrl && 'focus' in client) {
            return client.focus()
          }
        }
      }

      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl)
      }

      return undefined
    })
  )
})
