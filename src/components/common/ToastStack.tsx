import { useEffect } from 'react';
import { AlertCircle, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react';
import { useKanbanStore, type UIToast } from '../../store/useKanbanStore';

function ToastItem({ toast }: { toast: UIToast }) {
  const dismissToast = useKanbanStore((state) => state.dismissToast);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      dismissToast(toast.id);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [dismissToast, toast.id]);

  const iconMap = {
    info: <Info size={15} strokeWidth={1.5} className="text-[#5B5BD6]" />,
    success: <CheckCircle2 size={15} strokeWidth={1.5} className="text-[#047857]" />,
    warning: <ShieldAlert size={15} strokeWidth={1.5} className="text-[#B45309]" />,
    error: <AlertCircle size={15} strokeWidth={1.5} className="text-[#BE123C]" />,
  };

  return (
    <div
      className="panel-float flex w-[340px] items-start gap-2.5 rounded-[12px] bg-white/95 px-3.5 py-3 backdrop-blur-md"
      role="status"
    >
      <div className="mt-0.5 shrink-0">{iconMap[toast.tone]}</div>
      <div className="min-w-0 flex-1">
        <div className="text-[12.5px] font-semibold text-[#18181B]">{toast.title}</div>
        {toast.detail ? (
          <div className="mt-0.5 text-[11.5px] leading-relaxed text-[#52525B]">
            {toast.detail}
          </div>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => dismissToast(toast.id)}
        className="rounded-md p-0.5 text-[#8E8E9A] hover:bg-black/[0.05] hover:text-[#18181B]"
        aria-label="关闭通知"
      >
        <X size={13} strokeWidth={1.5} />
      </button>
    </div>
  );
}

export function ToastStack() {
  const toasts = useKanbanStore((state) => state.toasts);
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed right-5 bottom-5 z-50 flex flex-col gap-2">
      {toasts.map((toast) => (
        <div key={toast.id} className="pointer-events-auto">
          <ToastItem toast={toast} />
        </div>
      ))}
    </div>
  );
}
