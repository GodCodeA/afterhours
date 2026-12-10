interface CharacterRefreshNoticeProps {
  refreshing: boolean
  error: string | null
  onRetry: () => void
}

export function CharacterRefreshNotice({
  refreshing,
  error,
  onRetry,
}: CharacterRefreshNoticeProps) {
  if (refreshing) {
    return (
      <p
        className="border-b border-line px-5 py-2 text-center text-xs text-muted md:px-8"
        role="status"
      >
        Refreshing Alex’s character details…
      </p>
    )
  }

  if (!error) {
    return null
  }

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 border-b border-rose-300/20 bg-rose-300/5 px-5 py-3 md:px-8"
      role="alert"
    >
      <p className="text-xs text-paper/80">
        Could not refresh Alex’s character details. Showing the last loaded
        information. {error}
      </p>
      <button
        className="text-xs text-accent underline decoration-accent/40 underline-offset-4"
        onClick={onRetry}
        type="button"
      >
        Try again
      </button>
    </div>
  )
}
