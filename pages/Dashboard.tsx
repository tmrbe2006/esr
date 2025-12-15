import React, { useMemo, useRef, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { UserRole } from '../types';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { AlertTriangle, List, Settings, ShieldAlert, Clock, CheckCircle, BarChart3, PieChart, Activity, Database, FileBarChart, Zap, Siren, UserCog, Info, ZoomIn, Smartphone } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { generateCriticalSummary } from '../services/geminiService';
import { LiveMap } from '../components/LiveMap';

// Chart JS Imports
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  PointElement,
  LineElement,
  Filler,
  ScriptableContext
} from 'chart.js/auto';
import { Bar, Doughnut, Line, PolarArea } from 'react-chartjs-2';

// Register ChartJS components
ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  PointElement,
  LineElement,
  Filler
);

const StatCard = ({ title, value, icon, color }: any) => (
  <motion.div 
    layout
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-lg flex items-center justify-between border border-gray-100 dark:border-gray-700 hover:shadow-xl transition-shadow"
  >
    <div>
      <h3 className="text-gray-500 dark:text-gray-400 text-sm font-medium">{title}</h3>
      <div className="text-3xl font-bold text-gray-800 dark:text-white mt-2 overflow-hidden h-10 flex items-center">
        <AnimatePresence mode="popLayout">
          <motion.span
            key={value}
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -20, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 20 }}
          >
            {value}
          </motion.span>
        </AnimatePresence>
      </div>
    </div>
    <div className={`p-4 rounded-xl ${color} text-white shadow-md`}>
      {icon}
    </div>
  </motion.div>
);

const ChartContainer = ({ title, icon, children, subtitle, action }: { title: string, icon: React.ReactNode, children?: React.ReactNode, subtitle?: string, action?: React.ReactNode }) => (
  <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-md border border-gray-100 dark:border-gray-700 flex flex-col h-[450px] hover:shadow-lg transition-shadow duration-300 relative group">
      <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-gray-800 dark:text-white flex items-center gap-2 text-lg">
                {icon} {title}
            </h3>
            {subtitle && <span className="text-xs text-gray-400 bg-gray-100 dark:bg-gray-700 px-2 py-1 rounded">{subtitle}</span>}
          </div>
          {action && <div>{action}</div>}
      </div>
      <div className="flex-1 relative w-full min-h-0 flex items-center justify-center">
          {children}
      </div>
      <div className="mt-4 pt-3 border-t dark:border-gray-700 flex items-center justify-end gap-1 text-xs text-gray-400 opacity-50 group-hover:opacity-100 transition-opacity">
         <Database size={10} /> Source: Live System Data
      </div>
  </div>
);

const Dashboard = () => {
  const { user, users, activeEmergencies, emergencies, settings } = useApp();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const isAdmin = user?.role === UserRole.ADMIN;
  
  // AI Summary State
  const [criticalSummary, setCriticalSummary] = useState<string | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  
  // Chart Zoom/Filter State
  const [chartRange, setChartRange] = useState<'week' | 'day'>('week');
  
  // Force refresh for online users filtering
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
      // Refresh every 30s to keep "Online" status accurate
      const timer = setInterval(() => setNow(Date.now()), 30000); 
      return () => clearInterval(timer);
  }, []);

  // Detect Mobile Device
  const isMobile = useMemo(() => {
      return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  }, []);

  // Filter Active Users Logic (for map)
  // REVERTED: Back to strict 5 minute filter (300000 ms)
  const onlineUsers = useMemo(() => {
      return users.filter(u => {
          if (!u.lastLocation || !u.lastLocation.timestamp) return false;
          return (now - u.lastLocation.timestamp) < 5 * 60 * 1000; 
      });
  }, [users, now]);

  // Check for critical cases to trigger AI summary
  useEffect(() => {
    if (activeEmergencies.length > 0) {
      // Find the most critical (e.g. escalated or oldest active)
      const criticalCase = activeEmergencies.find(e => e.escalated) || activeEmergencies[0];
      
      // Only generate if we haven't already or if the critical case ID changed
      // Simple debounce/cache logic in local state
      setLoadingSummary(true);
      generateCriticalSummary(criticalCase).then((text) => {
        setCriticalSummary(text);
        setLoadingSummary(false);
      });
    } else {
        setCriticalSummary(null);
    }
  }, [activeEmergencies.length]); 

  // Check for escalation
  const escalatedCount = activeEmergencies.filter(e => {
    const isOverdue = (Date.now() - e.createdAt) > 15 * 60 * 1000;
    return e.escalated || isOverdue;
  }).length;


  // --- Data Processing for Charts ---
  const hasData = emergencies.length > 0;
  
  // 1. Emergency Types Distribution (Doughnut)
  const typeData = useMemo(() => {
    const counts: Record<string, number> = {};
    if (emergencies.length === 0) {
        return {
             labels: ['No Data'],
             datasets: [{ data: [1], backgroundColor: ['#e5e7eb'], borderColor: 'transparent' }]
        };
    }
    
    emergencies.forEach(e => {
      counts[e.typeName] = (counts[e.typeName] || 0) + 1;
    });
    return {
      labels: Object.keys(counts),
      datasets: [
        {
          data: Object.values(counts),
          backgroundColor: [
            'rgba(239, 68, 68, 0.8)', // Red
            'rgba(59, 130, 246, 0.8)', // Blue
            'rgba(249, 115, 22, 0.8)', // Orange
            'rgba(168, 85, 247, 0.8)', // Purple
            'rgba(16, 185, 129, 0.8)', // Green
          ],
          borderColor: settings.darkMode ? '#1f2937' : '#ffffff',
          borderWidth: 2,
          hoverOffset: 15,
          borderRadius: 4,
        },
      ],
    };
  }, [emergencies, settings.darkMode]);

  // 3. Activity Trend (Line with Area Gradient) - Supports "Zoom" via Time Range
  const timelineData = useMemo(() => {
    const daysMap: Record<string, number> = {};
    const labels = [];
    
    if (chartRange === 'week') {
        // Last 7 days
        for(let i=6; i>=0; i--) {
          const d = new Date();
          d.setDate(d.getDate() - i);
          const key = d.toISOString().split('T')[0]; 
          daysMap[key] = 0;
          labels.push(d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));
        }

        emergencies.forEach(e => {
          const key = new Date(e.createdAt).toISOString().split('T')[0];
          if (daysMap[key] !== undefined) {
            daysMap[key]++;
          }
        });
    } else {
        // Last 24 Hours (Hourly buckets)
        const nowLocal = new Date();
        for(let i=23; i>=0; i--) {
            const d = new Date(nowLocal.getTime() - i * 60 * 60 * 1000);
            const hour = d.getHours();
            const label = `${hour}:00`;
            daysMap[label] = 0; // Use label as key for simplicity here
            labels.push(label);
        }
        
        emergencies.forEach(e => {
            const d = new Date(e.createdAt);
            // Check if within last 24h
            if (nowLocal.getTime() - d.getTime() < 24 * 60 * 60 * 1000) {
                 const hour = d.getHours();
                 const label = `${hour}:00`;
                 if (daysMap[label] !== undefined) daysMap[label]++;
            }
        });
    }

    return {
      labels: labels, 
      datasets: [
        {
          label: 'Emergencies',
          data: Object.values(daysMap),
          fill: true,
          backgroundColor: (context: ScriptableContext<"line">) => {
              const ctx = context.chart.ctx;
              const gradient = ctx.createLinearGradient(0, 0, 0, 300);
              gradient.addColorStop(0, 'rgba(239, 68, 68, 0.5)');
              gradient.addColorStop(1, 'rgba(239, 68, 68, 0.05)');
              return gradient;
          },
          borderColor: 'rgb(239, 68, 68)',
          tension: 0.4, 
          pointRadius: 4,
          pointHoverRadius: 8,
          pointBackgroundColor: 'white',
          pointBorderColor: 'rgb(239, 68, 68)',
          pointBorderWidth: 2,
        },
      ],
    };
  }, [emergencies, chartRange]);

  // 4. Status Distribution (Polar Area)
  const statusData = useMemo(() => {
     const active = emergencies.filter(e => e.status === 'active').length;
     const closed = emergencies.filter(e => e.status === 'closed').length;
     return {
        labels: ['Active', 'Closed'],
        datasets: [{
            data: [active, closed],
            backgroundColor: [
                'rgba(239, 68, 68, 0.8)', 
                'rgba(16, 185, 129, 0.8)',
            ],
            borderWidth: 2,
            borderColor: settings.darkMode ? '#1f2937' : '#ffffff',
            hoverBorderWidth: 4,
        }]
     };
  }, [emergencies, settings.darkMode]);


  // Enhanced Chart Options with Interactivity Enabled
  const commonOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { 
          display: true, 
          position: 'top' as const,
          labels: { 
              color: settings.darkMode ? '#e5e7eb' : '#374151',
              font: { family: 'Cairo', size: 12 },
              usePointStyle: true,
              boxWidth: 8
          }
      },
      title: { display: false },
      tooltip: {
        enabled: true,
        mode: 'index' as const,
        intersect: false,
        backgroundColor: settings.darkMode ? 'rgba(30, 41, 59, 0.95)' : 'rgba(255,255,255,0.95)',
        titleColor: settings.darkMode ? '#fff' : '#1e293b',
        bodyColor: settings.darkMode ? '#cbd5e1' : '#475569',
        borderColor: settings.darkMode ? '#475569' : '#e2e8f0',
        borderWidth: 1,
        padding: 12,
        titleFont: { size: 14, weight: 'bold' as const },
        bodyFont: { size: 13 },
        displayColors: true,
        usePointStyle: true,
        callbacks: {
            label: function(context: any) {
                return ` ${context.dataset.label || ''}: ${context.parsed.y || context.parsed}`;
            }
        }
      }
    },
    scales: {
        x: { 
            grid: { display: false },
            ticks: { color: settings.darkMode ? '#9ca3af' : '#6b7280', font: { family: 'Cairo' } }
        },
        y: { 
            grid: { color: settings.darkMode ? '#334155' : '#f1f5f9', borderDash: [5, 5] },
            ticks: { color: settings.darkMode ? '#9ca3af' : '#6b7280', stepSize: 1, font: { family: 'Cairo' } },
            beginAtZero: true
        }
    },
    interaction: {
        mode: 'nearest' as const,
        axis: 'x' as const,
        intersect: false
    },
    animation: {
        duration: 800,
        easing: 'easeOutQuart' as const
    }
  };

  const doughnutOptions = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '65%',
    plugins: {
        legend: {
            display: true,
            position: 'right' as const,
            labels: { 
                color: settings.darkMode ? '#e5e7eb' : '#374151', 
                padding: 15, 
                font: { family: 'Cairo', size: 12 }, 
                usePointStyle: true,
                cursor: 'pointer'
            },
            onClick: (e: any, legendItem: any, legend: any) => {
                const index = legendItem.index;
                const ci = legend.chart;
                if (ci.isDatasetVisible(0)) {
                    const meta = ci.getDatasetMeta(0);
                    meta.data[index].hidden = !meta.data[index].hidden;
                    ci.update();
                }
            }
        },
        tooltip: commonOptions.plugins.tooltip
    }
  };

  // Stats Calculation
  const myResponses = emergencies.filter(e => e.responders?.includes(user?.name || '')).length;
  const myOpened = emergencies.filter(e => e.createdBy === user?.id).length;
  
  const mostActiveLocationEntry = Object.entries(emergencies.reduce((acc: any, curr) => {
    acc[curr.locationName] = (acc[curr.locationName] || 0) + 1;
    return acc;
  }, {})).sort((a: any, b: any) => b[1] - a[1])[0];
  
  const mostActive = mostActiveLocationEntry ? mostActiveLocationEntry[0] : "N/A";
  const quickestResponse = "1m 20s"; // Mock data for now

  return (
    <div className="space-y-8 pb-10">
      <header className="flex flex-col md:flex-row justify-between md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-gray-800 dark:text-white tracking-tight">
            {t('welcome')}, <span className="text-primary">{user?.name}</span>
          </h1>
        </div>
      </header>

      {/* Live Active Map - CONDITIONAL RENDERING FOR MOBILE ONLY */}
      {isMobile ? (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
            <LiveMap emergencies={emergencies} users={onlineUsers} height="400px" />
        </motion.div>
      ) : (
        /* Optional placeholder for desktop or nothing */
        <div className="hidden md:block bg-gray-50 dark:bg-gray-800/50 p-4 rounded-xl border border-dashed border-gray-300 dark:border-gray-700 text-center text-gray-400 mb-6">
            <div className="flex flex-col items-center gap-2">
                <Smartphone size={24} />
                <span className="text-sm">Live Map is optimized for mobile devices.</span>
            </div>
        </div>
      )}

      {/* AI Critical Insight Section - Refined */}
      <AnimatePresence>
        {activeEmergencies.length > 0 && (
          <motion.div 
            initial={{ opacity: 0, y: -20, height: 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className={`rounded-2xl p-6 shadow-xl text-white relative overflow-hidden ring-4 ${escalatedCount > 0 ? 'bg-gradient-to-r from-red-700 to-red-900 ring-red-500' : 'bg-gradient-to-r from-red-600 to-red-700 ring-red-200 dark:ring-red-900/50'}`}
          >
            <div className="absolute top-0 right-0 p-4 opacity-10">
              <Zap size={100} />
            </div>
            <div className="flex flex-col md:flex-row items-start md:items-center gap-6 relative z-10">
              <div className="p-4 bg-white/20 rounded-full animate-pulse shadow-lg">
                <Siren size={36} />
              </div>
              <div className="flex-1">
                 <div className="flex items-center gap-2 mb-2">
                     <h2 className="text-xl font-bold">
                       {t('critical_insight')} 
                     </h2>
                     {loadingSummary && <span className="text-xs bg-white/20 px-2 py-0.5 rounded animate-pulse">Analyzing...</span>}
                     {escalatedCount > 0 && <span className="bg-white text-red-800 text-xs font-bold px-2 py-0.5 rounded uppercase flex items-center gap-1"><ShieldAlert size={12}/> High Urgency</span>}
                 </div>
                 <p className="text-white/95 text-lg leading-relaxed font-medium bg-black/10 p-3 rounded-lg border-l-4 border-white/50">
                   {loadingSummary ? "Gemini AI is analyzing the situation for type, location, and urgency..." : (criticalSummary || "Attention: Active emergency in progress.")}
                 </p>
              </div>
              
              {/* Manual Escalation / Indicator */}
              {escalatedCount > 0 && (
                  <div className="flex flex-col items-center gap-2 bg-white/10 p-3 rounded-xl border border-white/20">
                      <div className="text-3xl font-bold">{escalatedCount}</div>
                      <div className="text-xs uppercase tracking-wider font-bold">Escalated</div>
                  </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard title={t('active_alerts')} value={activeEmergencies.length} icon={<AlertTriangle size={28} />} color="bg-gradient-to-br from-red-500 to-red-600" />
        {isAdmin ? (
          <>
            <StatCard title={t('fastest_response')} value={quickestResponse} icon={<Clock size={28} />} color="bg-gradient-to-br from-blue-500 to-blue-600" />
            <StatCard title={t('most_active_cases')} value={mostActive} icon={<ShieldAlert size={28} />} color="bg-gradient-to-br from-orange-500 to-orange-600" />
          </>
        ) : (
          <>
            <StatCard title={t('my_responses')} value={myResponses} icon={<CheckCircle size={28} />} color="bg-gradient-to-br from-green-500 to-green-600" />
            <StatCard title={t('my_opened_cases')} value={myOpened} icon={<List size={28} />} color="bg-gradient-to-br from-purple-500 to-purple-600" />
          </>
        )}
      </div>

      {/* Charts Grid - Reorganized (No Map) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Status Chart */}
        <div className="lg:col-span-1">
          <ChartContainer title="Case Status" icon={<CheckCircle className="text-green-500" size={20} />}>
                {hasData ? (
                    <PolarArea 
                      data={statusData} 
                      options={{
                          maintainAspectRatio: false,
                          plugins: { 
                              legend: { position: 'bottom', labels: { color: settings.darkMode ? '#fff' : '#333', font: {family: 'Cairo'} } },
                              tooltip: commonOptions.plugins.tooltip
                          },
                          scales: { r: { grid: { color: settings.darkMode ? '#334155' : '#e2e8f0' }, ticks: { display: false, backdropColor: 'transparent' } } }
                      }} 
                    />
                ) : (
                    <div className="text-gray-400">No data</div>
                )}
            </ChartContainer>
        </div>

        {/* Emergency Types Chart */}
        <div className="lg:col-span-1">
           <ChartContainer title="Emergency Types" icon={<PieChart className="text-purple-500" size={20} />}>
               <Doughnut data={typeData} options={doughnutOptions} />
               <div className="absolute inset-0 flex items-center justify-center pointer-events-none pr-[130px] opacity-80">
                  <div className="text-center">
                      <span className="block text-3xl font-bold text-gray-800 dark:text-white">{emergencies.length}</span>
                      <span className="text-xs text-gray-500 uppercase">Total</span>
                  </div>
               </div>
          </ChartContainer>
        </div>

        {/* Trend Analysis - Full Width */}
        <div className="lg:col-span-2">
            <ChartContainer 
                title="Trend Analysis" 
                icon={<Activity className="text-red-500" size={20} />} 
                subtitle={chartRange === 'week' ? 'Last 7 Days' : 'Last 24 Hours'}
                action={
                    <div className="flex bg-gray-100 dark:bg-gray-700 rounded-lg p-1 gap-1">
                        <button 
                            onClick={() => setChartRange('week')}
                            className={`px-3 py-1 text-xs font-bold rounded-md transition-all ${chartRange === 'week' ? 'bg-white dark:bg-gray-600 shadow text-primary' : 'text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-600'}`}
                        >
                            7 Days
                        </button>
                        <button 
                            onClick={() => setChartRange('day')}
                            className={`px-3 py-1 text-xs font-bold rounded-md transition-all ${chartRange === 'day' ? 'bg-white dark:bg-gray-600 shadow text-primary' : 'text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-600'}`}
                        >
                            24 Hours
                        </button>
                        <ZoomIn size={14} className="text-gray-400 self-center ml-1 mr-1" />
                    </div>
                }
            >
                 {hasData ? (
                      <div className="w-full h-full cursor-crosshair">
                          <Line data={timelineData} options={commonOptions} />
                      </div>
                  ) : (
                      <div className="text-gray-400">No recent activity data</div>
                  )}
            </ChartContainer>
        </div>
      </div>

      {/* Actions */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-8">
        <Button variant="danger" className="h-32 flex flex-col items-center justify-center gap-3 text-xl rounded-2xl shadow-lg hover:shadow-red-500/30 transition-all transform hover:-translate-y-1" onClick={() => navigate('/new-emergency')}>
          <div className="bg-white/20 p-3 rounded-full"><AlertTriangle size={32} /></div>
          {t('new_emergency')}
        </Button>
        <Button 
            variant="secondary" 
            className={`h-32 flex flex-col items-center justify-center gap-3 text-xl rounded-2xl shadow-lg transition-all transform hover:-translate-y-1 relative overflow-hidden ${escalatedCount > 0 ? 'bg-red-600 hover:bg-red-700 ring-2 ring-offset-2 ring-red-500 animate-pulse' : 'hover:shadow-gray-500/30'}`} 
            onClick={() => navigate('/active-alerts')}
        >
          <div className="bg-white/20 p-3 rounded-full"><List size={32} /></div>
          {t('active_alerts')}
          {escalatedCount > 0 && (
             <span className="absolute top-2 right-2 bg-white text-red-600 text-xs px-2 py-1 rounded-full font-bold shadow-sm">
                 {escalatedCount} Escalated
             </span>
          )}
        </Button>
        <Button className="h-32 flex flex-col items-center justify-center gap-3 text-xl rounded-2xl shadow-lg hover:shadow-indigo-500/30 transition-all transform hover:-translate-y-1 bg-gradient-to-br from-indigo-500 to-purple-600 text-white border-0" onClick={() => navigate('/personal-report')}>
            <div className="bg-white/20 p-3 rounded-full"><FileBarChart size={32} /></div>
            {t('personal_report')}
        </Button>
        {isAdmin ? (
          <Button variant="primary" className="h-32 flex flex-col items-center justify-center gap-3 text-xl rounded-2xl shadow-lg hover:shadow-blue-500/30 transition-all transform hover:-translate-y-1" onClick={() => navigate('/admin')}>
            <div className="bg-white/20 p-3 rounded-full"><Settings size={32} /></div>
            {t('admin_panel')}
          </Button>
        ) : (
          <Button variant="primary" className="h-32 flex flex-col items-center justify-center gap-3 text-xl rounded-2xl shadow-lg hover:shadow-blue-500/30 transition-all transform hover:-translate-y-1 bg-gradient-to-br from-blue-500 to-cyan-600 text-white border-0" onClick={() => navigate('/admin/roles')}>
             <div className="bg-white/20 p-3 rounded-full"><UserCog size={32} /></div>
             My Profile
          </Button>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
