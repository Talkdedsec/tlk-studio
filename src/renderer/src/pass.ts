/** Kartın içindeyken de çalışan, zararsız kısayollar. Kart sahte tuş yollasa bile başka iş yaptıramaz. */
export const PASS = ['palette', 'full', 'next', 'prev', 'jump', 'prefs']
export const passOf = (k: unknown, combo: (e: KeyboardEvent) => string, keyOf: (id: string) => string) => {
  if (!k || typeof (k as KeyboardEvent).key !== 'string') return
  const { key, ctrlKey, metaKey, altKey, shiftKey } = k as KeyboardEvent, c = combo({ key, ctrlKey: !!ctrlKey, metaKey: !!metaKey, altKey: !!altKey, shiftKey: !!shiftKey } as KeyboardEvent)
  return c ? PASS.find((id) => keyOf(id) === c) : undefined
}
/** Kurulu kartlardan en eskiyi söker; ekrandakilere ve içi kullanılan kartlara dokunmaz. */
export const trim = (had: Set<string>, shown: Set<string>, played: string[], max: number) => { for (const i of [...had]) { if (had.size <= Math.max(max, shown.size)) break; if (!shown.has(i) && !played.includes(i)) had.delete(i) } }
