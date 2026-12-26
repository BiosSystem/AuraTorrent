export type CategoryShareLimitsMode = 'Default' | 'MatchAny' | 'MatchAll'

export default interface Category {
  name: string
  savePath: string
  downloadPathEnabled?: boolean
  downloadPath?: string
  download_path?: string | boolean | undefined
  ratioLimit?: number
  seedingTimeLimit?: number
  inactiveSeedingTimeLimit?: number
  shareLimitsMode?: CategoryShareLimitsMode
}
