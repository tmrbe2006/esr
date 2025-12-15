import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/Button';
import { ArrowLeft, FileText, Search, Printer, Calendar, User, CheckCircle, XCircle, Download, ChevronUp, ChevronDown, Bot, Filter, Clock } from 'lucide-react';
import { EmergencyStatus } from '../../types';
import i18n from '../../i18n';

const CaseReports = () => {
  const { emergencies, users } = useApp();
  const navigate = useNavigate();
  const { t } = useTranslation();

  // Filters State
  const [statusFilter, setStatusFilter] = useState<string>('closed'); // 'all', 'active', 'closed'
  const [creatorFilter, setCreatorFilter] = useState('');
  const [closerFilter, setCloserFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Sorting State
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' }>({ key: 'createdAt', direction: 'desc' });

  // Helper to get User Name by ID
  const getUserName = (userId?: string) => {
    if (!userId) return 'N/A';
    const user = users.find(u => u.id === userId);
    return user ? user.name : userId; // Return name if found, else ID
  };

  // Helper to calculate duration
  const getDuration = (e: any) => {
      const end = e.closedAt ? e.closedAt : Date.now();
      return end - e.createdAt;
  };

  // Filter Logic
  const filteredCases = useMemo(() => {
    let data = emergencies.filter(e => {
      // 1. Status Filter
      if (statusFilter !== 'all') {
          if (statusFilter === 'active' && e.status !== EmergencyStatus.ACTIVE) return false;
          if (statusFilter === 'closed' && e.status !== EmergencyStatus.CLOSED) return false;
      }

      // 2. Creator Filter
      const creatorName = e.creatorName?.toLowerCase() || '';
      if (creatorFilter && !creatorName.includes(creatorFilter.toLowerCase())) return false;

      // 3. Closer Filter
      const closerName = getUserName(e.closedBy).toLowerCase();
      if (closerFilter && !closerName.includes(closerFilter.toLowerCase())) return false;

      // 4. Date Range Filter
      const caseDate = new Date(e.createdAt).setHours(0,0,0,0);
      
      if (startDate) {
        const start = new Date(startDate).setHours(0,0,0,0);
        if (caseDate < start) return false;
      }
      
      if (endDate) {
        const end = new Date(endDate).setHours(23,59,59,999);
        if (caseDate > end) return false;
      }

      return true;
    });

    // Sorting Logic
    if (sortConfig) {
        data.sort((a, b) => {
            let aValue: any = a[sortConfig.key as keyof typeof a];
            let bValue: any = b[sortConfig.key as keyof typeof b];

            // Special handling for calculated fields
            if (sortConfig.key === 'duration') {
                aValue = getDuration(a);
                bValue = getDuration(b);
            } else if (sortConfig.key === 'closedBy') {
                aValue = getUserName(a.closedBy);
                bValue = getUserName(b.closedBy);
            }

            if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
            if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
            return 0;
        });
    }

    return data;
  }, [emergencies, statusFilter, creatorFilter, closerFilter, startDate, endDate, users, sortConfig]);

  const handleSort = (key: string) => {
      setSortConfig(prev => ({
          key,
          direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc'
      }));
  };

  const handlePrint = () => {
    const isRtl = i18n.language === 'ar';
    const dir = isRtl ? 'rtl' : 'ltr';
    const date = new Date().toLocaleString(isRtl ? 'ar-EG' : 'en-US');

    // Generate rows HTML
    const rowsHtml = filteredCases.map(c => {
        const durationMs = getDuration(c);
        const durationMins = Math.floor(durationMs / 60000);
        const durationStr = `${Math.floor(durationMins / 60)}h ${durationMins % 60}m`;
        
        return `
            <tr>
                <td>${c.typeName} ${c.escalated ? '<span class="badge">Escalated</span>' : ''}</td>
                <td>${c.locationName}</td>
                <td>${new Date(c.createdAt).toLocaleDateString()} ${new Date(c.createdAt).toLocaleTimeString()}</td>
                <td>${c.creatorName}</td>
                <td>${c.closedAt ? new Date(c.closedAt).toLocaleDateString() : '-'}</td>
                <td>${getUserName(c.closedBy)}</td>
                <td>${durationStr}</td>
                <td>${c.status}</td>
            </tr>
        `;
    }).join('');

    const printWindow = window.open('', '_blank', 'width=1000,height=800');
    
    if (printWindow) {
        const htmlContent = `
            <!DOCTYPE html>
            <html dir="${dir}" lang="${i18n.language}">
            <head>
              <title>Case Reports</title>
              <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700&display=swap" rel="stylesheet">
              <style>
                body { 
                    font-family: 'Cairo', sans-serif; 
                    padding: 20px; 
                    color: #333; 
                }
                .header {
                    text-align: center;
                    border-bottom: 2px solid #333;
                    padding-bottom: 10px;
                    margin-bottom: 20px;
                }
                h1 { margin: 0; font-size: 24px; }
                p { margin: 5px 0; color: #666; font-size: 12px; }
                table {
                    width: 100%;
                    border-collapse: collapse;
                    font-size: 12px;
                }
                th, td {
                    border: 1px solid #ddd;
                    padding: 8px;
                    text-align: ${isRtl ? 'right' : 'left'};
                }
                th {
                    background-color: #f2f2f2;
                    font-weight: bold;
                }
                .badge {
                    background-color: #fee2e2;
                    color: #991b1b;
                    padding: 2px 4px;
                    border-radius: 4px;
                    font-size: 10px;
                    margin-right: 5px;
                }
                @media print {
                    @page { margin: 1cm; size: landscape; }
                }
              </style>
            </head>
            <body>
              <div class="header">
                <h1>${t('general_report')}</h1>
                <p>Generated on: ${date}</p>
                <p>Total Records: ${filteredCases.length}</p>
              </div>
              
              <table>
                <thead>
                    <tr>
                        <th>Emergency Type</th>
                        <th>Location</th>
                        <th>Open Date</th>
                        <th>Opened By</th>
                        <th>Close Date</th>
                        <th>Closed By</th>
                        <th>Duration</th>
                        <th>Status</th>
                    </tr>
                </thead>
                <tbody>
                    ${rowsHtml}
                </tbody>
              </table>
              
              <script>
                  window.onload = function() {
                      setTimeout(function() {
                          window.print();
                          window.close();
                      }, 800);
                  };
              </script>
            </body>
            </html>
        `;
        
        printWindow.document.open();
        printWindow.document.write(htmlContent);
        printWindow.document.close();
    } else {
        alert("Pop-up blocked! Please allow pop-ups for this website to use the Print feature.");
    }
  };

  const handleExportCSV = () => {
      const headers = ["Type", "Status", "Location", "Opened Date", "Opened By", "Closed Date", "Closed By", "Duration (Minutes)", "Notes", "AI Summary"];
      
      const csvRows = [
          headers.join(','),
          ...filteredCases.map(c => {
              const durationMins = Math.floor(getDuration(c) / 60000);
              const aiSummary = c.aiReport ? c.aiReport.replace(/(\r\n|\n|\r)/gm, " ").replace(/"/g, '""').substring(0, 200) : "";
              const notes = c.notes ? c.notes.replace(/(\r\n|\n|\r)/gm, " ").replace(/"/g, '""') : "";

              return [
                  `"${c.typeName}"`,
                  `"${c.status}"`,
                  `"${c.locationName}"`,
                  `"${new Date(c.createdAt).toLocaleString()}"`,
                  `"${c.creatorName}"`,
                  `"${c.closedAt ? new Date(c.closedAt).toLocaleString() : ''}"`,
                  `"${getUserName(c.closedBy)}"`,
                  durationMins,
                  `"${notes}"`,
                  `"${aiSummary}"`
              ].join(',');
          })
      ];

      const csvContent = "data:text/csv;charset=utf-8," + csvRows.join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `cases_report_${new Date().toISOString().slice(0,10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
  };

  const setDatePreset = (days: number) => {
      const end = new Date();
      const start = new Date();
      start.setDate(end.getDate() - days);
      setStartDate(start.toISOString().split('T')[0]);
      setEndDate(end.toISOString().split('T')[0]);
  };

  const clearFilters = () => {
      setCreatorFilter('');
      setCloserFilter('');
      setStartDate('');
      setEndDate('');
      setStatusFilter('all');
  };

  const SortIcon = ({ column }: { column: string }) => {
      if (sortConfig.key !== column) return <span className="opacity-20 ml-1"><ChevronUp size={14} /></span>;
      return sortConfig.direction === 'asc' ? <ChevronUp size={14} className="text-primary ml-1" /> : <ChevronDown size={14} className="text-primary ml-1" />;
  };

  return (
    <div className="space-y-6 max-w-full overflow-hidden">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-center gap-4 border-b pb-4 dark:border-gray-700 print:hidden">
        <h2 className="text-2xl font-bold text-gray-800 dark:text-white flex items-center gap-2">
          <FileText size={24} className="text-primary" /> {t('general_report')}
        </h2>
        <div className="flex gap-2 w-full md:w-auto">
            <Button variant="secondary" onClick={handleExportCSV} className="flex items-center gap-2 justify-center flex-1 md:flex-none">
                <Download size={18} /> CSV
            </Button>
            <Button variant="secondary" onClick={handlePrint} className="flex items-center gap-2 justify-center flex-1 md:flex-none">
                <Printer size={18} /> {t('print')}
            </Button>
            <Button variant="outline" onClick={() => navigate('/admin')} className="flex items-center gap-2 justify-center flex-1 md:flex-none">
                <ArrowLeft size={16} className="rtl:rotate-0 rotate-180" /> {t('back')}
            </Button>
        </div>
      </div>

      {/* Filters Section */}
      <div className="bg-white dark:bg-gray-800 p-4 rounded-lg shadow-md border border-gray-100 dark:border-gray-700 print:hidden">
          <div className="flex items-center justify-between mb-4">
               <h3 className="font-bold text-gray-700 dark:text-gray-200 flex items-center gap-2">
                   <Search size={18} /> بحث وتصفية
               </h3>
               {(creatorFilter || closerFilter || startDate || endDate || statusFilter !== 'closed') && (
                   <button onClick={clearFilters} className="text-xs text-red-500 hover:underline flex items-center gap-1">
                       <XCircle size={14} /> مسح الفلاتر
                   </button>
               )}
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
              <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1">الحالة</label>
                  <div className="relative">
                      <Filter size={14} className="absolute top-3 left-3 text-gray-400 rtl:right-3 rtl:left-auto" />
                      <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="w-full pl-8 pr-4 rtl:pr-8 rtl:pl-4 py-2 text-sm border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white outline-none focus:ring-2 focus:ring-primary"
                      >
                          <option value="all">الكل (All)</option>
                          <option value="closed">مغلقة (Closed)</option>
                          <option value="active">نشطة (Active)</option>
                      </select>
                  </div>
              </div>

              <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1">فتح بواسطة</label>
                  <div className="relative">
                      <User size={14} className="absolute top-3 left-3 text-gray-400 rtl:right-3 rtl:left-auto" />
                      <input 
                        type="text" 
                        value={creatorFilter}
                        onChange={(e) => setCreatorFilter(e.target.value)}
                        placeholder="اسم المستخدم..."
                        className="w-full pl-8 pr-4 rtl:pr-8 rtl:pl-4 py-2 text-sm border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white focus:ring-2 focus:ring-primary"
                      />
                  </div>
              </div>
              
              <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1">أغلق بواسطة</label>
                  <div className="relative">
                      <CheckCircle size={14} className="absolute top-3 left-3 text-gray-400 rtl:right-3 rtl:left-auto" />
                      <input 
                        type="text" 
                        value={closerFilter}
                        onChange={(e) => setCloserFilter(e.target.value)}
                        placeholder="اسم المستخدم..."
                        className="w-full pl-8 pr-4 rtl:pr-8 rtl:pl-4 py-2 text-sm border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white focus:ring-2 focus:ring-primary"
                      />
                  </div>
              </div>

              <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1 flex justify-between">
                      <span>من تاريخ</span>
                      <button onClick={() => setDatePreset(7)} className="text-[10px] text-blue-500 hover:underline">Last 7d</button>
                  </label>
                  <div className="relative">
                       <Calendar size={14} className="absolute top-3 left-3 text-gray-400 rtl:right-3 rtl:left-auto" />
                       <input 
                         type="date"
                         value={startDate}
                         onChange={(e) => setStartDate(e.target.value)}
                         className="w-full pl-8 pr-4 rtl:pr-8 rtl:pl-4 py-2 text-sm border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white focus:ring-2 focus:ring-primary"
                       />
                  </div>
              </div>

              <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1 flex justify-between">
                      <span>إلى تاريخ</span>
                      <button onClick={() => setDatePreset(30)} className="text-[10px] text-blue-500 hover:underline">Last 30d</button>
                  </label>
                  <div className="relative">
                       <Calendar size={14} className="absolute top-3 left-3 text-gray-400 rtl:right-3 rtl:left-auto" />
                       <input 
                         type="date"
                         value={endDate}
                         onChange={(e) => setEndDate(e.target.value)}
                         className="w-full pl-8 pr-4 rtl:pr-8 rtl:pl-4 py-2 text-sm border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white focus:ring-2 focus:ring-primary"
                       />
                  </div>
              </div>
          </div>
      </div>

      {/* Results Table */}
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 overflow-hidden">
         <div className="overflow-x-auto">
             <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                 <thead className="bg-gray-50 dark:bg-gray-900">
                     <tr>
                         <th onClick={() => handleSort('typeName')} className="px-6 py-3 text-right text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 select-none">
                             <div className="flex items-center">نوع الطوارئ <SortIcon column="typeName" /></div>
                         </th>
                         <th onClick={() => handleSort('locationName')} className="px-6 py-3 text-right text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 select-none">
                             <div className="flex items-center">الموقع <SortIcon column="locationName" /></div>
                         </th>
                         <th onClick={() => handleSort('createdAt')} className="px-6 py-3 text-right text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 select-none">
                             <div className="flex items-center">تاريخ الفتح <SortIcon column="createdAt" /></div>
                         </th>
                         <th className="px-6 py-3 text-right text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">فتح بواسطة</th>
                         <th onClick={() => handleSort('closedAt')} className="px-6 py-3 text-right text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 select-none">
                             <div className="flex items-center">تاريخ الإغلاق <SortIcon column="closedAt" /></div>
                         </th>
                         <th onClick={() => handleSort('closedBy')} className="px-6 py-3 text-right text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 select-none">
                             <div className="flex items-center">أغلق بواسطة <SortIcon column="closedBy" /></div>
                         </th>
                         <th onClick={() => handleSort('duration')} className="px-6 py-3 text-right text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 select-none">
                             <div className="flex items-center"><Clock size={12} className="mr-1"/> المدة <SortIcon column="duration" /></div>
                         </th>
                         <th className="px-6 py-3 text-right text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider print:hidden">ملاحظات</th>
                     </tr>
                 </thead>
                 <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                     {filteredCases.length === 0 ? (
                         <tr>
                             <td colSpan={8} className="px-6 py-8 text-center text-gray-500">لا توجد حالات مطابقة للفلاتر</td>
                         </tr>
                     ) : (
                         filteredCases.map(c => {
                             const durationMs = getDuration(c);
                             const durationMins = Math.floor(durationMs / 60000);
                             const durationStr = `${Math.floor(durationMins / 60)}h ${durationMins % 60}m`;

                             return (
                                 <tr key={c.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                                     <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">
                                         <div className="flex items-center gap-2">
                                            {c.typeName}
                                            {c.escalated && <span className="text-[10px] bg-red-100 text-red-800 px-2 py-0.5 rounded-full">تصعيد</span>}
                                            {c.status === 'active' && <span className="text-[10px] bg-green-100 text-green-800 px-2 py-0.5 rounded-full animate-pulse">نشطة</span>}
                                         </div>
                                     </td>
                                     <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-300">{c.locationName}</td>
                                     <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-300" dir="ltr">
                                         {new Date(c.createdAt).toLocaleDateString()} <span className="text-xs text-gray-400">{new Date(c.createdAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                                     </td>
                                     <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-300">{c.creatorName}</td>
                                     <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-300" dir="ltr">
                                         {c.closedAt ? new Date(c.closedAt).toLocaleDateString() : '-'}
                                     </td>
                                     <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-green-600 dark:text-green-400">
                                         {getUserName(c.closedBy)}
                                     </td>
                                     <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-300 font-mono">{durationStr}</td>
                                     <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-300 print:hidden relative group">
                                         <div className="max-w-[200px] truncate" title={c.notes}>
                                            {c.notes || '-'}
                                         </div>
                                         {c.aiReport && (
                                             <div className="absolute top-1/2 -right-2 transform -translate-y-1/2 group">
                                                 <Bot size={18} className="text-blue-500 cursor-help" />
                                                 {/* Tooltip for AI Summary */}
                                                 <div className="hidden group-hover:block absolute bottom-full right-0 mb-2 w-64 bg-gray-900 text-white text-xs p-3 rounded shadow-lg z-50 pointer-events-none">
                                                     <div className="font-bold border-b border-gray-700 pb-1 mb-1 text-blue-300">AI Summary</div>
                                                     <div className="line-clamp-6">{c.aiReport.replace(/[*#]/g, '')}</div>
                                                 </div>
                                             </div>
                                         )}
                                     </td>
                                 </tr>
                             );
                         })
                     )}
                 </tbody>
             </table>
         </div>
         <div className="bg-gray-50 dark:bg-gray-900 px-6 py-3 border-t dark:border-gray-700 flex justify-between items-center">
             <span className="text-sm text-gray-500">العدد الإجمالي: {filteredCases.length}</span>
         </div>
      </div>
    </div>
  );
};

export default CaseReports;