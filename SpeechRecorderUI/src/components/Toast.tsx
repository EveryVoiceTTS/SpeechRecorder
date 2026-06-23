import { useEffect } from "react";

interface ToastProps {
  title?: string;
  message: string | string[];
  onClose?: () => void;
  duration?: number;
  canClose?: boolean;
}

export function Toast({
  title,
  message,
  onClose = () => {},
  duration = 4000,
  canClose = true,
}: ToastProps) {
  useEffect(() => {
    if (!canClose) return;

    const timer = setTimeout(onClose, duration);
    return () => clearTimeout(timer);
  }, [onClose, duration, canClose]);

  const messages = Array.isArray(message) ? message : [message];
  const hasMultiple = messages.length > 1;

  return (
    <div className="fixed top-0 left-0 right-0 z-50 flex items-start justify-between bg-red-700 px-6 py-4 text-white shadow-md transition-transform duration-300 ease-in-out">
      <div className="flex-1 flex flex-col items-center text-sm">
        {title && <h4 className="font-bold mb-1 text-center">{title}</h4>}

        <div className="font-medium">
          {hasMultiple ? (
            <ul className="list-disc text-left space-y-1">
              {messages.map((msg, index) => (
                <li key={index}>{msg}</li>
              ))}
            </ul>
          ) : (
            <span>{messages[0]}</span>
          )}
        </div>
      </div>

      {canClose && (
        <button
          onClick={onClose}
          className="text-white/80 hover:text-white text-xs font-bold focus:outline-none p-1 ml-4"
          aria-label="Close notification"
        >
          ✕
        </button>
      )}
    </div>
  );
}
