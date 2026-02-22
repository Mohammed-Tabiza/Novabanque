import { NotificationType } from "@/types/banking";

interface NotificationProps {
  message: string;
  type: Exclude<NotificationType, null>;
}

const styleByType: Record<Exclude<NotificationType, null>, string> = {
  success: "border-emerald-500/50 bg-emerald-500/10 text-emerald-200",
  error: "border-rose-500/50 bg-rose-500/10 text-rose-200",
  info: "border-sky-500/50 bg-sky-500/10 text-sky-200",
};

export function Notification({ message, type }: NotificationProps) {
  return (
    <div className="pointer-events-none fixed right-6 top-6 z-50">
      <div className={`rounded-lg border px-4 py-3 text-sm shadow-lg ${styleByType[type]}`}>
        {message}
      </div>
    </div>
  );
}