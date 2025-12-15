import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { useNavigate } from 'react-router-dom';
import { UserRole } from '../types';
import { Button } from '../components/Button';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { Lock, User, MapPin, Loader2, AlertCircle, WifiOff, Check } from 'lucide-react';

const Login = () => {
  const { login, users } = useApp();
  const navigate = useNavigate();
  const { t } = useTranslation();
  
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState('');
  const [locationStatus, setLocationStatus] = useState<'idle' | 'requesting' | 'denied' | 'success'>('idle');

  // Load saved username on mount
  useEffect(() => {
    const savedUsername = localStorage.getItem('esr_remembered_username');
    if (savedUsername) {
      setUsername(savedUsername);
      setRememberMe(true);
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (locationStatus === 'idle') {
        requestLocationAndLogin();
        return;
    }
    
    // Fallback login if button clicked again or status changed
    performLogin({ lat: 0, lng: 0 });
  };

  const requestLocationAndLogin = () => {
      setLocationStatus('requesting');
      
      let hasResponded = false;

      const fallback = () => {
          if (hasResponded) return;
          hasResponded = true;
          console.log("GPS Timeout/Fail - forcing login with (0,0)");
          setLocationStatus('denied');
          performLogin({ lat: 0, lng: 0 });
      };

      const safetyTimeout = setTimeout(fallback, 4000); // 4s max wait

      if (!('geolocation' in navigator)) {
          fallback();
          return;
      }

      navigator.geolocation.getCurrentPosition(
          (position) => {
              if (hasResponded) return;
              hasResponded = true;
              clearTimeout(safetyTimeout);
              setLocationStatus('success');
              performLogin({
                  lat: position.coords.latitude,
                  lng: position.coords.longitude
              });
          },
          (err) => {
              console.warn("Location error:", err.message);
              fallback();
          },
          { 
              enableHighAccuracy: false, // Faster on mobile
              timeout: 3500, 
              maximumAge: 0 
          }
      );
  };

  const performLogin = async (coords: { lat: number, lng: number }) => {
    const cleanUsername = username.trim();
    if(!cleanUsername) {
        setError("Username required");
        setLocationStatus('idle');
        return;
    }

    const id = cleanUsername.toLowerCase().replace(/\s+/g, '-');
    
    // Check if user exists in the loaded users list (from Firestore)
    const existingUser = users.find(u => u.id === id || u.username.toLowerCase() === cleanUsername.toLowerCase());

    try {
        if (existingUser) {
            // SECURITY FIX: Strict Password Check
            if (existingUser.password && existingUser.password !== password) {
                setError(t('invalid_credentials'));
                setLocationStatus('idle');
                return;
            }
            await login(cleanUsername, existingUser.role, password, coords);
        } else {
            // Only allow the specific Master Admin for initial DB seeding.
            if (cleanUsername === 'tmrbe2006' && password === '123') {
                await login(cleanUsername, UserRole.ADMIN, password, coords);
            } else {
                // REJECT all other unknown usernames
                setError(t('invalid_credentials'));
                setLocationStatus('idle');
                return;
            }
        }

        // Handle Remember Me
        if (rememberMe) {
            localStorage.setItem('esr_remembered_username', cleanUsername);
        } else {
            localStorage.removeItem('esr_remembered_username');
        }

        navigate('/');
    } catch (e: any) {
        setError(e.message || "Login failed. Please try again.");
        setLocationStatus('idle');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 dark:bg-gray-900 px-4">
      <motion.div 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white dark:bg-gray-800 p-8 rounded-lg shadow-xl w-full max-w-md border-t-4 border-blue-600"
      >
        <div className="text-center mb-8">
           <h1 className="text-3xl font-bold text-gray-800 dark:text-white mb-2">ERS Login</h1>
           <p className="text-gray-500 text-sm">Emergency Response System</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-6">
          {error && (
            <div className="bg-red-50 text-red-600 p-3 rounded text-sm border border-red-200 text-center animate-pulse flex items-center justify-center gap-2">
                <AlertCircle size={16} /> {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t('username')}</label>
            <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <User size={18} className="text-gray-400" />
                </div>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white transition-all"
                  placeholder="Enter username"
                  disabled={locationStatus === 'requesting'}
                />
            </div>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t('password')}</label>
            <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Lock size={18} className="text-gray-400" />
                </div>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white transition-all"
                  placeholder="Enter password"
                  disabled={locationStatus === 'requesting'}
                />
            </div>
          </div>

          <div className="flex items-center">
            <label className="flex items-center cursor-pointer relative">
              <input 
                type="checkbox" 
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-5 h-5 bg-gray-200 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-blue-300 dark:peer-focus:ring-blue-800 rounded border border-gray-300 dark:bg-gray-700 dark:border-gray-600 peer-checked:bg-blue-600 peer-checked:border-blue-600 transition-all flex items-center justify-center">
                  {rememberMe && <Check size={14} className="text-white" />}
              </div>
              <span className="ml-2 rtl:ml-0 rtl:mr-2 text-sm font-medium text-gray-900 dark:text-gray-300 select-none">
                  {t('remember_me')}
              </span>
            </label>
          </div>
          
          {locationStatus === 'requesting' && (
              <div className="text-center py-2 text-blue-600 text-sm animate-pulse flex items-center justify-center gap-2">
                  <Loader2 className="animate-spin" size={16} /> Retrieving Location...
              </div>
          )}
          
          {locationStatus === 'denied' && (
               <div className="text-center py-1 text-orange-500 text-xs flex items-center justify-center gap-1">
                  <WifiOff size={12} /> GPS denied/slow - Using Network Default
              </div>
          )}

          <Button 
            fullWidth 
            type="submit" 
            className="text-lg py-3"
            disabled={locationStatus === 'requesting'}
          >
              {locationStatus === 'requesting' ? 'Please wait...' : t('login')}
          </Button>
          
          <div className="text-[10px] text-gray-400 text-center mt-2">
              <MapPin size={10} className="inline mr-1" />
              GPS enabled for best experience.
          </div>
        </form>
      </motion.div>
    </div>
  );
};

export default Login;