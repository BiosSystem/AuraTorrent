import { beforeEach, describe, expect, it } from 'vitest'
import { createEmptyScheduleMatrix, getScheduledMode, loadBandwidthSchedule, sanitizeScheduleMatrix, saveBandwidthSchedule } from './bandwidthScheduler'

describe('bandwidthScheduler helper', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('creates an empty 7x24 matrix of mode 0', () => {
    const matrix = createEmptyScheduleMatrix()
    expect(matrix).toHaveLength(7)
    expect(matrix.every(row => row.length === 24 && row.every(v => v === 0))).toBe(true)
  })

  it('persists and loads matrix and enabled flag', () => {
    const matrix = createEmptyScheduleMatrix()
    matrix[0][14] = 1
    matrix[6][23] = 2
    saveBandwidthSchedule(matrix, true)

    const loaded = loadBandwidthSchedule()
    expect(loaded.enabled).toBe(true)
    expect(loaded.matrix[0][14]).toBe(1)
    expect(loaded.matrix[6][23]).toBe(2)
  })

  it('maps Date day/hour into Mon=0..Sun=6 schedule', () => {
    const matrix = createEmptyScheduleMatrix()
    // 2026-12-27 is Sunday (dayIdx = 6), 2026-12-28 is Monday (dayIdx = 0)
    matrix[6][9] = 2
    matrix[0][15] = 1

    expect(getScheduledMode(matrix, new Date(2026, 11, 27, 9, 30))).toBe(2)
    expect(getScheduledMode(matrix, new Date(2026, 11, 28, 15, 0))).toBe(1)
    expect(getScheduledMode(matrix, new Date(2026, 11, 28, 16, 0))).toBe(0)
  })

  it('sanitizes invalid matrices back to safe 7x24 bounds', () => {
    const sanitized = sanitizeScheduleMatrix([[99, -1]])
    expect(sanitized).toHaveLength(7)
    expect(sanitized[0]).toHaveLength(24)
    expect(sanitized[0][0]).toBe(0)
  })
})
