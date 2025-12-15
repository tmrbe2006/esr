import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { Briefcase, Users, Shield, Map, FileText, ArrowLeft, Database, AlertCircle, Check, ClipboardList, History } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { writeBatch, doc, collection } from 'firebase/firestore';
import { db } from '../firebase';
import { EmergencyType, JobTitle, Location, UserRole } from '../types';

const Admin = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { isOfflineMode, user } = useApp();
  const [initStatus, setInitStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const menuItems = [
    { label: t('job_titles'), icon: <Briefcase />, path: '/admin/jobs' },
    { label: t('roles'), icon: <Users />, path: '/admin/roles' },
    { label: t('emergency_type'), icon: <Shield />, path: '/admin/types' },
    { label: t('locations'), icon: <Map />, path: '/admin/locations' },
    { label: "تقارير الحالات", icon: <ClipboardList />, path: '/admin/reports' }, 
    { label: t('login_logs'), icon: <History />, path: '/admin/login-logs' },
    { label: t('ai_report'), icon: <FileText />, path: '/ai-reports' },
  ];

  const handleInitializeDB = async () => {
      setInitStatus('loading');
      setErrorMessage(null);
      
      try {
          const batch = writeBatch(db);

          // 1. Emergency Types
          const types: EmergencyType[] = [
              { id: 'fire', type_name: 'Fire', description: 'Fire detected', severity_level: 'High', alert_color: '#ef4444', default_procedures: 'Evacuate immediately' },
              { id: 'medical', type_name: 'Medical', description: 'Medical emergency', severity_level: 'High', alert_color: '#3b82f6', default_procedures: 'Call medical team' },
              { id: 'security', type_name: 'Security', description: 'Security breach', severity_level: 'Medium', alert_color: '#f59e0b', default_procedures: 'Secure area' }
          ];
          types.forEach(item => {
              const ref = doc(db, 'emergency_types', item.id);
              batch.set(ref, item);
          });

          // 2. Job Titles
          const jobs: JobTitle[] = [
              { id: 'doctor', job_name: 'Doctor', description: 'Medical Doctor' },
              { id: 'nurse', job_name: 'Nurse', description: 'Nursing Staff' },
              { id: 'security', job_name: 'Security Guard', description: 'Security Personnel' },
              { id: 'admin', job_name: 'Administrator', description: 'System Admin' }
          ];
          jobs.forEach(item => {
               const ref = doc(db, 'job_titles', item.id);
               batch.set(ref, item);
          });

          // 3. Locations
          const locs: Location[] = [
               { id: 'reception', name: 'Main Reception', floor_number: 'G', coords: { lat: 0, lng: 0 } },
               { id: 'er', name: 'Emergency Room', floor_number: '1', coords: { lat: 0, lng: 0 } },
               { id: 'icu', name: 'ICU', floor_number: '2', coords: { lat: 0, lng: 0 } }
          ];
          locs.forEach(item => {
               const ref = doc(db, 'locations', item.id);
               batch.set(ref, item);
          });
          
          // 4. Ensure current Admin exists
          if (user) {
              const userRef = doc(db, 'users', user.id);
              batch.set(userRef, {
                  ...user,
                  role: UserRole.ADMIN // Ensure admin role is persisted
              }, { merge: true });
          }

          await batch.commit();
          setInitStatus('success');
          // If successful, reload to potentially clear offline mode if it was due to missing data
          setTimeout(() => window.location.reload(), 2000);
          
      } catch (error: any) {
          console.error("DB Init failed:", error);
          setInitStatus('error');
          if (error.code === 'permission-denied') {
              setErrorMessage("Permission Denied: Check Firestore Rules or Enable Anonymous Auth in Firebase Console.");
          } else {
              setErrorMessage(error.message || "Failed to initialize. Check console.");
          }
      }
  };

  return (
    <div className="space-y-8">
      {/* Warning for Offline Mode */}
      {isOfflineMode && (
          <div className="bg-yellow-50 dark:bg-yellow-900/30 border-l-4 border-yellow-500 p-4 rounded flex items-start gap-3">
              <AlertCircle className="text-yellow-600 dark:text-yellow-400 mt-0.5" />
              <div>
                  <h4 className="font-bold text-yellow-800 dark:text-yellow-200">Offline Mode Active</h4>
                  <p className="text-sm text-yellow-700 dark:text-yellow-300">{t('offline_warning')}</p>
              </div>
          </div>
      )}

      <div className="flex items-center justify-between border-b pb-4 dark:border-gray-700">
        <h2 className="text-2xl font-bold text-gray-800 dark:text-white">{t('admin_panel')}</h2>
        <Button variant="outline" onClick={() => navigate('/')}>
          <ArrowLeft size={16} className="mr-2 rtl:rotate-180" /> {t('back')}
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {menuItems.map((item, idx) => (
          <div 
            key={idx}
            className="bg-white dark:bg-gray-800 p-8 rounded-lg shadow-md hover:shadow-xl transition-all cursor-pointer flex flex-col items-center gap-4 text-center group border border-gray-100 dark:border-gray-700"
            onClick={() => navigate(item.path)}
          >
            <div className="p-4 rounded-full bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-colors">
              {React.cloneElement(item.icon as any, { size: 32 })}
            </div>
            <h3 className="text-lg font-bold text-gray-700 dark:text-gray-200">{item.label}</h3>
          </div>
        ))}
      </div>

      {/* Database Initialization Section */}
      <div className="mt-12 p-6 bg-gray-50 dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
              <div className="p-3 bg-indigo-100 text-indigo-600 rounded-full dark:bg-indigo-900/50 dark:text-indigo-300">
                  <Database size={24} />
              </div>
              <div>
                  <h3 className="font-bold text-gray-800 dark:text-white text-lg">{t('initialize_db')}</h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400 max-w-lg">{t('initialize_db_desc')}</p>
                  {errorMessage && (
                      <p className="text-sm text-red-600 mt-2 font-semibold">{errorMessage}</p>
                  )}
              </div>
          </div>
          
          <Button 
            onClick={handleInitializeDB} 
            disabled={initStatus === 'loading'}
            className={`min-w-[150px] ${initStatus === 'success' ? 'bg-green-600 hover:bg-green-700' : 'bg-indigo-600 hover:bg-indigo-700'}`}
          >
            {initStatus === 'loading' ? t('loading') : 
             initStatus === 'success' ? <span className="flex items-center gap-2"><Check size={18} /> Success</span> : 
             t('initialize_db')}
          </Button>
      </div>
      
      {initStatus === 'success' && (
          <div className="text-center text-green-600 font-bold animate-pulse">
              {t('db_initialized_success')}
          </div>
      )}
    </div>
  );
};

export default Admin;