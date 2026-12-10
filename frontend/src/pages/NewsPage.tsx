import { useNews } from '../hooks/useNews'

function formatPublicationDate(value: string | null): string | null {
  if (!value) {
    return null
  }

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return null
  }

  return new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeZone: 'Asia/Tokyo',
  }).format(date)
}

function getSafeArticleUrl(value: string): string | null {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password) {
      return null
    }
    return url.toString()
  } catch {
    return null
  }
}

export function NewsPage() {
  const { error, loading, refresh, refreshing, response } = useNews()
  const articles = response?.news ?? []

  return (
    <div
      aria-busy={loading || refreshing}
      className="min-h-0 flex-1 overflow-y-auto px-5 py-7 md:px-8 md:py-9"
    >
      <div className="mx-auto w-full max-w-[900px]">
        <header className="mb-8 flex items-end justify-between gap-5">
          <div>
            <p className="font-mono text-[9px] tracking-[0.2em] text-muted">
              {response?.source.toUpperCase() ?? 'JAPAN / WORLD'}
            </p>
            <h1 className="mt-3 font-editorial text-4xl text-paper md:text-5xl">
              News
            </h1>
            <p className="mt-2 text-sm text-muted">
              The latest stories from Japan.
            </p>
          </div>
          <button
            aria-label={refreshing ? 'Refreshing news' : 'Refresh news'}
            className="mb-1 inline-flex shrink-0 items-center gap-2 border border-line px-3 py-2 text-xs text-paper transition-colors hover:border-accent/60 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={loading || refreshing}
            onClick={() => void refresh()}
            type="button"
          >
            <svg
              aria-hidden="true"
              className={`size-4 ${refreshing ? 'animate-spin' : ''}`}
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.5"
              viewBox="0 0 24 24"
            >
              <path d="M20 7v5h-5M4 17v-5h5" />
              <path d="M5.6 9a7 7 0 0 1 11.6-2L20 12M4 12l2.8 5a7 7 0 0 0 11.6-2" />
            </svg>
            <span>{refreshing ? 'Refreshing' : 'Refresh'}</span>
          </button>
        </header>

        {error && response && (
          <div
            className="mb-5 flex flex-wrap items-center justify-between gap-3 border border-rose-300/20 bg-rose-300/5 px-4 py-3"
            role="status"
          >
            <p className="text-sm text-paper/80">
              Could not refresh the latest news. Showing the last loaded
              articles.
            </p>
            <button
              className="text-xs text-accent underline decoration-accent/40 underline-offset-4"
              onClick={() => void refresh()}
              type="button"
            >
              Try again
            </button>
          </div>
        )}

        {loading && !response ? (
          <div
            aria-label="Loading news"
            className="flex min-h-[40vh] items-center justify-center gap-3 text-sm text-muted"
            role="status"
          >
            <span className="size-4 animate-spin rounded-full border border-accent/30 border-t-accent" />
            Gathering the latest stories…
          </div>
        ) : error && !response ? (
          <section className="flex min-h-[40vh] flex-col items-center justify-center gap-4 text-center">
            <h2 className="font-editorial text-3xl text-paper">
              News unavailable
            </h2>
            <p className="max-w-md text-sm leading-6 text-muted">{error}</p>
            <button
              className="rounded-full border border-line px-4 py-2 text-xs text-paper transition-colors hover:border-accent/60"
              onClick={() => void refresh()}
              type="button"
            >
              Try again
            </button>
          </section>
        ) : response && articles.length === 0 ? (
          <section className="flex min-h-[40vh] flex-col items-center justify-center text-center">
            <h2 className="font-editorial text-3xl text-paper">
              No stories right now
            </h2>
            <p className="mt-3 max-w-sm text-sm leading-6 text-muted">
              There are no news articles available from {response.source} at
              the moment.
            </p>
          </section>
        ) : (
          response && (
            <section aria-label="Latest news articles">
              <div className="mb-4 flex items-center justify-between">
                <p className="font-mono text-[9px] tracking-[0.16em] text-accent/75">
                  LATEST DISPATCHES
                </p>
                <p className="font-mono text-[9px] text-muted/60">
                  {response.count} STORIES
                </p>
              </div>
              <ol className="border-t border-line">
                {articles.map((article, index) => {
                  const articleUrl = getSafeArticleUrl(article.link)
                  const publishedAt = formatPublicationDate(
                    article.publishedAt,
                  )

                  return (
                    <li
                      className="grid gap-3 border-b border-line py-6 md:grid-cols-[56px_minmax(0,1fr)_auto] md:gap-6 md:py-7"
                      key={`${article.link || article.title}-${index}`}
                    >
                      <span className="hidden pt-1 font-mono text-[10px] text-muted/50 md:block">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <article>
                        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="font-mono text-[9px] tracking-[0.16em] text-accent/80">
                            {article.source.trim() || response.source}
                          </span>
                          <span aria-hidden="true" className="text-line">
                            /
                          </span>
                          <time className="font-mono text-[9px] text-muted">
                            {publishedAt ?? 'Publication date unavailable'}
                          </time>
                        </div>
                        <h2 className="max-w-3xl font-editorial text-2xl leading-snug text-paper md:text-3xl">
                          {article.title}
                        </h2>
                        {article.description.trim() && (
                          <p className="mt-3 max-w-3xl text-sm leading-6 text-paper/65">
                            {article.description}
                          </p>
                        )}
                      </article>
                      {articleUrl ? (
                        <a
                          className="mt-1 inline-flex h-fit items-center gap-2 text-xs text-muted transition-colors hover:text-accent md:mt-0"
                          href={articleUrl}
                          rel="noopener noreferrer"
                          target="_blank"
                        >
                          Original story
                          <svg
                            aria-hidden="true"
                            className="size-3"
                            fill="none"
                            stroke="currentColor"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="1.5"
                            viewBox="0 0 24 24"
                          >
                            <path d="M14 5h5v5M19 5l-9 9" />
                            <path d="M18 13v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
                          </svg>
                        </a>
                      ) : (
                        <span className="mt-1 text-xs text-muted/50 md:mt-0">
                          Original link unavailable
                        </span>
                      )}
                    </li>
                  )
                })}
              </ol>
            </section>
          )
        )}
      </div>
    </div>
  )
}
