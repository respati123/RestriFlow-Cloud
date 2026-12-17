import { useEffect, useLayoutEffect, useRef, useState } from 'react'

export interface PickerVariant {
  id: string
  label: string
}

export function Picker({
  variants,
  activeIndex,
  onSelect,
  onReplay,
  showReplay = true,
}: {
  variants: PickerVariant[]
  activeIndex: number
  onSelect: (index: number) => void
  onReplay: () => void
  showReplay?: boolean
}) {
  const pickerRef = useRef<HTMLElement>(null)
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([])
  const [highlightStyle, setHighlightStyle] = useState<{ width: number; x: number }>({ width: 0, x: 0 })
  const [ready, setReady] = useState(false)

  useLayoutEffect(() => {
    const el = itemRefs.current[activeIndex]
    if (!el) return
    setHighlightStyle({ width: el.offsetWidth, x: el.offsetLeft })
  }, [activeIndex, variants.length])

  useEffect(() => {
    const onResize = () => {
      const el = itemRefs.current[activeIndex]
      if (!el) return
      setHighlightStyle({ width: el.offsetWidth, x: el.offsetLeft })
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [activeIndex])

  useEffect(() => {
    let raf1 = 0
    let raf2 = 0
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setReady(true))
    })
    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const num = Number.parseInt(e.key, 10)
      if (num >= 1 && num <= variants.length) {
        onSelect(num - 1)
      } else if (e.key === 'ArrowRight') {
        onSelect((activeIndex + 1) % variants.length)
      } else if (e.key === 'ArrowLeft') {
        onSelect((activeIndex - 1 + variants.length) % variants.length)
      } else if ((e.key === 'r' || e.key === 'R') && showReplay) {
        onReplay()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [activeIndex, onReplay, onSelect, showReplay, variants.length])

  return (
    <nav ref={pickerRef} className="proto-picker" aria-label="Prototype variants" data-ready={ready ? '' : undefined}>
      <span
        className="proto-picker-highlight"
        aria-hidden="true"
        style={{
          width: `${highlightStyle.width}px`,
          transform: `translateX(${highlightStyle.x}px)`,
        }}
      />
      {variants.map((variant, i) => {
        const active = i === activeIndex
        return (
          <button
            key={variant.id}
            ref={(el) => {
              itemRefs.current[i] = el
            }}
            type="button"
            className="proto-picker-item"
            data-active={active ? '' : undefined}
            aria-current={active ? 'true' : undefined}
            onClick={() => onSelect(i)}
          >
            {variant.label}
          </button>
        )
      })}
      {showReplay && (
        <>
          <span className="proto-picker-divider" aria-hidden="true" />
          <button type="button" className="proto-picker-item proto-picker-replay" aria-label="Replay animation (R)" onClick={onReplay}>
            ↻
          </button>
        </>
      )}
    </nav>
  )
}
