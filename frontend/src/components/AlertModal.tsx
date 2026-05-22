import React from 'react';
import { useAlertStore } from '../store/alertStore';
import { useSettingsStore } from '../store/settingsStore';
import { translations } from '../i18n/translations';
import { AlertCircle, HelpCircle, Info, X } from 'lucide-react';

export const AlertModal = () => {
  const { isOpen, message, title, isConfirm, confirmLabel, cancelLabel, onConfirm, onCancel, close } = useAlertStore();
  const { language } = useSettingsStore();
  const t = translations[language];

  if (!isOpen) return null;

  const defaultTitle = isConfirm 
    ? (language === 'ru' ? 'Подтверждение действия' : 'Confirm Action')
    : (language === 'ru' ? 'Уведомление' : 'Notification');

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      if (!isConfirm) {
        close();
      } else {
        onCancel();
      }
    }
  };

  return (
    <div 
      className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-[9999]"
      onClick={handleBackdropClick}
    >
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-gray-100 dark:border-gray-700 transform transition-all animate-in fade-in zoom-in duration-200">
        <div className="p-6">
          <div className="flex items-start gap-4">
            <div className={`p-3 rounded-xl flex-shrink-0 ${
              isConfirm 
                ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400' 
                : 'bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400'
            }`}>
              {isConfirm ? <HelpCircle size={24} /> : <Info size={24} />}
            </div>
            <div className="flex-1 space-y-1">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                {title || defaultTitle}
              </h3>
              <p className="text-sm text-gray-600 dark:text-gray-300 whitespace-pre-line leading-relaxed">
                {message}
              </p>
            </div>
          </div>

          <div className="mt-6 flex gap-3 justify-end">
            {isConfirm && (
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-750 text-gray-700 dark:text-gray-300 rounded-xl font-medium transition duration-150 text-sm"
              >
                {cancelLabel === 'Cancel' && language === 'ru' ? 'Отмена' : cancelLabel}
              </button>
            )}
            <button
              type="button"
              onClick={onConfirm}
              className={`px-5 py-2 text-white rounded-xl font-medium transition duration-150 text-sm shadow-sm ${
                isConfirm
                  ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/10'
                  : 'bg-blue-600 hover:bg-blue-700 shadow-blue-600/10'
              }`}
            >
              {confirmLabel === 'OK' && language === 'ru' ? 'ОК' : (confirmLabel === 'Confirm' && language === 'ru' ? 'Подтвердить' : confirmLabel)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
