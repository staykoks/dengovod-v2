import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { useAuthStore } from '../store/authStore';
import { Save, Download, Upload, User, Settings as SettingsIcon, Bell, Lock, FileText, Image, Mail, CheckCircle, AlertCircle, Loader } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useSettingsStore } from '../store/settingsStore';
import { useAlertStore } from '../store/alertStore';
import { translations } from '../i18n/translations';

const Settings = () => {
  const { user, updateUser } = useAuthStore();
  const [activeTab, setActiveTab] = useState('profile');
  const { register, handleSubmit, setValue, reset, watch } = useForm();
  const { language } = useSettingsStore();
  const alertCustom = useAlertStore(s => s.alert);
  const t = translations[language];
  
  // States for export
  const [exportStart, setExportStart] = useState('');
  const [exportEnd, setExportEnd] = useState('');

  // States for password form
  const [passError, setPassError] = useState('');
  
  // States for Notifications and Email Reporting
  const [notifState, setNotifState] = useState({
      report_email: '',
      report_email_verified: false,
      monthly_report_enabled: false
  });
  const [notifLoading, setNotifLoading] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [simulatedCode, setSimulatedCode] = useState('');
  const [sendingReport, setSendingReport] = useState(false);
  const [notifError, setNotifError] = useState('');
  const [notifSuccess, setNotifSuccess] = useState('');

  const fetchNotifications = async () => {
      try {
          setNotifLoading(true);
          setNotifError('');
          const res = await api.get('/settings/notifications');
          setNotifState(res.data);
          setEmailInput(res.data.report_email || '');
      } catch (e: any) {
          console.error("Failed to load notifications preferences", e);
      } finally {
          setNotifLoading(false);
      }
  };

  useEffect(() => {
      if (activeTab === 'notifications') {
          fetchNotifications();
      }
  }, [activeTab]);

  const handleRequestCode = async (e: React.FormEvent) => {
      e.preventDefault();
      setNotifError('');
      setNotifSuccess('');
      setSimulatedCode('');
      try {
          const res = await api.post('/settings/verify_email_request', { email: emailInput });
          setCodeSent(true);
          if (res.data.simulated) {
              setSimulatedCode(res.data.code);
              setNotifSuccess(res.data.msg);
          } else {
              setNotifSuccess(t.codeSent || "Verification code sent!");
          }
      } catch (err: any) {
          setNotifError(err.response?.data?.msg || "Failed to request code");
      }
  };

  const handleConfirmCode = async (e: React.FormEvent) => {
      e.preventDefault();
      setNotifError('');
      setNotifSuccess('');
      try {
          const res = await api.post('/settings/verify_email_confirm', { code: verificationCode });
          setNotifState(prev => ({
              ...prev,
              report_email: res.data.report_email,
              report_email_verified: true
          }));
          setCodeSent(false);
          setVerificationCode('');
          setSimulatedCode('');
          setNotifSuccess(t.verifiedSuccess || "Email verified successfully!");
      } catch (err: any) {
          setNotifError(err.response?.data?.msg || "Incorrect or expired code");
      }
  };

  const handleToggleReport = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const checked = e.target.checked;
      setNotifError('');
      setNotifSuccess('');
      try {
          await api.post('/settings/save_notifications', { monthly_report_enabled: checked });
          setNotifState(prev => ({ ...prev, monthly_report_enabled: checked }));
          setNotifSuccess(t.savedSuccess || "Preferences saved!");
      } catch (err: any) {
          setNotifError(err.response?.data?.msg || "Failed to save notifications preferences");
      }
  };

  const handleSendReportNow = async () => {
      setNotifError('');
      setNotifSuccess('');
      setSendingReport(true);
      try {
          const res = await api.post(`/settings/send_report_now?lang=${language}`);
          setNotifSuccess(res.data.msg || "Report sent!");
      } catch (err: any) {
          setNotifError(err.response?.data?.msg || "Failed to send report");
      } finally {
          setSendingReport(false);
      }
  };
  
  useEffect(() => {
    if (user) {
        setValue('name', user.name);
        setValue('base_currency', user.currency || 'RUB');
    }
  }, [user]);

  const onProfileUpdate = async (data: any) => {
    try {
        setPassError('');
        const res = await api.put('/settings/profile', data);
        updateUser({
            name: res.data.user.name,
            currency: res.data.user.currency
        });
        alertCustom(t.saveChanges + "!");
        // Clear password fields on success
        setValue('old_password', '');
        setValue('new_password', '');
    } catch (e: any) { 
        setPassError(e.response?.data?.msg || "Failed to update"); 
    }
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>, endpoint: string, updateKey: string) => {
      if (!e.target.files?.[0]) return;
      const formData = new FormData();
      formData.append('file', e.target.files[0]);
      try {
          const res = await api.post(`/settings/${endpoint}`, formData);
          updateUser({ [updateKey]: res.data[updateKey] });
      } catch(e) { alertCustom(language === 'ru' ? "Загрузка файла не удалась" : "Upload failed"); }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
      if (!e.target.files?.[0]) return;
      const formData = new FormData();
      formData.append('file', e.target.files[0]);
      try {
          const res = await api.post('/settings/import', formData);
          alertCustom(res.data.msg);
      } catch(e: any) { alertCustom(e.response?.data?.msg || (language === 'ru' ? "Импорт не удался" : "Import failed")); }
  };

  const handleExport = async (format: 'csv' | 'pdf') => {
      try {
          const endpoint = format === 'csv' ? '/settings/export' : '/settings/export_pdf';
          const params = `?start_date=${exportStart}&end_date=${exportEnd}&lang=${language}`;
          const response = await api.get(endpoint + params, { responseType: 'blob' });
          const url = window.URL.createObjectURL(new Blob([response.data]));
          const link = document.createElement('a');
          link.href = url;
          const ext = format === 'csv' ? 'csv' : 'pdf';
          link.setAttribute('download', `finance_report.${ext}`);
          document.body.appendChild(link);
          link.click();
      } catch(e) { alertCustom(language === 'ru' ? "Экспорт не удался" : "Export failed"); }
  }

  const avatarUrl = user?.avatar ? `/uploads/${user.avatar}` : null;

  return (
    <div className="space-y-6">
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">{t.settings}</h2>
        
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden min-h-[500px] flex flex-col md:flex-row">
            {/* Sidebar Tabs */}
            <div className="w-full md:w-64 bg-gray-50 dark:bg-gray-900 border-r border-gray-100 dark:border-gray-700 p-4 space-y-2">
                <button onClick={() => setActiveTab('profile')} className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-colors ${activeTab === 'profile' ? 'bg-white dark:bg-gray-800 shadow-sm text-blue-600 dark:text-blue-400 font-medium' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'}`}>
                    <User size={18}/> {t.profileSecurity}
                </button>
                <button onClick={() => setActiveTab('financial')} className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-colors ${activeTab === 'financial' ? 'bg-white dark:bg-gray-800 shadow-sm text-blue-600 dark:text-blue-400 font-medium' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'}`}>
                    <SettingsIcon size={18}/> {t.financialPrefs}
                </button>
                <button onClick={() => setActiveTab('data')} className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-colors ${activeTab === 'data' ? 'bg-white dark:bg-gray-800 shadow-sm text-blue-600 dark:text-blue-400 font-medium' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'}`}>
                    <FileText size={18}/> {t.dataExport}
                </button>
                 <button onClick={() => setActiveTab('notifications')} className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-colors ${activeTab === 'notifications' ? 'bg-white dark:bg-gray-800 shadow-sm text-blue-600 dark:text-blue-400 font-medium' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'}`}>
                    <Bell size={18}/> {t.notifications}
                </button>
            </div>

            {/* Content */}
            <div className="flex-1 p-8 text-gray-900 dark:text-gray-200">
                {activeTab === 'profile' && (
                    <div className="max-w-md space-y-8">
                        <div>
                            <h3 className="text-lg font-bold mb-4">{t.changeAvatar}</h3>
                            <div className="flex items-center gap-4">
                                <div className="w-16 h-16 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden border dark:border-gray-600">
                                    {avatarUrl ? <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover" /> : <User className="w-full h-full p-4 text-gray-400"/>}
                                </div>
                                <div>
                                    <input type="file" id="avatar-upload" className="hidden" accept="image/*" onChange={(e) => handleFile(e, 'avatar', 'avatar')} />
                                    <label htmlFor="avatar-upload" className="cursor-pointer bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 px-4 py-2 rounded-lg text-sm hover:bg-gray-50 dark:hover:bg-gray-600">
                                        {t.changeAvatar}
                                    </label>
                                </div>
                            </div>
                        </div>

                        <form onSubmit={handleSubmit(onProfileUpdate)} className="space-y-6">
                            <h3 className="text-lg font-bold">{t.displayName}</h3>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t.displayName}</label>
                                <input {...register('name')} className="w-full p-2.5 border border-gray-200 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white" />
                            </div>
                            
                            <div className="border-t dark:border-gray-700 pt-6">
                                <h3 className="text-lg font-bold mb-4 flex items-center gap-2"><Lock size={18}/> {t.changePassword}</h3>
                                {passError && <p className="text-red-500 text-sm mb-2">{passError}</p>}
                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t.currentPassword}</label>
                                        <input type="password" {...register('old_password')} className="w-full p-2.5 border border-gray-200 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t.newPassword}</label>
                                        <input type="password" {...register('new_password')} className="w-full p-2.5 border border-gray-200 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white" />
                                    </div>
                                </div>
                            </div>

                            <button className="bg-blue-600 text-white px-6 py-2 rounded-lg flex items-center gap-2 hover:bg-blue-700">
                                <Save size={18} /> {t.saveChanges}
                            </button>
                        </form>
                    </div>
                )}
                
                {activeTab === 'financial' && (
                    <div className="max-w-md space-y-6">
                         <form onSubmit={handleSubmit(onProfileUpdate)} className="space-y-6">
                             <h3 className="text-lg font-bold">{t.baseCurrency}</h3>
                             <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t.baseCurrency}</label>
                                <select {...register('base_currency')} className="w-full p-2.5 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 dark:text-white">
                                    <option value="RUB">RUB - Russian Ruble</option>
                                    <option value="USD">USD - US Dollar</option>
                                    <option value="EUR">EUR - Euro</option>
                                    <option value="GBP">GBP - British Pound</option>
                                    <option value="CNY">CNY - Chinese Yuan</option>
                                </select>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{t.currencyNote}</p>
                             </div>
                             <button className="bg-blue-600 text-white px-6 py-2 rounded-lg flex items-center gap-2 hover:bg-blue-700">
                                <Save size={18} /> {t.updatePref}
                            </button>
                        </form>
                    </div>
                )}

                {activeTab === 'data' && (
                     <div className="max-w-md space-y-8">
                        <div>
                            <h3 className="text-lg font-bold mb-4">{t.exportReports}</h3>
                            <div className="space-y-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="text-sm text-gray-600 dark:text-gray-400">{t.startDate}</label>
                                        <input type="date" value={exportStart} onChange={e => setExportStart(e.target.value)} className="w-full p-2 border border-gray-200 dark:border-gray-600 rounded-lg mt-1 dark:bg-gray-700 dark:text-white" />
                                    </div>
                                    <div>
                                        <label className="text-sm text-gray-600 dark:text-gray-400">{t.endDate}</label>
                                        <input type="date" value={exportEnd} onChange={e => setExportEnd(e.target.value)} className="w-full p-2 border border-gray-200 dark:border-gray-600 rounded-lg mt-1 dark:bg-gray-700 dark:text-white" />
                                    </div>
                                </div>
                                <div className="flex gap-3">
                                    <button onClick={() => handleExport('csv')} className="flex-1 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 px-4 py-3 rounded-lg flex items-center justify-center gap-2 hover:bg-gray-50 dark:hover:bg-gray-700 transition">
                                        <Download size={18} /> CSV
                                    </button>
                                    <button onClick={() => handleExport('pdf')} className="flex-1 bg-blue-600 text-white px-4 py-3 rounded-lg flex items-center justify-center gap-2 hover:bg-blue-700 transition">
                                        <FileText size={18} /> PDF
                                    </button>
                                </div>
                            </div>
                        </div>
                        <div className="border-t dark:border-gray-700 pt-6">
                            <h3 className="text-lg font-bold mb-4">{t.importData}</h3>
                            <div className="border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-xl p-8 text-center hover:bg-gray-50 dark:hover:bg-gray-700/50 transition relative">
                                <Upload className="mx-auto text-gray-400 mb-2" size={32} />
                                <p className="text-sm text-gray-600 dark:text-gray-300 font-medium">{t.clickUpload}</p>
                                <p className="text-xs text-gray-400 mt-1">{t.csvFormat}</p>
                                <input type="file" onChange={handleImport} className="absolute inset-0 opacity-0 cursor-pointer" accept=".csv" />
                            </div>
                        </div>
                     </div>
                )}
                
                {activeTab === 'notifications' && (
                    <div className="max-w-md space-y-6">
                         <h3 className="text-lg font-bold flex items-center gap-2">
                             <Bell className="text-blue-600 dark:text-blue-400" size={20} />
                             {t.notifications}
                         </h3>

                         {/* Response Alerts */}
                         {notifError && (
                             <div className="p-3 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 rounded-lg text-sm flex items-center gap-2">
                                 <AlertCircle size={16} />
                                 {notifError}
                             </div>
                         )}
                         {notifSuccess && (
                             <div className="p-3 bg-green-50 dark:bg-green-900/30 border border-green-200 dark:border-green-800 text-green-600 dark:text-green-400 rounded-lg text-sm flex items-center gap-2">
                                 <CheckCircle size={16} />
                                 {notifSuccess}
                             </div>
                         )}

                         {/* Notification Settings checkboxes */}
                         <div className="space-y-4">
                             <div className="flex items-center justify-between p-3.5 bg-gray-50 dark:bg-gray-700/50 border border-gray-100 dark:border-gray-700 rounded-xl">
                                 <div className="flex flex-col">
                                     <span className="font-medium text-sm text-gray-900 dark:text-white">{t.budgetAlerts}</span>
                                     <span className="text-xs text-gray-500 dark:text-gray-400">Получать оповещения о приближении ограничений по категориям</span>
                                 </div>
                                 <input type="checkbox" className="w-5 h-5 accent-blue-600 rounded cursor-pointer" defaultChecked />
                             </div>

                             <div className="flex items-center justify-between p-3.5 bg-gray-50 dark:bg-gray-700/50 border border-gray-100 dark:border-gray-700 rounded-xl">
                                 <div className="flex flex-col">
                                     <span className="font-medium text-sm text-gray-900 dark:text-white">{t.monthlyEmail}</span>
                                     <span className="text-xs text-gray-500 dark:text-gray-400">{t.emailNote}</span>
                                 </div>
                                 <input 
                                     type="checkbox" 
                                     className="w-5 h-5 accent-blue-600 rounded cursor-pointer disabled:opacity-50" 
                                     checked={notifState.monthly_report_enabled}
                                     onChange={handleToggleReport}
                                     disabled={!notifState.report_email_verified} 
                                 />
                             </div>
                         </div>

                         {/* Secure Email Linker Section */}
                         <div className="border-t dark:border-gray-700 pt-5 space-y-4">
                             <h4 className="font-semibold text-sm text-gray-800 dark:text-gray-200 flex items-center gap-2">
                                 <Mail size={16} />
                                 {t.bindEmail}
                             </h4>

                             {/* Bound states */}
                             <div className="flex items-center justify-between p-3 border border-gray-100 dark:border-gray-700 rounded-xl bg-gray-50 dark:bg-gray-900/40 text-sm">
                                 <div className="flex flex-col">
                                     <span className="text-xs text-gray-500 dark:text-gray-400">Статус</span>
                                     <span className="font-medium text-gray-800 dark:text-gray-200">
                                         {notifState.report_email ? notifState.report_email : t.statusUnverified}
                                     </span>
                                 </div>
                                 <div>
                                     {notifState.report_email_verified ? (
                                         <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400">
                                             <CheckCircle size={12} /> {t.statusVerified}
                                         </span>
                                     ) : (
                                         <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400">
                                             <AlertCircle size={12} /> {t.statusUnverified}
                                         </span>
                                     )}
                                 </div>
                             </div>

                             {/* Link/Change Email Button Box */}
                             {!notifState.report_email_verified && (
                                 <form onSubmit={handleRequestCode} className="flex gap-2">
                                     <input 
                                         type="email" 
                                         required
                                         value={emailInput}
                                         onChange={e => setEmailInput(e.target.value)}
                                         placeholder={t.emailPlaceholder}
                                         className="flex-1 p-2.5 border border-gray-200 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white text-sm"
                                     />
                                     <button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 rounded-lg text-sm transition-colors whitespace-nowrap">
                                         {t.sendCode}
                                     </button>
                                 </form>
                             )}

                             {/* Real Verification code confirmer */}
                             {codeSent && !notifState.report_email_verified && (
                                 <form onSubmit={handleConfirmCode} className="p-4 border border-blue-100 dark:border-blue-900 bg-blue-50/30 dark:bg-blue-950/20 rounded-xl space-y-3">
                                     <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">
                                         {t.enterCode}
                                     </label>
                                     <div className="flex gap-2">
                                         <input 
                                             type="text" 
                                             maxLength={6}
                                             required
                                             value={verificationCode}
                                             onChange={e => setVerificationCode(e.target.value)}
                                             placeholder="123456"
                                             className="flex-1 p-2.5 border border-blue-200 dark:border-blue-800 rounded-lg dark:bg-gray-800 dark:text-white text-center font-mono tracking-widest text-lg font-bold"
                                         />
                                         <button type="submit" className="bg-green-600 hover:bg-green-700 text-white font-semibold px-4 rounded-lg text-sm transition-colors cursor-pointer">
                                             {t.confirmCode}
                                         </button>
                                     </div>
                                     
                                     {/* Friendly simulated hint inside debug container */}
                                     {simulatedCode && (
                                         <div className="text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 p-2.5 rounded-lg border border-amber-200 dark:border-amber-800">
                                             <strong>[Debug Mode]</strong> {t.smtpWarning}<br />
                                             Код подтверждения: <span className="font-mono font-bold bg-white dark:bg-gray-800 px-1.5 py-0.5 rounded text-sm">{simulatedCode}</span>
                                         </div>
                                     )}
                                 </form>
                             )}

                             {/* Reset / unlink email if verified */}
                             {notifState.report_email_verified && (
                                 <button 
                                     onClick={() => {
                                         setNotifState(prev => ({ ...prev, report_email_verified: false, report_email: '' }));
                                         setCodeSent(false);
                                     }}
                                     className="text-xs text-red-500 hover:text-red-700 font-semibold"
                                 >
                                     Сменить привязанную почту
                                 </button>
                             )}
                         </div>

                         {/* Send On-Demand Report Action Column */}
                         {notifState.report_email_verified && (
                             <div className="border-t dark:border-gray-700 pt-5 text-center">
                                 <button 
                                     onClick={handleSendReportNow}
                                     disabled={sendingReport}
                                     className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold py-3 px-4 rounded-xl flex items-center justify-center gap-2 shadow-sm text-sm transition-all disabled:opacity-50 cursor-pointer"
                                 >
                                     {sendingReport ? (
                                         <>
                                             <Loader className="animate-spin" size={16} />
                                             {t.sendingReport}
                                         </>
                                     ) : (
                                         <>
                                             <CheckCircle size={16} />
                                             {t.sendReportNow}
                                         </>
                                     )}
                                 </button>
                             </div>
                         )}
                    </div>
                )}
            </div>
        </div>
    </div>
  );
};

export default Settings;