export default function PortalLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat laporan keuangan"
      className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-6 px-4 pt-5 pb-24 sm:px-6 sm:pt-6"
    >
      <div className="h-16 animate-pulse rounded-2xl border border-hairline bg-surface" />
      <div className="space-y-2">
        <div className="h-7 w-64 animate-pulse rounded-lg bg-subtle" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded-lg bg-subtle" />
      </div>
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <div className="h-44 animate-pulse rounded-[20px] border border-hairline bg-surface" />
          <div className="h-72 animate-pulse rounded-[20px] border border-hairline bg-surface" />
        </div>
        <div className="space-y-5 lg:col-span-5">
          <div className="grid grid-cols-2 gap-4">
            <div className="h-32 animate-pulse rounded-[20px] border border-hairline bg-surface" />
            <div className="h-32 animate-pulse rounded-[20px] border border-hairline bg-surface" />
          </div>
          <div className="h-28 animate-pulse rounded-[20px] border border-hairline bg-surface" />
          <div className="h-56 animate-pulse rounded-[20px] bg-brand/15" />
        </div>
      </div>
    </div>
  );
}
