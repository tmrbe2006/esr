import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../../firebase';
import { collection, onSnapshot, query, orderBy, limit } from 'firebase/firestore';
import { LoginLog } from '../../types';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AdminTable, Column } from '../../components/AdminTable';
import { ArrowLeft, Clock, History, Calendar, User, Search, RefreshCw, Smartphone } from 'lucide-react';
import { Button } from '../../components/Button';

const LoginLogs = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [logs, setLogs] = useState<LoginLog[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Filters
  const [searchName, setSearchName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Detect Mobile Device
  const isMobile = useMemo(() => {
      return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  }, []);

  useEffect(() => {
    // Optimization: Don't load data if not on mobile
    if (!isMobile) return;

    const q = query(collection(db, 'login_logs'), orderBy('loginTime', 'desc'), limit(500));
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as LoginLog[];
      setLogs(data);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [isMobile]);

  const formatDuration = (login: number, logout?: number) => {
      if (!logout) return <span className="text-green-500 font-bold text-xs animate-pulse">Active</span>;
      const diffMs = logout - login;
      if (diffMs < 0) return '-';
      
      const hours = Math.floor(diffMs / 3600000);
      const minutes = Math.floor((diffMs % 3600000) / 60000);
      const seconds = Math.floor((diffMs % 60000) / 1000);
      
      return `${hours}h ${minutes}m ${seconds}s`;
  };

  const filteredLogs = useMemo(() => {
      return logs.filter(log => {
          // Name Filter
          if (searchName && !log.userName.toLowerCase().includes(searchName.toLowerCase())) return false;
          
          const logDate = new Date(log.loginTime).setHours(0,0,0,0);
          
          // Date Range Filter
          if (startDate) {
              const start = new Date(startDate).setHours(0,0,0,0);
              if (logDate < start) return false;
          }
          if (endDate) {
              const end = new Date(endDate).setHours(23,59,59,999);
              if (logDate > end) return false;
          }
          return true;
      });
  }, [logs, searchName, startDate, endDate]);

  const columns: Column<LoginLog>[] = [
    {
      header: t('username'),
      accessor: (log) => (
        <div className="flex flex-col">
            <span className="font-bold text-gray-800 dark:text-gray-200">{log.userName}</span>
            {log.device && <span className="text-[10px] text-gray-400">{log.device}</span>}
        </div>
      )
    },
    {
        header: t('date'),
        accessor: (log) => new Date(log.loginTime).toLocaleDateString()
    },
    {
        header: t('login_time'),
        accessor: (log) => (
            <span className="text-blue-600 font-mono text-sm bg-blue-50 dark:bg-blue-900/30 px-2 py-1 rounded">
                {new Date(log.loginTime).toLocaleTimeString()}
            </span>
        )
    },
    {
        header: t('logout_time'),
        accessor: (log) => (
            log.logoutTime ? 
            <span className="text-gray-600 dark:text-gray-400 font-mono text-sm">
                {new Date(log.logoutTime).toLocaleTimeString()}
            </span> : '-'
        )
    },
    {
        header: t('duration'),
        accessor: (log) => formatDuration(log.loginTime, log.logoutTime)
    }
  ];

  // BLOCK DESKTOP VIEW
  if (!isMobile) {
      return (
        <div className="flex flex-col items-center justify-center h-[60vh] text-center p-6">
            <div className="bg-gray-100 dark:bg-gray-800 p-8 rounded-2xl border-2 border-dashed border-gray-300 dark:border-gray-700 max-w-md w-full">
                <div className="bg-blue-100 dark:bg-blue-900/30 p-5 rounded-full inline-flex mb-6">
                    <Smartphone size={48} className="text-blue-600 dark:text-blue-400" />
                </div>
                <h2 className="text-xl font-bold text-gray-800 dark:text-white mb-3">
                    {t('mobile_only_feature')}
                </h2>
                <p className="text-gray-500 dark:text-gray-400 mb-8 leading-relaxed">
                    {t('mobile_only_desc')}
                </p>
                <Button variant="outline" fullWidth onClick={() => navigate('/admin')}>
                    <ArrowLeft size={16} className="rtl:rotate-180 mr-2" /> {t('back')}
                </Button>
            </div>
        </div>
      );
  }

  // MOBILE VIEW
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b pb-4 dark:border-gray-700">
        <h2 className="text-2xl font-bold text-gray-800 dark:text-white flex items-center gap-2">
          <History size={24} className="text-primary" /> {t('login_logs')}
        </h2>
        <Button variant="outline" onClick={() => navigate('/admin')}>
          <ArrowLeft size={16} className="rtl:rotate-180 mr-2" /> {t('back')}
        </Button>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="relative">
              <User size={16} className="absolute top-3 left-3 text-gray-400 rtl:right-3 rtl:left-auto" />
              <input 
                type="text" 
                placeholder={t('search_by_username')} 
                value={searchName}
                onChange={(e) => setSearchName(e.target.value)}
                className="w-full pl-9 pr-4 rtl:pr-9 rtl:pl-4 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white text-sm"
              />
          </div>
          <div className="relative">
              <Calendar size={16} className="absolute top-3 left-3 text-gray-400 rtl:right-3 rtl:left-auto" />
              <input 
                type="date" 
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full pl-9 pr-4 rtl:pr-9 rtl:pl-4 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white text-sm"
              />
          </div>
          <div className="relative">
              <Calendar size={16} className="absolute top-3 left-3 text-gray-400 rtl:right-3 rtl:left-auto" />
              <input 
                type="date" 
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full pl-9 pr-4 rtl:pr-9 rtl:pl-4 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white text-sm"
              />
          </div>
          <div className="flex items-center">
              <Button variant="secondary" onClick={() => { setSearchName(''); setStartDate(''); setEndDate(''); }} className="w-full text-xs">
                  <RefreshCw size={14} className="mr-2" /> Reset Filters
              </Button>
          </div>
      </div>

      <AdminTable 
        columns={columns}
        data={filteredLogs}
        isLoading={loading}
        onEdit={() => {}}
        onDelete={() => {}}
        enableSelection={false}
      />
    </div>
  );
};

export default LoginLogs;