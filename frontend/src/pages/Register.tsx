import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import api from '../api/axios';
import { useAuthStore } from '../store/authStore';
import { useSettingsStore } from '../store/settingsStore';
import { translations } from '../i18n/translations';
import { Languages, Moon, Sun, Mail, CheckCircle, AlertCircle, Loader } from 'lucide-react';

const Register = () => {
  const { register, handleSubmit, watch, formState: { errors } } = useForm();
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const setToken = useAuthStore((state) => state.setToken);
  const navigate = useNavigate();
  const { language, setLanguage, theme, toggleTheme } = useSettingsStore();
  const t = translations[language];

  // Verification-related states
  const [codeSent, setCodeSent] = useState(false);
  const [isSendingCode, setIsSendingCode] = useState(false);
  const [isVerifyingCode, setIsVerifyingCode] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');
  const [simulatedCode, setSimulatedCode] = useState('');
  const [isEmailVerified, setIsEmailVerified] = useState(false);

  // Watch the email field value
  const watchedEmail = watch('email');

  const handleSendCode = async () => {
    if (!watchedEmail || !watchedEmail.includes('@')) {
      setError(language === 'ru' ? 'Введите корректный email address' : 'Please enter a valid email address');
      return;
    }
    setError('');
    setSuccessMsg('');
    setSimulatedCode('');
    setIsSendingCode(true);
    try {
      const res = await api.post('/auth/register-send-code', { email: watchedEmail });
      setCodeSent(true);
      if (res.data.simulated) {
        setSimulatedCode(res.data.code);
        setSuccessMsg(res.data.msg);
      } else {
        setSuccessMsg(t.codeSent || "Verification code sent to email!");
      }
    } catch (err: any) {
      setError(err.response?.data?.msg || "Failed to request registration code");
    } finally {
      setIsSendingCode(false);
    }
  };

  const handleVerifyCode = async () => {
    if (!verificationCode) {
      setError(language === 'ru' ? 'Введите код подтверждения' : 'Please enter verification code');
      return;
    }
    setError('');
    setSuccessMsg('');
    setIsVerifyingCode(true);
    try {
      await api.post('/auth/register-verify-code', { 
        email: watchedEmail, 
        code: verificationCode 
      });
      setIsEmailVerified(true);
      setCodeSent(false);
      setVerificationCode('');
      setSuccessMsg(t.verifiedSuccess || "Email verified successfully!");
    } catch (err: any) {
      setError(err.response?.data?.msg || "Incorrect verification code!");
    } finally {
      setIsVerifyingCode(false);
    }
  };

  const onSubmit = async (data: any) => {
    if (!isEmailVerified) {
      setError(language === 'ru' ? 'Пожалуйста, подтвердите email!' : 'Please verify your email address first!');
      return;
    }
    setError('');
    try {
      const res = await api.post('/auth/register', data);
      setToken(res.data.token, res.data.user);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.response?.data?.msg || t.regFailed);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 dark:bg-gray-900 transition-colors relative">
      <div className="absolute top-4 right-4 flex items-center gap-4">
        <button 
            onClick={toggleTheme} 
            className="flex items-center gap-1 text-sm font-bold text-gray-600 dark:text-gray-400 hover:text-blue-600"
        >
          {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
        </button>
        <button 
            onClick={() => setLanguage(language === 'en' ? 'ru' : 'en')} 
            className="flex items-center gap-1 text-sm font-bold text-gray-600 dark:text-gray-400 hover:text-blue-600"
        >
          <Languages size={18} /> {language.toUpperCase()}
        </button>
      </div>

      <div className="bg-white dark:bg-gray-800 p-8 rounded-xl shadow-md w-full max-w-md border border-gray-100 dark:border-gray-700">
        <h2 className="text-2xl font-bold mb-6 text-center text-gray-800 dark:text-white">{t.createAccount}</h2>
        
        {error && (
          <div className="bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 p-3 rounded mb-4 text-sm flex items-center gap-2 border border-red-200 dark:border-red-800">
            <AlertCircle size={16} className="shrink-0" />
            {error}
          </div>
        )}

        {successMsg && (
          <div className="bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400 p-3 rounded mb-4 text-sm flex items-center gap-2 border border-green-200 dark:border-green-800">
            <CheckCircle size={16} className="shrink-0" />
            {successMsg}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">{t.name}</label>
            <input
              {...register('name', { required: true })}
              disabled={isEmailVerified}
              type="text"
              className="mt-1 block w-full rounded-md border-gray-300 dark:border-gray-600 shadow-sm focus:border-blue-500 focus:ring-blue-500 p-2 border bg-white dark:bg-gray-700 text-gray-900 dark:text-white disabled:opacity-60"
            />
            {errors.name && <span className="text-red-500 text-xs">{t.nameRequired}</span>}
          </div>

          <div>
            <div className="flex justify-between items-center">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">{t.email}</label>
              {isEmailVerified && (
                <span className="text-xs text-green-600 dark:text-green-400 font-semibold flex items-center gap-1">
                  <CheckCircle size={12} /> {t.statusVerified}
                </span>
              )}
            </div>
            
            <div className="flex gap-2 mt-1">
              <input
                {...register('email', { required: true })}
                disabled={isEmailVerified}
                type="email"
                className="block flex-1 rounded-md border-gray-300 dark:border-gray-600 shadow-sm focus:border-blue-500 focus:ring-blue-500 p-2 border bg-white dark:bg-gray-700 text-gray-900 dark:text-white disabled:opacity-60 disabled:bg-gray-100 dark:disabled:bg-gray-800"
              />
              {!isEmailVerified && (
                <button
                  type="button"
                  onClick={handleSendCode}
                  disabled={isSendingCode || !watchedEmail}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-3 rounded-lg text-xs transition-colors whitespace-nowrap disabled:opacity-50 flex items-center gap-1 cursor-pointer"
                >
                  {isSendingCode ? <Loader className="animate-spin" size={12} /> : <Mail size={12} />}
                  {t.sendCode}
                </button>
              )}
            </div>
            {errors.email && <span className="text-red-500 text-xs">{t.emailRequired}</span>}
          </div>

          {/* Verification Code confirming row */}
          {codeSent && !isEmailVerified && (
            <div className="p-4 border border-blue-100 dark:border-blue-900 bg-blue-50/20 dark:bg-blue-950/20 rounded-xl space-y-3">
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
                  className="flex-1 p-2 border border-blue-200 dark:border-blue-800 rounded-lg dark:bg-gray-800 dark:text-white text-center font-mono tracking-widest text-base font-bold"
                />
                <button 
                  type="button"
                  onClick={handleVerifyCode}
                  disabled={isVerifyingCode}
                  className="bg-green-600 hover:bg-green-700 text-white font-semibold px-4 rounded-lg text-xs transition-colors flex items-center gap-1 cursor-pointer"
                >
                  {isVerifyingCode && <Loader className="animate-spin" size={12} />}
                  {t.confirmCode}
                </button>
              </div>
              
              {simulatedCode && (
                <div className="text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 p-2 rounded border border-amber-200 dark:border-amber-800">
                  <strong>[Debug Mode]</strong> {t.smtpWarning}<br />
                  Код регистрации: <span className="font-mono font-bold bg-white dark:bg-gray-800 px-1 py-0.5 rounded text-xs">{simulatedCode}</span>
                </div>
              )}
            </div>
          )}

          {isEmailVerified && (
            <div className="text-xs text-gray-500 flex justify-between items-center">
              <span>Email confirmed and locked.</span>
              <button 
                type="button" 
                onClick={() => {
                  setIsEmailVerified(false);
                  setCodeSent(false);
                }} 
                className="text-blue-500 hover:underline font-medium text-xs text-right"
              >
                Change Email / Сменить Email
              </button>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">{t.password}</label>
            <input
              {...register('password', { required: true })}
              disabled={isEmailVerified && !isEmailVerified} // Note: enable password field based on visual state
              type="password"
              className="mt-1 block w-full rounded-md border-gray-300 dark:border-gray-600 shadow-sm focus:border-blue-500 focus:ring-blue-500 p-2 border bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            />
            {errors.password && <span className="text-red-500 text-xs">{t.passwordRequired}</span>}
          </div>

          <button
            type="submit"
            disabled={!isEmailVerified}
            className={`w-full py-2.5 rounded-md font-semibold transition flex items-center justify-center gap-2 ${
              isEmailVerified 
              ? 'bg-blue-600 hover:bg-blue-700 text-white cursor-pointer shadow-md' 
              : 'bg-gray-300 dark:bg-gray-700 text-gray-500 cursor-not-allowed opacity-50'
            }`}
          >
            {isEmailVerified ? (
              <>
                <CheckCircle size={16} /> 
                {language === 'ru' ? 'Завершить регистрацию' : 'Complete Registration'}
              </>
            ) : (
              language === 'ru' ? 'Сначала подтвердите Email' : 'Verify Email First'
            )}
          </button>
        </form>
        
        <p className="mt-4 text-center text-sm text-gray-600 dark:text-gray-400">
          {t.alreadyHaveAccount} <Link to="/login" className="text-blue-600 dark:text-blue-400 hover:underline">{t.login}</Link>
        </p>
      </div>
    </div>
  );
};

export default Register;

