import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_LOCAL_DAEMON, getActiveDaemon, getActiveDaemonId, getClientMeta, loadDaemons, normalizeDaemonUrl, saveDaemons, setActiveDaemonId } from './daemons'

describe('daemons helper', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('defaults to the local qBittorrent instance when storage is empty', () => {
    expect(loadDaemons()).toEqual([DEFAULT_LOCAL_DAEMON])
    expect(getActiveDaemonId()).toBe('local')
    expect(getActiveDaemon().clientType).toBe('qbittorrent')
  })

  it('persists custom multi-client Seedbox/VPS daemons and keeps local present', () => {
    saveDaemons([
      { id: 'remote-qbit', label: 'Ultra.cc', url: 'https://qbit.example.com/api/v2', clientType: 'qbittorrent', apiKey: 'qbt_123' },
      { id: 'remote-trans', label: 'VPS Trans', url: 'https://vps.example.com:9091/transmission/rpc', clientType: 'transmission' },
      { id: 'remote-deluge', label: 'Deluge Box', url: 'https://box.example.com/deluge/json', clientType: 'deluge' },
      { id: 'remote-flood', label: 'Flood rTorrent', url: 'https://vps.example.com:3000/api', clientType: 'flood' },
    ])
    const loaded = loadDaemons()
    expect(loaded[0].id).toBe('local')
    expect(loaded.map(d => d.clientType)).toEqual(['qbittorrent', 'qbittorrent', 'transmission', 'deluge', 'flood'])

    setActiveDaemonId('remote-trans')
    expect(getActiveDaemon().label).toBe('VPS Trans')
    expect(getClientMeta('transmission').shortLabel).toBe('Trans')
  })

  it('auto-normalizes endpoint paths for each client type', () => {
    expect(normalizeDaemonUrl('https://box.example.com/qbittorrent/', 'qbittorrent')).toBe('https://box.example.com/qbittorrent/api/v2')
    expect(normalizeDaemonUrl('https://vps.example.com:9091', 'transmission')).toBe('https://vps.example.com:9091/transmission/rpc')
    expect(normalizeDaemonUrl('https://box.example.com/deluge', 'deluge')).toBe('https://box.example.com/deluge/json')
    expect(normalizeDaemonUrl('https://vps.example.com:3000', 'flood')).toBe('https://vps.example.com:3000/api')
    expect(normalizeDaemonUrl('', 'qbittorrent')).toBe('')
    expect(normalizeDaemonUrl('javascript:alert(1)', 'qbittorrent')).toBe('')
    expect(normalizeDaemonUrl('file:///etc/passwd', 'transmission')).toBe('')
  })

  it('never writes daemon API keys to localStorage (keeps them session-only)', () => {
    saveDaemons([{ id: 'sec-1', label: 'Private Box', url: 'https://box.example.com/api/v2', clientType: 'qbittorrent', apiKey: 'qbt_secret_key' }])
    expect(localStorage.getItem('auratorrent_daemons')).not.toContain('qbt_secret_key')
    expect(loadDaemons().find(d => d.id === 'sec-1')?.apiKey).toBe('qbt_secret_key')
  })
})
