import { registerPlugin } from '@capacitor/core'

/** Tiny native plugin in ios/App/App/DiskSpacePlugin.swift */
const DiskSpace = registerPlugin<{ getFreeSpace(): Promise<{ free: number; total: number }> }>('DiskSpace')
import { isNative, repo } from './index'

export type StorageLevel = 'ok' | 'warn' | 'critical'

export interface StorageStatus {
  platform: 'native' | 'web'
  /** true = the OS/browser promised not to clear our data */
  persisted: boolean | null
  usedBytes?: number
  quotaBytes?: number
  freeBytes?: number
  level: StorageLevel
  message?: string
}

const MB = 1024 * 1024
export const fmtBytes = (b?: number) =>
  b === undefined ? '?' : b > 1024 * MB ? `${(b / 1024 / MB).toFixed(1)} GB` : `${Math.round(b / MB)} MB`

/**
 * Ask the browser to make our storage persistent so Safari/Chrome won't
 * silently evict the journal. Safe to call repeatedly (e.g. again after the
 * first user gesture, which some browsers weigh when granting).
 */
export async function requestPersistence(): Promise<boolean | null> {
  if (isNative) return true
  try {
    if (!navigator.storage?.persist) return null
    if (await navigator.storage.persisted?.()) return true
    return await navigator.storage.persist()
  } catch {
    return null
  }
}

export async function checkStorage(): Promise<StorageStatus> {
  if (isNative) {
    try {
      const { free } = await DiskSpace.getFreeSpace()
      let level: StorageLevel = 'ok'
      let message: string | undefined
      if (free < 150 * MB) {
        level = 'critical'
        message = `Your device is almost out of space (${fmtBytes(free)} free). New photos may not save — free up space in iPad Settings › General › Storage.`
      } else if (free < 600 * MB) {
        level = 'warn'
        message = `Your device is running low on space (${fmtBytes(free)} free).`
      }
      return { platform: 'native', persisted: true, freeBytes: free, level, message }
    } catch {
      return { platform: 'native', persisted: true, level: 'ok' }
    }
  }

  if (repo.ephemeral) {
    return {
      platform: 'web',
      persisted: false,
      level: 'critical',
      message: 'This browser view blocks saving, so changes will be lost when you close it. Use the app or open it in Safari.',
    }
  }
  const persisted = await requestPersistence()
  let used: number | undefined
  let quota: number | undefined
  try {
    const est = await navigator.storage?.estimate?.()
    used = est?.usage
    quota = est?.quota
  } catch {
    /* unsupported */
  }
  let level: StorageLevel = 'ok'
  let message: string | undefined
  if (used !== undefined && quota) {
    const ratio = used / quota
    const left = quota - used
    if (ratio > 0.95 || left < 40 * MB) {
      level = 'critical'
      message = `Storage is full (${fmtBytes(used)} of ${fmtBytes(quota)}). New changes may not be saved.`
    } else if (ratio > 0.8 || left < 150 * MB) {
      level = 'warn'
      message = `Storage is getting full: ${fmtBytes(used)} of ${fmtBytes(quota)} used.`
    }
  }
  return { platform: 'web', persisted, usedBytes: used, quotaBytes: quota, level, message }
}
