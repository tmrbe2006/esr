import React from 'react';
import { useApp } from '../context/AppContext';
import { useTranslation } from 'react-i18next';
import { Moon, Sun, Bell, Globe, Palette, ArrowLeft, Check, Plus } from 'lucide-react';
import { Button } from '../components/Button';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';

// --- Material Design Components ---

const MaterialSwitch = ({ checked, onChange, label, description, icon: Icon }: any) => (
  <div className="flex items-center justify-between py-4">
    <div className="flex items-start gap-4">
      {Icon && (
        <div className={`p-2 rounded-full ${checked ? 'bg-primary/10 text-primary' : 'bg-gray-100 dark:bg-gray-700 text-gray-500'}`}>
          <Icon size={20} />
        </div>
      )}
      <div>
        <h3 className="text-base font-semibold text-gray-900 dark:text-white">{label}</h3>
        {description && <p className="text-sm text-gray-500 dark:text-gray-400">{description}</p>}
      </div>
    </div>
    <button
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
        checked ? 'bg-primary' : 'bg-gray-200 dark:bg-gray-700'
      }`}
    >
      <span className="sr-only">{label}</span>
      <span
        aria-hidden="true"
        className={`${
          checked ? 'translate-x-5' : 'translate-x-0'
        } pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out`}
      />
    </button>
  </div>
);

const SectionHeader = ({ title }: { title: string }) => (
  <h4 className="text-xs font-bold text-primary uppercase tracking-wider mb-4 mt-6 px-1">{title}</h4>
);

const SettingsPage = () => {
  const { settings, updateSettings } = useApp();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const presetColors = [
    { id: 'blue', value: '#1976d2' },
    { id: 'red', value: '#dc004e' },
    { id: 'green', value: '#10b981' },
    { id: 'purple', value: '#7c3aed' },
    { id: 'orange', value: '#f97316' },
    { id: 'teal', value: '#14b8a6' },
    { id: 'indigo', value: '#6366f1' },
    { id: 'slate', value: '#64748b' },
  ];

  // Determine if the current theme color is a custom hex not in presets
  const isCustomColor = !presetColors.some(c => c.id === settings.themeColor);

  return (
    <div className="max-w-2xl mx-auto pb-10">
      <div className="flex items-center gap-4 mb-8">
        <Button variant="outline" onClick={() => navigate('/')} className="!p-2 rounded-full h-10 w-10 flex items-center justify-center">
            <ArrowLeft size={20} />
        </Button>
        <div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">{t('settings')}</h1>
            <p className="text-gray-500 dark:text-gray-400">Manage your application preferences</p>
        </div>
      </div>

      <div className="space-y-6">
        
        {/* Appearance Section */}
        <section>
             <SectionHeader title="Appearance" />
             <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden px-6 py-2">
                
                {/* Dark Mode Switch */}
                <MaterialSwitch 
                    checked={settings.darkMode}
                    onChange={(val: boolean) => updateSettings({ darkMode: val })}
                    label={t('dark_mode')}
                    description="Switch between light and dark themes"
                    icon={settings.darkMode ? Moon : Sun}
                />

                <hr className="border-gray-100 dark:border-gray-700 my-2" />

                {/* Theme Color Picker */}
                <div className="py-4">
                    <div className="flex items-start gap-4 mb-4">
                        <div className="p-2 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-500">
                             <Palette size={20} />
                        </div>
                        <div>
                             <h3 className="text-base font-semibold text-gray-900 dark:text-white">Theme Color</h3>
                             <p className="text-sm text-gray-500 dark:text-gray-400">Select your primary accent color</p>
                        </div>
                    </div>
                    
                    <div className="flex flex-wrap gap-3 pl-[52px]">
                        {presetColors.map(color => {
                            const isSelected = settings.themeColor === color.id;
                            return (
                                <button
                                    key={color.id}
                                    onClick={() => updateSettings({ themeColor: color.id })}
                                    className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${isSelected ? 'ring-2 ring-offset-2 ring-gray-400 scale-110' : 'hover:scale-105'}`}
                                    style={{ backgroundColor: color.value }}
                                    aria-label={`Select ${color.id} theme`}
                                >
                                    {isSelected && <Check size={16} className="text-white drop-shadow-md" />}
                                </button>
                            );
                        })}
                        
                        {/* Custom Color Picker */}
                        <div className="relative">
                            <input 
                                type="color"
                                value={isCustomColor ? settings.themeColor : '#000000'}
                                onChange={(e) => updateSettings({ themeColor: e.target.value })}
                                className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                            />
                             <div className={`w-10 h-10 rounded-full flex items-center justify-center transition-all border-2 border-dashed border-gray-300 dark:border-gray-600 ${isCustomColor ? 'ring-2 ring-offset-2 ring-gray-400 bg-white' : 'hover:bg-gray-50 dark:hover:bg-gray-700'}`}
                                  style={isCustomColor ? { backgroundColor: settings.themeColor } : {}}
                             >
                                 {isCustomColor ? <Check size={16} className="text-white mix-blend-difference" /> : <Plus size={16} className="text-gray-400" />}
                             </div>
                        </div>
                    </div>
                </div>
             </div>
        </section>

        {/* Localization Section */}
        <section>
            <SectionHeader title={t('language')} />
            <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden px-6 py-6">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <div className="p-2 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-500">
                             <Globe size={20} />
                        </div>
                        <div>
                             <h3 className="text-base font-semibold text-gray-900 dark:text-white">{t('language')}</h3>
                             <p className="text-sm text-gray-500 dark:text-gray-400">Select application language</p>
                        </div>
                    </div>
                    <div className="flex bg-gray-100 dark:bg-gray-700 rounded-xl p-1">
                        <button
                          onClick={() => updateSettings({ language: 'en' })}
                          className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${
                            settings.language === 'en' 
                              ? 'bg-white dark:bg-gray-600 shadow-sm text-primary' 
                              : 'text-gray-500 dark:text-gray-400 hover:text-gray-900'
                          }`}
                        >
                          English
                        </button>
                        <button
                          onClick={() => updateSettings({ language: 'ar' })}
                          className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${
                            settings.language === 'ar' 
                              ? 'bg-white dark:bg-gray-600 shadow-sm text-primary' 
                              : 'text-gray-500 dark:text-gray-400 hover:text-gray-900'
                          }`}
                        >
                          العربية
                        </button>
                    </div>
                </div>
            </div>
        </section>

        {/* Notifications Section */}
        <section>
            <SectionHeader title="Notifications" />
            <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden px-6 py-2">
                <MaterialSwitch 
                    checked={settings.doNotDisturb.enabled}
                    onChange={(val: boolean) => updateSettings({ doNotDisturb: { ...settings.doNotDisturb, enabled: val } })}
                    label={t('do_not_disturb')}
                    description="Mute alarms during specific hours"
                    icon={Bell}
                />

                <AnimatePresence>
                    {settings.doNotDisturb.enabled && (
                         <motion.div 
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="overflow-hidden"
                         >
                             <div className="pb-6 pl-[52px] grid grid-cols-2 gap-6">
                                 <div className="relative">
                                     <label className="text-xs font-bold text-gray-500 uppercase block mb-1">Start Time</label>
                                     <input 
                                       type="time" 
                                       value={settings.doNotDisturb.start}
                                       onChange={(e) => updateSettings({ doNotDisturb: { ...settings.doNotDisturb, start: e.target.value } })}
                                       className="w-full bg-gray-50 dark:bg-gray-700/50 border-b-2 border-gray-300 dark:border-gray-600 focus:border-primary px-3 py-2 rounded-t-md outline-none transition-colors"
                                     />
                                 </div>
                                 <div className="relative">
                                     <label className="text-xs font-bold text-gray-500 uppercase block mb-1">End Time</label>
                                     <input 
                                       type="time" 
                                       value={settings.doNotDisturb.end}
                                       onChange={(e) => updateSettings({ doNotDisturb: { ...settings.doNotDisturb, end: e.target.value } })}
                                       className="w-full bg-gray-50 dark:bg-gray-700/50 border-b-2 border-gray-300 dark:border-gray-600 focus:border-primary px-3 py-2 rounded-t-md outline-none transition-colors"
                                     />
                                 </div>
                             </div>
                         </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </section>

      </div>
    </div>
  );
};

export default SettingsPage;