interface SectionPageProps {
  eyebrow: string
  title: string
}

export function SectionPage({ eyebrow, title }: SectionPageProps) {
  return (
    <section className="flex min-h-0 flex-1 flex-col px-6 py-8 md:px-10 md:py-10">
      <p className="font-mono text-[9px] tracking-[0.2em] text-accent/80">
        {eyebrow}
      </p>
      <h1 className="mt-4 font-editorial text-4xl text-paper md:text-5xl">
        {title}
      </h1>
      <p className="mt-3 max-w-md text-sm leading-6 text-muted">
        This section is ready for implementation.
      </p>
    </section>
  )
}
