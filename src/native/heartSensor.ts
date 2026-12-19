import { Capacitor } from '@capacitor/core'
import type { PluginListenerHandle } from '@capacitor/core'

/** The standard Bluetooth "Heart Rate" service and its "Heart Rate Measurement" characteristic. */
const SERVICE = '0000180d-0000-1000-8000-00805f9b34fb'
const MEASUREMENT = '00002a37-0000-1000-8000-00805f9b34fb'

export interface SensorFound {
  id: string
  name: string
  rssi: number | null
  /** Offers the heart rate service, or has the name of a band, watch or strap that usually does. The rest are other things nearby. */
  likely: boolean
}

const LIKELY = /fit ?3|galaxy|polar|garmin|wahoo|coospo|magene|scosche|suunto|amazfit|mi (smart )?band|huawei|honor|whoop|hrm|heart|\bhr\b|band|watch/i

export interface SensorLink {
  /** Stops listening and lets go of the sensor. */
  stop: () => Promise<void>
}

/** Reading a Bluetooth heart rate sensor works in the Android app only; in a browser callers show a plain note instead. */
export const heartSensorAvailable = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'

type Ble = typeof import('@capgo/capacitor-bluetooth-low-energy')['BluetoothLowEnergy']
let ble: Promise<Ble> | null = null
async function plugin(): Promise<Ble> {
  ble ??= import('@capgo/capacitor-bluetooth-low-energy').then(async (m) => {
    await m.BluetoothLowEnergy.initialize({ mode: 'central' })
    return m.BluetoothLowEnergy
  })
  try {
    return await ble
  } catch (e) {
    ble = null
    throw e
  }
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** Asks Android for the Bluetooth permission and checks Bluetooth is on. Throws a readable message when it cannot go on. */
export async function readyForSensor(): Promise<void> {
  const b = await plugin()
  const { available } = await b.isAvailable()
  if (!available) throw new Error('This phone has no Bluetooth LE.')
  const perm = await b.requestPermissions()
  if (perm.bluetooth !== 'granted') throw new Error('Allow Nearby devices (Bluetooth) for this app in Android settings.')
  const { enabled } = await b.isEnabled()
  if (!enabled) throw new Error('Turn Bluetooth on, then try again.')
}

/** Looks for sensors that offer the heart rate service for `seconds`, calling `onFound` for each new one (and for ones already connected to the phone). */
export async function findSensors(onFound: (s: SensorFound) => void, seconds = 15): Promise<() => Promise<void>> {
  const b = await plugin()
  const seen = new Set<string>()
  const add = (id: string, name: string | null, rssi?: number, uuids?: string[]) => {
    if (seen.has(id)) return
    const hasService = !!uuids?.some((u) => /180d/i.test(u))
    const label = name?.trim()
    if (!label && !hasService) return
    seen.add(id)
    onFound({ id, name: label || 'Heart rate sensor', rssi: rssi ?? null, likely: hasService || (!!label && LIKELY.test(label)) })
  }
  try {
    const { devices } = await b.getConnectedDevices()
    for (const d of devices) add(d.deviceId, d.name)
  } catch {
    /* some versions have none connected to list */
  }
  const handle: PluginListenerHandle = await b.addListener('deviceScanned', ({ device }) => {
    add(device.deviceId, device.name, device.rssi, device.serviceUuids)
  })
  // No service filter: bands such as the Galaxy Fit3 do not put the heart rate service in what they advertise, only their name.
  await b.startScan({ timeout: seconds * 1000, allowDuplicates: false })
  return async () => {
    await handle.remove().catch(() => undefined)
    await b.stopScan().catch(() => undefined)
  }
}

/** Connects to one sensor and calls `onData` with the raw bytes of every heart rate notification; `onLost` when the link drops. */
export async function listenToSensor(id: string, onData: (bytes: number[]) => void, onLost: () => void): Promise<SensorLink> {
  const b = await plugin()
  await b.stopScan().catch(() => undefined)
  const handles: PluginListenerHandle[] = []
  handles.push(
    await b.addListener('characteristicChanged', (e) => {
      if (e.deviceId === id && same(e.characteristic, MEASUREMENT)) onData(e.value)
    }),
  )
  handles.push(
    await b.addListener('deviceDisconnected', (e) => {
      if (e.deviceId === id) onLost()
    }),
  )
  let linked = false
  try {
    await b.connect({ deviceId: id })
    linked = true
    await b.startCharacteristicNotifications({ deviceId: id, service: SERVICE, characteristic: MEASUREMENT })
  } catch (e) {
    for (const h of handles) await h.remove().catch(() => undefined)
    if (linked) await b.disconnect({ deviceId: id }).catch(() => undefined)
    throw e
  }
  return {
    stop: async () => {
      for (const h of handles) await h.remove().catch(() => undefined)
      await b.stopCharacteristicNotifications({ deviceId: id, service: SERVICE, characteristic: MEASUREMENT }).catch(() => undefined)
      await b.disconnect({ deviceId: id }).catch(() => undefined)
    },
  }
}
