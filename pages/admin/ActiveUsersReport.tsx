import React, { useMemo, useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { User } from '../../types';
import { useTranslation } from 'react-i18next';
import { AdminTable, Column } from '../../components/AdminTable';
import { useNavigate } from 'react-router-dom';
import { Activity, ArrowLeft, Smartphone, Globe, MapPin, Monitor, Tablet, WifiOff, RefreshCw, Users, Clock } from 'lucide-react';
import { Button } from '../../components/Button';

const ActiveUsersReport = () => {
    const { users } = useApp();
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [searchQuery, setSearchQuery] = useState('');
    const [now, setNow] = useState(Date.now());

    // Update 'now' every second to refresh the status duration
    useEffect(() => {
        const interval = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(interval);
    }, []);

    // Thresholds for Visual Status
    const IDLE_THRESHOLD = 60 * 1000; // 1 Minute -> Turns Orange
    const OFFLINE_THRESHOLD = 60 * 60 * 1000; // 1 Hour -> Turns Grey

    // 1. Filter Users: Show EVERYONE who has a recorded location
    const trackedUsers = useMemo(() => {
        return users.filter(u => {
            // Must have logged in at least once with location
            return !!u.lastLocation && !!u.lastLocation.timestamp;
        }).sort((a, b) => {
            // Sort by most recently active
            return (b.lastLocation?.timestamp || 0) - (a.lastLocation?.timestamp || 0);
        });
    }, [users, now]);

    // 2. Apply Search Filter
    const filteredUsers = useMemo(() => {
        return trackedUsers.filter(u => 
            u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            u.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
            (u.ip && u.ip.includes(searchQuery))
        );
    }, [trackedUsers, searchQuery]);

    const getDeviceIcon = (type?: string) => {
        switch(type) {
            case 'mobile': return <Smartphone size={16} className="text-blue-500" />;
            case 'tablet': return <Tablet size={16} className="text-purple-500" />;
            default: return <Monitor size={16} className="text-gray-500" />;
        }
    };

    const columns: Column<User>[] = [
        {
            header: t('full_name'),
            accessor: (user) => {
                const diff = now - (user.lastLocation?.timestamp || 0);
                const isOnline = diff < IDLE_THRESHOLD;
                const isIdle = diff >= IDLE_THRESHOLD && diff < OFFLINE_THRESHOLD;
                
                return (
                    <div className="flex items-center gap-2">
                        <div className="relative">
                            <div className={`w-3 h-3 rounded-full border-2 border-white dark:border-gray-800 ${isOnline ? 'bg-green-500 animate-pulse' : isIdle ? 'bg-orange-400' : 'bg-gray-400'}`}></div>
                        </div>
                        <div>
                            <div className="font-bold text-gray-900 dark:text-white">{user.name}</div>
                            <div className="text-xs text-gray-500">@{user.username}</div>
                        </div>
                    </div>
                );
            }
        },
        {
            header: t('status'),
            accessor: (user) => {
                const diff = now - (user.lastLocation?.timestamp || 0);
                if (diff < IDLE_THRESHOLD) {
                    return <span className="text-green-600 font-bold text-xs bg-green-100 px-2 py-0.5 rounded">{t('user_status_active')}</span>
                } else if (diff < OFFLINE_THRESHOLD) {
                    return <span className="text-orange-600 font-bold text-xs bg-orange-100 px-2 py-0.5 rounded flex items-center gap-1"><Clock size={10}/> {t('user_status_idle')}</span>
                } else {
                    return <span className="text-gray-500 font-bold text-xs bg-gray-100 px-2 py-0.5 rounded">{t('user_status_away')}</span>
                }
            }
        },
        {
            header: t('device'),
            accessor: (user) => (
                <div className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                    {getDeviceIcon(user.deviceInfo?.type)}
                    <div className="flex flex-col">
                        <span>{String(user.deviceInfo?.model || 'PC')}</span>
                    </div>
                </div>
            )
        },
        {
            header: t('location'),
            accessor: (user) => (
                user.lastLocation ? (
                    <a 
                        href={`https://www.google.com/maps?q=${user.lastLocation.lat},${user.lastLocation.lng}`} 
                        target="_blank" 
                        rel="noreferrer"
                        className="flex items-center gap-1 text-blue-600 hover:underline text-xs bg-blue-50 dark:bg-blue-900/20 px-2 py-1 rounded"
                    >
                        <MapPin size={12} /> Map
                    </a>
                ) : (
                    <span className="text-gray-400 text-xs italic flex items-center gap-1"><WifiOff size={12}/> No GPS</span>
                )
            )
        },
        {
            header: t('last_active'),
            accessor: (user) => {
                if (!user.lastLocation) return '-';
                const secondsAgo = Math.floor((now - user.lastLocation.timestamp) / 1000);
                if (secondsAgo < 60) return `${secondsAgo}s ago`;
                if (secondsAgo < 3600) return `${Math.floor(secondsAgo / 60)}m ago`;
                return `${Math.floor(secondsAgo / 3600)}h ago`;
            }
        }
    ];

    return (
        <div className="space-y-6">
            {/* Header Stats */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                 <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 flex items-center justify-between">
                     <div className="flex items-center gap-3">
                         <div className="p-3 bg-green-100 text-green-600 rounded-full dark:bg-green-900/30 dark:text-green-400">
                             <Activity size={24} />
                         </div>
                         <div>
                             <p className="text-sm text-gray-500 dark:text-gray-400">Tracked Users</p>
                             <h3 className="text-2xl font-bold text-gray-800 dark:text-white">{filteredUsers.length}</h3>
                         </div>
                     </div>
                 </div>
                 <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 flex items-center justify-between">
                     <div className="flex items-center gap-3">
                         <div className="p-3 bg-gray-100 text-gray-600 rounded-full dark:bg-gray-700 dark:text-gray-400">
                             <Users size={24} />
                         </div>
                         <div>
                             <p className="text-sm text-gray-500 dark:text-gray-400">Total Database</p>
                             <h3 className="text-2xl font-bold text-gray-800 dark:text-white">{users.length}</h3>
                         </div>
                     </div>
                 </div>
            </div>

            <div className="flex flex-col md:flex-row items-center justify-between gap-4 border-b pb-4 dark:border-gray-700">
                <h2 className="text-2xl font-bold text-gray-800 dark:text-white flex items-center gap-2">
                     {t('active_users_report')}
                     <span className="text-xs font-normal text-gray-500 bg-gray-100 px-2 py-1 rounded-full">Real-time</span>
                </h2>
                <div className="flex gap-2 w-full md:w-auto">
                     <div className="relative flex-1 md:w-64">
                        <input 
                            type="text" 
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search active users..."
                            className="w-full pl-4 pr-4 py-2 text-sm border rounded-lg focus:ring-2 focus:ring-primary dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                        />
                     </div>
                     <Button variant="secondary" onClick={() => setNow(Date.now())} title="Refresh List">
                         <RefreshCw size={16} />
                     </Button>
                    <Button variant="outline" onClick={() => navigate('/admin')}>
                        <ArrowLeft size={16} className="rtl:rotate-180" /> {t('back')}
                    </Button>
                </div>
            </div>

            <AdminTable 
                columns={columns}
                data={filteredUsers}
                isLoading={false}
                onEdit={() => {}} // Read-only
                onDelete={() => {}} // Read-only
                enableSelection={false}
            />
            
            {filteredUsers.length === 0 && (
                <div className="text-center py-10 text-gray-400">
                    <p>No tracked users found. Ensure users have logged in at least once.</p>
                </div>
            )}
        </div>
    );
};

export default ActiveUsersReport;
