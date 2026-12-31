/** Program hangi işletim sisteminde çalışıyor; tuş adları ve başlık çubuğu buna göre değişir. */
export const MAC = navigator.userAgent.includes('Macintosh'), WINDOWS = navigator.userAgent.includes('Windows')
/** Mac'te Command, diğerlerinde Ctrl. */
export const ctl = (e: { ctrlKey: boolean; metaKey: boolean }) => (MAC ? e.metaKey : e.ctrlKey)
/** Metindeki tuş adları Mac'te Mac işaretleriyle yazılır. */
export const keyText = (t: string, mac = MAC) => (mac ? t.replace(/\bCtrl\b/g, '⌘').replace(/\bAlt\b/g, '⌥').replace(/\bShift\b/g, '⇧') : t)
