"use client";

interface NexCardProps {
  title: string;
  message: string;
  onNavigate?: () => void;
}

export function NexCard({ title, message, onNavigate }: NexCardProps) {
  return (
    <div className="glass-card w-[320px] rounded-lg p-4">
      <p className="text-xs uppercase tracking-wide text-slate-400">Assistant card</p>
      <p className="mt-1 text-lg font-semibold text-slate-100">{title}</p>
      <p className="mt-2 text-sm text-slate-200">{message}</p>

      {onNavigate && (
        <button
          type="button"
          className="btn-primary mt-3 rounded px-3 py-2 text-xs"
          onClick={onNavigate}
        >
          Ouvrir
        </button>
      )}
    </div>
  );
}