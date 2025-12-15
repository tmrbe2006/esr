import React, { useState, useEffect, useRef } from 'react';
import { HashRouter as Router, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { UserRole, Emergency } from './types';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import NewEmergency from './pages/NewEmergency';
import Alarm from './pages/Alarm';
import ActiveAlerts from './pages/ActiveAlerts';
import Admin from './pages/Admin';
import RolesManagement from './pages/admin/RolesManagement';
import JobTitlesManagement from './pages/admin/JobTitlesManagement';
import EmergencyTypesManagement from './pages/admin/EmergencyTypesManagement';
import LocationsManagement from './pages/admin/LocationsManagement';
import CaseReports from './pages/admin/CaseReports';
import LoginLogs from './pages/admin/LoginLogs';
import AiReports from './pages/AiReports';
import SettingsPage from './pages/Settings';
import PersonalReport from './pages/PersonalReport';
import { LogOut, Settings as SettingsIcon, AlertTriangle, Siren, WifiOff, CloudOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Toast } from './components/Toast';
import { GuidedTour } from './components/GuidedTour'; 

const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout, activeEmergencies, latestEmergency, settings, isOfflineMode, pendingSyncCount } = useApp();
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const [toastEmergency, setToastEmergency] = useState<Emergency | null>(null);

  // Sound Logic
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Listen for NEW emergencies (Live Alerts)
  useEffect(() => {
    if (latestEmergency) {
        // Show visual toast always
        setToastEmergency(latestEmergency);

        // Check "Do Not Disturb" for sound
        let shouldPlaySound = true;
        if (settings.doNotDisturb.enabled) {
            const now = new Date();
            const [startH, startM] = settings.doNotDisturb.start.split(':').map(Number);
            const [endH, endM] = settings.doNotDisturb.end.split(':').map(Number);
            
            const currentMins = now.getHours() * 60 + now.getMinutes();
            const startMins = startH * 60 + startM;
            const endMins = endH * 60 + endM;

            const isDndActive = startMins < endMins 
              ? (currentMins >= startMins && currentMins < endMins)
              : (currentMins >= startMins || currentMins < endMins);
            
            if (isDndActive) shouldPlaySound = false;
        }

        if (shouldPlaySound && !location.pathname.startsWith('/alarm/')) {
            playNotificationSound();
        }
    }
  }, [latestEmergency]);

  const playNotificationSound = () => {
      try {
          const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
          if (!AudioContext) return;
          
          if (!audioCtxRef.current) {
             audioCtxRef.current = new AudioContext();
          }
          const ctx = audioCtxRef.current;
          
          // Simple double beep
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);
          
          osc.type = 'sine';
          osc.frequency.setValueAtTime(800, ctx.currentTime);
          osc.frequency.setValueAtTime(0, ctx.currentTime + 0.1); // silence
          osc.frequency.setValueAtTime(800, ctx.currentTime + 0.2);
          
          gain.gain.setValueAtTime(0.1, ctx.currentTime);
          gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4);

          osc.start();
          osc.stop(ctx.currentTime + 0.5);

      } catch (e) {
          console.error("Audio play failed", e);
      }
  };

  // Automatic Redirection Logic: Redirect to the oldest active alarm
  useEffect(() => {
    const isAdmin = user?.role === UserRole.ADMIN;
    if (isAdmin) return;

    if (user && activeEmergencies.length > 0) {
      const relevantEmergencies = activeEmergencies.filter(e => {
        const hasResponded = e.responders && e.responders.includes(user.name);
        return !hasResponded;
      });

      if (relevantEmergencies.length > 0) {
        const sortedAlerts = [...relevantEmergencies].sort((a, b) => a.createdAt - b.createdAt);
        const oldestAlert = sortedAlerts[0];
        const alarmPath = `/alarm/${oldestAlert.id}`;
        if (location.pathname !== alarmPath) {
          navigate(alarmPath);
        }
      }
    }
  }, [user, activeEmergencies, location.pathname, navigate]);

  if (!user && location.pathname !== '/login') {
    return <Navigate to="/login" replace />;
  }

  if (location.pathname.startsWith('/alarm/')) {
    return <>{children}</>;
  }

  const showFloatingAlert = user && activeEmergencies.length > 0 && !location.pathname.startsWith('/alarm/');

  return (
    <div className="min-h-screen flex flex-col transition-colors duration-300 print:block print:h-auto print:overflow-visible">
      
      {/* GLOBAL TOAST NOTIFICATION */}
      <Toast 
         emergency={toastEmergency} 
         onClose={() => setToastEmergency(null)}
         onClick={() => {
             if (toastEmergency) {
                 navigate(`/alarm/${toastEmergency.id}`);
                 setToastEmergency(null);
             }
         }}
      />
      
      {/* GUIDED TOUR */}
      {user && location.pathname === '/' && <GuidedTour />}

      {user && (
        <nav className="bg-white dark:bg-gray-800 shadow px-6 py-4 flex justify-between items-center sticky top-0 z-50 transition-colors duration-300 print:hidden">
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => navigate('/')}>
             <div className="bg-gradient-to-br from-red-500 to-red-600 p-2 rounded-lg shadow-lg text-white">
                <Siren size={24} className="animate-pulse" />
             </div>
             <span className="font-bold text-xl text-gray-800 dark:text-white tracking-tight">ERS System</span>
          </div>
          <div className="flex items-center gap-4">
            <button 
              onClick={() => navigate('/settings')} 
              className="text-gray-600 dark:text-gray-300 hover:text-primary transition-colors p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700"
              title={t('settings')}
            >
              <SettingsIcon size={24} />
            </button>
            <button 
              onClick={logout} 
              className="flex items-center gap-2 text-sm font-medium text-red-600 hover:text-red-700 bg-red-50 dark:bg-red-900/20 px-3 py-2 rounded-full transition-colors"
            >
              <LogOut size={16} />
              {t('logout')}
            </button>
          </div>
        </nav>
      )}

      {/* GLOBAL FLOATING ALERT for Admins or non-redirected users */}
      {showFloatingAlert && (
         <div 
           onClick={() => navigate(`/alarm/${activeEmergencies[0].id}`)}
           className="bg-red-600 text-white px-6 py-3 shadow-lg flex justify-between items-center cursor-pointer animate-pulse sticky top-[80px] z-40"
         >
             <div className="flex items-center gap-3 font-bold text-lg">
                <span className="relative flex h-4 w-4">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-4 w-4 bg-white"></span>
                </span>
                <AlertTriangle />
                {t('active_alerts')}: {activeEmergencies.length}
             </div>
             <div className="flex items-center gap-4">
                 <span className="text-sm font-medium hidden md:inline">Click to Respond Immediately</span>
                 <button className="bg-white text-red-600 px-4 py-1 rounded-full text-sm font-bold shadow hover:bg-gray-100 transition-colors">
                     {t('respond')}
                 </button>
             </div>
         </div>
      )}

      <main className="flex-1 p-6 md:p-8 max-w-7xl mx-auto w-full print:p-0 print:max-w-none print:w-full print:block print:h-auto print:overflow-visible pb-16">
        {children}
      </main>

      {/* OFFLINE INDICATOR BAR */}
      {isOfflineMode && (
          <div className="fixed bottom-0 left-0 right-0 bg-yellow-500 text-yellow-900 px-6 py-3 font-bold text-center z-50 flex items-center justify-center gap-3 shadow-lg animate-in slide-in-from-bottom-5">
              <WifiOff size={20} />
              <span>Offline Mode Active</span>
              {pendingSyncCount > 0 && (
                  <span className="bg-white/30 px-2 py-0.5 rounded-full text-xs ml-2 flex items-center gap-1">
                      <CloudOff size={12} /> {pendingSyncCount} changes pending sync
                  </span>
              )}
          </div>
      )}
    </div>
  );
};

const AppRoutes = () => {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<Dashboard />} />
      <Route path="/new-emergency" id="btn-new-emergency" element={<NewEmergency />} />
      <Route path="/alarm/:id" element={<Alarm />} />
      <Route path="/active-alerts" element={<ActiveAlerts />} />
      <Route path="/admin" element={<Admin />} />
      <Route path="/admin/roles" element={<RolesManagement />} />
      <Route path="/admin/jobs" element={<JobTitlesManagement />} />
      <Route path="/admin/types" element={<EmergencyTypesManagement />} />
      <Route path="/admin/locations" element={<LocationsManagement />} />
      <Route path="/admin/reports" element={<CaseReports />} /> 
      <Route path="/admin/login-logs" element={<LoginLogs />} />
      <Route path="/ai-reports" element={<AiReports />} />
      <Route path="/personal-report" element={<PersonalReport />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/admin/*" element={<div className="p-10 text-center text-gray-500">Sub-Admin Page Placeholder</div>} />
    </Routes>
  );
};

const App = () => {
  return (
    <AppProvider>
      <Router>
        <Layout>
          <AppRoutes />
        </Layout>
      </Router>
    </AppProvider>
  );
};

export default App;