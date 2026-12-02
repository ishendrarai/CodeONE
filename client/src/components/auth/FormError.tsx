import { AlertCircle } from 'lucide-react';

export interface FormErrorProps {
  title?: string;
  message?: string;
}

export default function FormError({ title, message }: FormErrorProps) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
      <div className="space-y-0.5">
        {title && <p className="font-semibold text-red-800">{title}</p>}
        <p>{message}</p>
      </div>
    </div>
  );
}
