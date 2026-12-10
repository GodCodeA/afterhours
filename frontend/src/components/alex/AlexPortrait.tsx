import { useState } from 'react'

interface AlexPortraitProps {
  compact?: boolean
}

export function AlexPortrait({ compact = false }: AlexPortraitProps) {
  const [unavailable, setUnavailable] = useState(false)

  if (unavailable) {
    return (
      <div
        aria-label="Alex portrait unavailable"
        className={`portrait-fallback flex h-full w-full flex-col items-center justify-center gap-2 text-muted ${compact ? 'text-[9px]' : 'text-xs'}`}
        role="img"
      >
        <span className="font-editorial text-4xl text-accent/70">A</span>
        {!compact && <span>PORTRAIT UNAVAILABLE</span>}
      </div>
    )
  }

  return (
    <img
      alt="Alex"
      className="h-full w-full object-cover object-center"
      onError={() => setUnavailable(true)}
      src="/images/alex.png"
    />
  )
}
