import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_LOCAL_DAEMON, getActiveDaemonId, loadDaemons, saveDaemons, setActiveDaemonId } from './daemons'

describe('daemons helper', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('defaults to the local instance when storage is empty', () => {
    expect(loadDaemons()).toEqual([DEFAULT_LOCAL_DAEMON])
    expect(getActiveDaemonId()).toBe('local')
  })

  it('persists custom daemons and always keeps the local instance present', () => {
    saveDaemons([{ id: 'remote-1', label: 'Seedbox', url: 'https://qbit.example.com/api/v2', apiKey: 'qbt_123' }])
    const loaded = loadDaemons()
    expect(loaded[0].id).toBe('local')
    expect(loaded[1]).toEqual({
      id: 'remote-1',
      label: 'Seedbox',
      url: 'https://qbit.example.com/api/v2',
      apiKey: 'qbt_123',
    })
  })

  it('stores and retrieves active daemon id', () => {
    setActiveDaemonId('remote-1')
    expect(getActiveDaemonId()).toBe('remote-1')
  })
})
