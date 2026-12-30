export default function RencanaLoading() {
  return (
    <main className="min-h-screen px-4 pt-6 pb-28 bg-slate-50 animate-pulse">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full bg-slate-200" />
          <div className="space-y-1.5">
            <div className="w-20 h-4 rounded-full bg-slate-200" />
            <div className="w-36 h-2.5 rounded-full bg-slate-200" />
          </div>
        </div>
        <div className="w-28 h-8 rounded-full bg-slate-200" />
      </div>

      <div className="h-44 rounded-3xl bg-slate-200 mb-4" />
      <div className="h-16 rounded-3xl bg-white mb-4 shadow-sm" />
      <div className="h-28 rounded-3xl bg-white mb-4 shadow-sm" />
      <div className="h-40 rounded-3xl bg-white shadow-sm" />
    </main>
  );
}