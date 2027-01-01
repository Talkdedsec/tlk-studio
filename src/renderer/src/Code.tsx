import { memo, useMemo } from 'react'
import { tokens } from './highlight'
export const Code = memo(({ text, lang }: { text: string; lang?: string }) => { const l = useMemo(() => tokens(text, lang), [text, lang]); return <code>{l.map((t, i) => (t.c ? <span key={i} className={`k-${t.c}`}>{t.t}</span> : t.t))}</code> })
