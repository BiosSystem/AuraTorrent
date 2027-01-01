/**
 * Check if user is on Windows
 */

/**
 * Check if user is on MAC
 */
export const isMac = window.navigator.userAgent.toLowerCase().includes('mac')

/**
 * Check Ctrl/Cmd key
 */
export function doesCommand(e: { metaKey: boolean; ctrlKey: boolean }): boolean {
  return isMac ? e.metaKey : e.ctrlKey
}

export function openLink(link: string) {
  window.open(link, '_blank', 'noreferrer')
}

export function downloadFile(filename: string, blob: Blob) {
  const href = window.URL.createObjectURL(blob)
  const el = Object.assign(document.createElement('a'), { href, download: filename, style: { opacity: '0' } })
  document.body.appendChild(el)
  el.click()
  el.remove()
}
