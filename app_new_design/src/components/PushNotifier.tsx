import { useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { enableWebPush, pushPermission } from '../lib/push'

// P2-08: when a signed-in user has already allowed notifications, keep this browser's
// Web Push subscription saved for them (new device, renewed subscription, account switch).
// The push itself is sent by the carna-api Worker and shown by the service worker.
export default function PushNotifier() {
  const { user } = useAuth()

  useEffect(() => {
    if (!user || pushPermission() !== 'granted') return
    void enableWebPush()
  }, [user])

  return null
}
