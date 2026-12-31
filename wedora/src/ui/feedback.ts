import { create } from 'zustand';

interface Confirm {
  title: string;
  body?: string;
  action: string;
  danger?: boolean;
  onYes: () => void;
}
interface Feedback {
  toast: string | null;
  confirm: Confirm | null;
}
export const useFeedback = create<Feedback>(() => ({ toast: null, confirm: null }));

let timer: ReturnType<typeof setTimeout> | undefined;
export function toast(text: string): void {
  clearTimeout(timer);
  useFeedback.setState({ toast: text });
  timer = setTimeout(() => useFeedback.setState({ toast: null }), 3200);
}
export const confirm = (c: Confirm) => useFeedback.setState({ confirm: c });
export const closeConfirm = () => useFeedback.setState({ confirm: null });

/** Cihaz işlemlerinin (paylaş, yazdır, kamera) hatası sessizce kaybolmasın. */
export async function attempt(run: () => Promise<string | null | void>, failure: string): Promise<void> {
  try {
    const message = await run();
    if (message) toast(message);
  } catch {
    toast(failure);
  }
}
