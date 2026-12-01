/** True on iPhone, iPad and iPadOS (which reports itself as a Mac but has touch support). */
export function isIosDevice(ua: string, maxTouchPoints: number) {
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1)
}
