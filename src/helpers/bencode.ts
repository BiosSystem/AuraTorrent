export interface TorrentPreviewFile {
  path: string
  length: number
}

export interface TorrentPreview {
  fileName: string
  name: string
  totalSize: number
  pieceLength: number
  comment?: string
  trackers: string[]
  files: TorrentPreviewFile[]
}

interface BencodeDict {
  [key: string]: BencodeValue
}
type BencodeValue = number | Uint8Array | BencodeValue[] | BencodeDict

const utf8Decoder = new TextDecoder('utf-8')

function isBytes(val: unknown): val is Uint8Array {
  return val instanceof Uint8Array || Object.prototype.toString.call(val) === '[object Uint8Array]'
}

function decodeString(bytes: Uint8Array): string {
  return utf8Decoder.decode(bytes)
}

export function decodeBencode(input: Uint8Array): BencodeValue {
  let offset = 0

  function parse(): BencodeValue {
    if (offset >= input.length) throw new Error('Unexpected end of bencode input')
    const byte = input[offset]

    // Integer: i<number>e
    if (byte === 0x69) {
      offset++
      const end = input.indexOf(0x65, offset)
      if (end === -1) throw new Error('Unterminated bencode integer')
      const numStr = decodeString(input.subarray(offset, end))
      offset = end + 1
      const num = Number(numStr)
      if (!Number.isFinite(num)) throw new Error('Invalid bencode integer')
      return num
    }

    // List: l<items>e
    if (byte === 0x6c) {
      offset++
      const list: BencodeValue[] = []
      while (offset < input.length && input[offset] !== 0x65) {
        list.push(parse())
      }
      if (input[offset] !== 0x65) throw new Error('Unterminated bencode list')
      offset++
      return list
    }

    // Dict: d<key><val>e
    if (byte === 0x64) {
      offset++
      const dict: Record<string, BencodeValue> = Object.create(null) as Record<string, BencodeValue>
      while (offset < input.length && input[offset] !== 0x65) {
        const keyRaw = parse()
        if (!isBytes(keyRaw)) throw new Error('Bencode dict key must be byte string')
        const key = decodeString(keyRaw)
        const val = parse()
        if (key !== '__proto__' && key !== 'constructor' && key !== 'prototype') {
          dict[key] = val
        }
      }
      if (input[offset] !== 0x65) throw new Error('Unterminated bencode dict')
      offset++
      return dict
    }

    // Byte string: <len>:<bytes>
    const colon = input.indexOf(0x3a, offset)
    if (colon === -1) throw new Error('Invalid bencode byte string')
    const len = Number(decodeString(input.subarray(offset, colon)))
    if (!Number.isInteger(len) || len < 0 || colon + 1 + len > input.length) {
      throw new Error('Invalid bencode byte string length')
    }
    const start = colon + 1
    offset = start + len
    return input.subarray(start, offset)
  }

  return parse()
}

export async function parseTorrentFile(file: File): Promise<TorrentPreview | null> {
  try {
    const buffer = new Uint8Array(await file.arrayBuffer())
    const root = decodeBencode(buffer)
    if (!root || typeof root !== 'object' || Array.isArray(root) || isBytes(root)) {
      return null
    }

    const info = root.info
    if (!info || typeof info !== 'object' || Array.isArray(info) || isBytes(info)) {
      return null
    }

    const name = isBytes(info.name) ? decodeString(info.name) : file.name
    const pieceLength = typeof info['piece length'] === 'number' ? info['piece length'] : 0
    const comment = isBytes(root.comment) ? decodeString(root.comment) : undefined

    const trackers = new Set<string>()
    if (isBytes(root.announce)) {
      const url = decodeString(root.announce).trim()
      if (url) trackers.add(url)
    }
    if (Array.isArray(root['announce-list'])) {
      for (const tier of root['announce-list']) {
        if (Array.isArray(tier)) {
          for (const item of tier) {
            if (isBytes(item)) {
              const url = decodeString(item).trim()
              if (url) trackers.add(url)
            }
          }
        }
      }
    }

    const files: TorrentPreviewFile[] = []
    if (Array.isArray(info.files)) {
      for (const entry of info.files) {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry) || isBytes(entry)) continue
        const length = typeof entry.length === 'number' ? entry.length : 0
        const pathParts = Array.isArray(entry.path) ? entry.path.filter(isBytes).map(decodeString) : []
        if (pathParts.length > 0) {
          files.push({ path: pathParts.join('/'), length })
        }
      }
    } else if (typeof info.length === 'number') {
      files.push({ path: name, length: info.length })
    }

    const totalSize = files.reduce((sum, f) => sum + f.length, 0)
    return {
      fileName: file.name,
      name,
      totalSize,
      pieceLength,
      comment,
      trackers: Array.from(trackers),
      files,
    }
  } catch {
    return null
  }
}
