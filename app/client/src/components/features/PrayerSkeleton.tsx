export default function PrayerSkeleton() {
  return (
    <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1.5">
          <div className="skeleton h-5 w-40" />
          <div className="skeleton h-3 w-24" />
        </div>
        <div className="skeleton h-3 w-12" />
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="skeleton h-3.5 w-full" />
        <div className="skeleton h-3.5 w-5/6" />
        <div className="skeleton h-3.5 w-4/6" />
      </div>
      <div className="flex items-center justify-between pt-1 border-t border-border/50">
        <div className="skeleton h-3 w-20" />
        <div className="skeleton h-8 w-28 rounded-lg" />
      </div>
    </div>
  );
}
