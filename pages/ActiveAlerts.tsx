import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Clock, AlertTriangle, User } from 'lucide-react';
import { UserRole } from '../types';

const ActiveAlerts = () => {
  const { activeEmergencies, user } = useApp();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [now, setNow] = useState(Date.now());

  // Update timer every minute to refresh overdue status
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(interval);
  }, []);

  const isAdmin = user?.role === UserRole.ADMIN;

  const filteredEmergencies = activeEmergencies.filter(e => {
    // 1. Search Filter
    const matchesSearch = e.typeName.toLowerCase().includes(search.toLowerCase()) ||
                          e.locationName.toLowerCase().includes(search.toLowerCase());

    // 2. Role Filter: 
    // If Admin -> Show All. 
    // If Creator -> Show All (So they can close it even if they responded).
    // If User/Responder -> Show only cases they haven't responded to yet.
    const isCreator = e.createdBy === user?.id;
    const hasResponded = e.responders?.includes(user?.name || '');
    
    // LOGIC UPDATE: Show if Admin OR Creator OR Not Responded yet
    const isRelevant = isAdmin || isCreator || !hasResponded;

    return matchesSearch && isRelevant;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <h2 className="text-2xl font-bold text-gray-800 dark:text-white">{t('active_alerts')}</h2>
        
        <div className="relative flex-1 max-w-md">
           <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
             <Search size={18} className="text-gray-400" />
           </div>
           <input 
             type="text"
             value={search}
             onChange={(e) => setSearch(e.target.value)}
             placeholder={t('search_placeholder')}
             className="w-full pl-10 pr-4 py-2 border rounded-full focus:ring-2 focus:ring-primary dark:bg-gray-700 dark:border-gray-600 dark:text-white transition-all"
           />
        </div>

        <Button variant="outline" onClick={() => navigate('/')}>{t('back')}</Button>
      </div>

      <div className="grid gap-4">
        <AnimatePresence>
          {filteredEmergencies.length === 0 ? (
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              className="text-center text-gray-500 py-10"
            >
              <p className="text-lg mb-2">{t('no_active_alerts')}</p>
              {!isAdmin && activeEmergencies.length > 0 && (
                 <p className="text-sm text-gray-400">(You have responded to all active cases)</p>
              )}
            </motion.div>
          ) : (
            filteredEmergencies.map((e) => {
              const isOverdue = (now - e.createdAt) > 15 * 60 * 1000; // 15 mins
              const isEscalated = e.escalated || isOverdue;
              const isCreator = e.createdBy === user?.id;

              return (
                <motion.div
                  key={e.id}
                  layout
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  whileHover={{ scale: 1.01 }}
                  onClick={() => navigate(`/alarm/${e.id}`)}
                  className={`bg-white dark:bg-gray-800 p-6 rounded-lg shadow-md border-l-4 cursor-pointer hover:shadow-lg transition-shadow relative overflow-hidden ${isEscalated ? 'border-red-600 ring-2 ring-red-200 dark:ring-red-900' : 'border-red-500'}`}
                >
                  {isEscalated && (
                    <div className="absolute top-0 right-0 p-4 opacity-10 pointer-events-none">
                        <AlertTriangle size={60} className="text-red-500" />
                    </div>
                  )}
                  
                  <div className="flex justify-between items-start relative z-10">
                    <div>
                      <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-1 flex items-center gap-2">
                        {e.typeName}
                        {e.escalated && <span className="bg-red-600 text-white text-xs px-2 py-0.5 rounded uppercase">{t('escalated')}</span>}
                      </h3>
                      <p className="text-gray-600 dark:text-gray-300 flex items-center gap-2">
                        <span className="font-medium">{t('location')}:</span> {e.locationName}
                      </p>
                      <p className="text-sm text-gray-500 mt-2">
                        Reported by: {e.creatorName} • {new Date(e.createdAt).toLocaleTimeString()}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                        <div className="bg-red-100 text-red-800 px-3 py-1 rounded-full text-sm font-bold">
                            ACTIVE
                        </div>
                        {isCreator && (
                            <div className="bg-blue-100 text-blue-800 px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1">
                                <User size={12} /> My Case
                            </div>
                        )}
                        {isOverdue && (
                            <div className="flex items-center gap-1 text-red-600 font-bold text-sm animate-pulse">
                                <Clock size={14} /> {t('overdue')}
                            </div>
                        )}
                    </div>
                  </div>
                </motion.div>
              );
            })
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default ActiveAlerts;