import { getApiUrl } from './apiBaseUrl'

type PushSubscriptionSyncResponse = {
  success?: boolean
  acknowledged?: boolean
  message?: string
  error?: string
}

type SendPushResponse = {
  sent?: number
  failed?: number
  removed?: number
  message?: string
}

export type PushDeliveryRequest = {
  userId: string
  title: string
  body: string
  icon?: string
  badge?: string
  url?: string
  tag?: string
  requireInteraction?: boolean
  data?: Record<string, any>
}

const PUSH_SERVICE_WORKER_PATH = '/push-sw.js'
const PUSH_VAPID_PUBLIC_KEY_ENDPOINT = getApiUrl('/api/push-vapid-public-key')
const PUSH_SUBSCRIPTIONS_ENDPOINT = getApiUrl('/api/push-subscriptions')
const PUSH_SEND_ENDPOINT = getApiUrl('/api/send-push')

type MediaPermissionKind = 'camera' | 'microphone'

const jsonHeaders = {
  'Content-Type': 'application/json',
}

const stopMediaStream = (stream: MediaStream) => {
  stream.getTracks().forEach((track) => track.stop())
}

const getErrorMessage = async (response: Response) => {
  try {
    const payload = await response.json()
    if (typeof payload?.message === 'string' && payload.message.trim()) {
      return payload.message
    }

    if (typeof payload?.error === 'string' && payload.error.trim()) {
      return payload.error
    }
  } catch {
    try {
      const text = await response.text()
      if (text.trim()) {
        return text
      }
    } catch {
      return 'Bilinmeyen bir hata oluştu.'
    }
  }

  return 'Bilinmeyen bir hata oluştu.'
}

const base64UrlToUint8Array = (base64Url: string) => {
  const padding = '='.repeat((4 - (base64Url.length % 4)) % 4)
  const base64 = (base64Url + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)

  for (let index = 0; index < rawData.length; index += 1) {
    outputArray[index] = rawData.charCodeAt(index)
  }

  return outputArray
}

const fetchVapidPublicKey = async () => {
  const response = await fetch(PUSH_VAPID_PUBLIC_KEY_ENDPOINT, {
    method: 'GET',
  })

  if (!response.ok) {
    throw new Error(await getErrorMessage(response))
  }

  const payload = await response.json()

  if (typeof payload?.publicKey !== 'string' || !payload.publicKey.trim()) {
    throw new Error('VAPID genel anahtarı alınamadı.')
  }

  return payload.publicKey
}

const syncSubscriptionWithBackend = async (
  userId: string,
  subscription: PushSubscriptionJSON,
  deviceLabel?: string,
) => {
  const response = await fetch(PUSH_SUBSCRIPTIONS_ENDPOINT, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({
      action: 'subscribe',
      userId,
      deviceLabel,
      subscription,
    }),
  })

  if (!response.ok) {
    throw new Error(await getErrorMessage(response))
  }

  const payload = (await response.json()) as PushSubscriptionSyncResponse

  if (payload?.success === false) {
    throw new Error(payload.message || payload.error || 'Push aboneliği kaydedilemedi.')
  }
}

const notifyBackendToUnsubscribe = async (userId: string, endpoint: string) => {
  const response = await fetch(PUSH_SUBSCRIPTIONS_ENDPOINT, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({
      action: 'unsubscribe',
      userId,
      endpoint,
    }),
  })

  if (!response.ok) {
    throw new Error(await getErrorMessage(response))
  }

  const payload = (await response.json()) as PushSubscriptionSyncResponse

  if (payload?.success === false) {
    throw new Error(payload.message || payload.error || 'Push aboneliği silinemedi.')
  }
}

const queryPermissionState = async (
  permissionName: MediaPermissionKind,
): Promise<PermissionState | 'unsupported' | 'unknown'> => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'unsupported'
  }

  if (!navigator.permissions || typeof navigator.permissions.query !== 'function') {
    return 'unknown'
  }

  try {
    const status = await navigator.permissions.query({
      name: permissionName as PermissionName,
    })

    return status.state
  } catch {
    return 'unknown'
  }
}

const requestMediaPermission = async (
  constraints: MediaStreamConstraints,
  permissionName: MediaPermissionKind,
): Promise<PermissionState | 'unsupported'> => {
  if (
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    return 'unsupported'
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia(constraints)
    stopMediaStream(stream)

    const state = await queryPermissionState(permissionName)
    return state === 'unsupported' || state === 'unknown' ? 'granted' : state
  } catch (error) {
    const state = await queryPermissionState(permissionName)

    if (state === 'granted' || state === 'denied' || state === 'prompt') {
      return state
    }

    const mediaError = error as DOMException | undefined
    if (mediaError?.name === 'NotAllowedError' || mediaError?.name === 'PermissionDeniedError') {
      return 'denied'
    }

    return 'prompt'
  }
}

export const isServiceWorkerSupported = () => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false
  }

  return window.isSecureContext && 'serviceWorker' in navigator
}

export const isPushSupported = () => {
  if (!isServiceWorkerSupported()) {
    return false
  }

  return 'Notification' in window && 'PushManager' in window
}

export const getNotificationPermissionState = (): NotificationPermission | 'unsupported' => {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported'
  }

  return Notification.permission
}

export const requestNotificationPermission = async (): Promise<
  NotificationPermission | 'unsupported'
> => {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported'
  }

  return Notification.requestPermission()
}

export const registerPushServiceWorker = async (): Promise<ServiceWorkerRegistration | null> => {
  if (!isServiceWorkerSupported()) {
    return null
  }

  try {
    const registration = await navigator.serviceWorker.register(PUSH_SERVICE_WORKER_PATH, {
      scope: '/',
    })

    await navigator.serviceWorker.ready

    return registration
  } catch (error) {
    console.error('Push service worker kaydedilemedi:', error)
    return null
  }
}

export const subscribeUserToPush = async (
  userId: string,
  deviceLabel?: string,
): Promise<{ success: boolean; endpoint?: string; reason?: string }> => {
  if (!userId?.trim()) {
    return { success: false, reason: 'Kullanıcı kimliği gerekli.' }
  }

  if (!isPushSupported()) {
    return { success: false, reason: 'Push bildirimleri bu cihazda desteklenmiyor.' }
  }

  const permission = getNotificationPermissionState()
  const finalPermission =
    permission === 'granted' ? permission : await requestNotificationPermission()

  if (finalPermission !== 'granted') {
    return {
      success: false,
      reason:
        finalPermission === 'denied'
          ? 'Bildirim izni reddedildi.'
          : 'Bildirim izni verilmedi.',
    }
  }

  const registration = await registerPushServiceWorker()
  if (!registration) {
    return { success: false, reason: 'Servis çalışanı kaydedilemedi.' }
  }

  try {
    let subscription = await registration.pushManager.getSubscription()

    if (!subscription) {
      const vapidPublicKey = await fetchVapidPublicKey()

      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: base64UrlToUint8Array(vapidPublicKey),
      })
    }

    const subscriptionJson = subscription.toJSON()

    if (!subscriptionJson.endpoint || !subscriptionJson.keys?.p256dh || !subscriptionJson.keys?.auth) {
      return { success: false, reason: 'Push aboneliği verisi eksik.' }
    }

    await syncSubscriptionWithBackend(userId, subscriptionJson, deviceLabel)

    return {
      success: true,
      endpoint: subscription.endpoint,
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Push aboneliği oluşturulamadı.'
    return { success: false, reason }
  }
}

export const getCurrentPushSubscription = async (): Promise<PushSubscription | null> => {
  if (!isPushSupported()) {
    return null
  }

  try {
    const registration =
      (await navigator.serviceWorker.getRegistration('/')) ||
      (await navigator.serviceWorker.getRegistration()) ||
      (await registerPushServiceWorker())

    if (!registration) {
      return null
    }

    return await registration.pushManager.getSubscription()
  } catch (error) {
    console.error('Mevcut push aboneliği okunamadı:', error)
    return null
  }
}

export const getCurrentPushSubscriptionEndpoint = async (): Promise<string | null> => {
  const subscription = await getCurrentPushSubscription()
  return subscription?.endpoint || null
}

export const unsubscribeUserFromPush = async (
  userId: string,
): Promise<{ success: boolean; reason?: string }> => {
  if (!userId?.trim()) {
    return { success: false, reason: 'Kullanıcı kimliği gerekli.' }
  }

  if (!isPushSupported()) {
    return { success: false, reason: 'Push bildirimleri bu cihazda desteklenmiyor.' }
  }

  try {
    const registration =
      (await navigator.serviceWorker.getRegistration('/')) ||
      (await navigator.serviceWorker.getRegistration()) ||
      (await registerPushServiceWorker())

    if (!registration) {
      return { success: true }
    }

    const subscription = await registration.pushManager.getSubscription()

    if (!subscription) {
      return { success: true }
    }

    const endpoint = subscription.endpoint

    try {
      await subscription.unsubscribe()
    } catch (error) {
      console.warn('Tarayıcı push aboneliği kaldırılamadı:', error)
    }

    await notifyBackendToUnsubscribe(userId, endpoint)

    return { success: true }
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Push aboneliği kaldırılamadı.'
    return { success: false, reason }
  }
}

export const getCameraPermissionState = async (): Promise<
  PermissionState | 'unsupported' | 'unknown'
> => {
  if (
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    return 'unsupported'
  }

  return queryPermissionState('camera')
}

export const getMicrophonePermissionState = async (): Promise<
  PermissionState | 'unsupported' | 'unknown'
> => {
  if (
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    return 'unsupported'
  }

  return queryPermissionState('microphone')
}

export const requestCameraPermission = async (): Promise<PermissionState | 'unsupported'> => {
  return requestMediaPermission({ video: true }, 'camera')
}

export const requestMicrophonePermission = async (): Promise<PermissionState | 'unsupported'> => {
  return requestMediaPermission({ audio: true }, 'microphone')
}

export const sendPushNotification = async (
  request: PushDeliveryRequest,
): Promise<{ success: boolean; sent?: number; failed?: number; removed?: number; reason?: string }> => {
  const userId = request.userId?.trim()
  const title = request.title?.trim()
  const body = request.body?.trim()

  if (!userId) {
    return { success: false, reason: 'Kullanıcı kimliği gerekli.' }
  }

  if (!title) {
    return { success: false, reason: 'Bildirim başlığı gerekli.' }
  }

  if (!body) {
    return { success: false, reason: 'Bildirim metni gerekli.' }
  }

  try {
    const response = await fetch(PUSH_SEND_ENDPOINT, {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({
        userId,
        notification: {
          title,
          body,
          icon: request.icon,
          badge: request.badge,
          url: request.url,
          tag: request.tag,
          requireInteraction: request.requireInteraction,
          data: request.data,
        },
      }),
    })

    if (!response.ok) {
      throw new Error(await getErrorMessage(response))
    }

    const payload = (await response.json()) as SendPushResponse

    return {
      success: true,
      sent: payload.sent ?? 0,
      failed: payload.failed ?? 0,
      removed: payload.removed ?? 0,
      reason: payload.message,
    }
  } catch (error) {
    return {
      success: false,
      reason: error instanceof Error ? error.message : 'Push bildirimi gönderilemedi.',
    }
  }
}
