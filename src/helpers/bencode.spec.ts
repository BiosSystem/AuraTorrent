import { describe, expect, it } from 'vitest'
import { decodeBencode, parseTorrentFile } from './bencode'

const encoder = new TextEncoder()

describe('bencode .torrent parser', () => {
  it('decodes integers, byte strings, lists, and dicts safely', () => {
    const raw = encoder.encode('d4:name5:hello4:size i1024e4:listl1:a1:bee'.replace(' ', ''))
    const decoded = decodeBencode(raw) as Record<string, unknown>
    expect(decoded.size).toBe(1024)
    expect(Array.isArray(decoded.list)).toBe(true)
  })

  it('parses single-file and multi-file .torrent previews', async () => {
    const multiTorrent =
      'd8:announce24:https://tracker.test/ann7:comment10:Test batch4:infod5:filesld6:lengthi1000e4:pathl4:docs9:readme.mdeed6:lengthi5000e4:pathl5:video9:movie.mkveee4:name10:My Release12:piece lengthi262144eee'
    const file = new File([encoder.encode(multiTorrent)], 'my-release.torrent', { type: 'application/x-bittorrent' })
    const preview = await parseTorrentFile(file)

    expect(preview).not.toBeNull()
    expect(preview?.name).toBe('My Release')
    expect(preview?.totalSize).toBe(6000)
    expect(preview?.pieceLength).toBe(262144)
    expect(preview?.comment).toBe('Test batch')
    expect(preview?.trackers).toEqual(['https://tracker.test/ann'])
    expect(preview?.files).toEqual([
      { path: 'docs/readme.md', length: 1000 },
      { path: 'video/movie.mkv', length: 5000 },
    ])
  })

  it('returns null gracefully on corrupted files', async () => {
    const badFile = new File([encoder.encode('not-a-torrent')], 'broken.torrent')
    expect(await parseTorrentFile(badFile)).toBeNull()
  })
})
