export default function AdminLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat panel pengurus"
      className="flex min-h-[100dvh] w-full flex-1 bg-canvas"
    >
      <div className="hidden w-[260px] shrink-0 border-r border-hairline bg-subtle p-5 lg:block">
        <div className="h-10 w-40 animate-pulse rounded-xl bg-surface" />
        <div className="mt-8 space-y-2.5">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-11 animate-pulse rounded-xl bg-surface/70"
            />
          ))}
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-[1160px] flex-1 flex-col gap-6 px-4 pt-6 pb-24 sm:px-8 sm:pt-8">
        <div className="space-y-2 border-b border-hairline pb-5">
          <div className="h-7 w-56 animate-pulse rounded-lg bg-subtle" />
          <div className="h-4 w-72 max-w-full animate-pulse rounded-lg bg-subtle" />
        </div>
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-28 animate-pulse rounded-[20px] border border-hairline bg-surface"
            />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-[20px] border border-hairline bg-surface" />
      </div>
    </div>
  );
}
