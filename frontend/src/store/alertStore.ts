import { create } from 'zustand';

interface AlertState {
  isOpen: boolean;
  message: string;
  title: string;
  isConfirm: boolean;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  alert: (message: string, title?: string, confirmLabel?: string) => Promise<boolean>;
  confirm: (message: string, title?: string, confirmLabel?: string, cancelLabel?: string) => Promise<boolean>;
  close: () => void;
}

export const useAlertStore = create<AlertState>((set) => ({
  isOpen: false,
  message: '',
  title: '',
  isConfirm: false,
  confirmLabel: 'OK',
  cancelLabel: 'Cancel',
  onConfirm: () => {},
  onCancel: () => {},
  alert: (message, title = '', confirmLabel = 'OK') => {
    return new Promise((resolve) => {
      set({
        isOpen: true,
        message,
        title: title || '',
        isConfirm: false,
        confirmLabel,
        onConfirm: () => {
          set({ isOpen: false });
          resolve(true);
        },
        onCancel: () => {
          set({ isOpen: false });
          resolve(false);
        }
      });
    });
  },
  confirm: (message, title = '', confirmLabel = 'Confirm', cancelLabel = 'Cancel') => {
    return new Promise((resolve) => {
      set({
        isOpen: true,
        message,
        title: title || '',
        isConfirm: true,
        confirmLabel,
        cancelLabel,
        onConfirm: () => {
          set({ isOpen: false });
          resolve(true);
        },
        onCancel: () => {
          set({ isOpen: false });
          resolve(false);
        }
      });
    });
  },
  close: () => set({ isOpen: false }),
}));
