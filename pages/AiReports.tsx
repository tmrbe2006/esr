import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { generateEmergencyReport, generateGeneralReport, generatePredictiveAnalysis } from '../services/geminiService';
import { Bot, FileText, CheckCircle, BarChart2, FileDown, ArrowLeft, Printer, Loader2, BrainCircuit, ChevronRight, ChevronLeft, Menu } from 'lucide-react';
import { Emergency } from '../types';
import { useNavigate } from 'react-router-dom';
import i18n from '../i18n';
import ReactMarkdown from 'react-markdown';
import { motion, AnimatePresence } from 'framer-motion';

const AiReports = () => {
  const { emergencies, updateEmergencyReport } = useApp();
  const { t } = useTranslation();
  const navigate = useNavigate();
  
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [report, setReport] = useState<string>('');
  const [generating, setGenerating] = useState(false);
  const reportContentRef = useRef<HTMLDivElement>(null);
  const isRtl = i18n.language === 'ar';

  const closedEmergencies = emergencies.filter(e => e.status === 'closed');

  const handleSelectSingle = (e: Emergency) => {
    setSelectedId(e.id);
    setReport(e.aiReport || '');
    // Auto scroll to top on mobile when switching
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectGeneral = () => {
    setSelectedId('general');
    setReport('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectPredictive = () => {
      setSelectedId('predictive');
      setReport('');
      window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Custom Back Handler for Mobile Master-Detail view
  const handleBack = () => {
    if (selectedId) {
        setSelectedId(null);
        setReport('');
    } else {
        navigate('/admin');
    }
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setReport('');
    
    try {
        if (selectedId === 'general') {
        const result = await generateGeneralReport(closedEmergencies);
        setReport(result);
        } else if (selectedId === 'predictive') {
        const result = await generatePredictiveAnalysis(emergencies);
        setReport(result);
        } else {
        const selectedEmergency = closedEmergencies.find(e => e.id === selectedId);
        if (selectedEmergency) {
            const result = await generateEmergencyReport(selectedEmergency, []);
            setReport(result);
            await updateEmergencyReport(selectedEmergency.id, result);
        }
        }
    } catch (e) {
        console.error(e);
    } finally {
        setGenerating(false);
    }
  };

  const handlePrint = () => {
    if (!report || !reportContentRef.current) return;

    const dir = isRtl ? 'rtl' : 'ltr';
    const title = selectedId === 'general' ? t('general_report') : (selectedId === 'predictive' ? 'Predictive Analysis' : `${t('ai_report')} #${selectedId}`);
    const date = new Date().toLocaleString(isRtl ? 'ar-EG' : 'en-US');
    
    const renderedContent = reportContentRef.current.innerHTML;

    const printWindow = window.open('', '_blank', 'width=900,height=800');
    if (printWindow) {
        const htmlContent = `
            <!DOCTYPE html>
            <html dir="${dir}" lang="${i18n.language}">
            <head>
              <title>${title}</title>
              <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700&display=swap" rel="stylesheet">
              <style>
                body { 
                    font-family: 'Cairo', sans-serif; 
                    padding: 40px; 
                    line-height: 1.6; 
                    color: #1f2937; 
                    background: #fff;
                    margin: 0;
                }
                .header {
                    text-align: center;
                    border-bottom: 3px solid #1976d2;
                    padding-bottom: 20px;
                    margin-bottom: 30px;
                }
                .header h1 {
                    margin: 0;
                    font-size: 28px;
                    color: #111827;
                }
                .header p {
                    margin: 5px 0 0;
                    color: #6b7280;
                    font-size: 14px;
                }
                .meta-box {
                    background: #f3f4f6;
                    padding: 15px;
                    border-radius: 8px;
                    margin-bottom: 30px;
                    border-${isRtl ? 'right' : 'left'}: 4px solid #1976d2;
                    display: flex;
                    justify-content: space-between;
                }
                /* Style the report content */
                .report-content {
                    font-size: 16px;
                    text-align: justify;
                }
                .report-content h1, .report-content h2, .report-content h3 {
                    color: #111827;
                    margin-top: 1.5em;
                    margin-bottom: 0.5em;
                    font-weight: 700;
                }
                .report-content p {
                    margin-bottom: 1em;
                }
                .report-content ul, .report-content ol {
                    margin-bottom: 1em;
                    padding-${isRtl ? 'right' : 'left'}: 1.5em;
                }
                .report-content li {
                    margin-bottom: 0.5em;
                }
                .report-content strong {
                    color: #1976d2;
                    font-weight: 700;
                }
                .footer {
                    margin-top: 50px;
                    text-align: center;
                    font-size: 12px;
                    color: #9ca3af;
                    border-top: 1px solid #e5e7eb;
                    padding-top: 20px;
                }
                @media print {
                    @page { margin: 2cm; }
                    body { -webkit-print-color-adjust: exact; }
                }
              </style>
            </head>
            <body>
              <div class="header">
                <h1>${isRtl ? 'نظام الاستجابة للطوارئ - تقرير ذكي' : 'Emergency Response System - AI Report'}</h1>
                <p>${date}</p>
              </div>
              <div class="meta-box">
                 <div><strong>${isRtl ? 'نوع التقرير' : 'Report Type'}:</strong> ${title}</div>
                 <div><strong>System:</strong> ESR AI Analysis</div>
              </div>
              <div class="report-content">
                ${renderedContent}
              </div>
              <div class="footer">
                Generated automatically by ESR System powered by Gemini AI
              </div>
              <script>
                  window.onload = function() {
                      setTimeout(function() {
                          window.print();
                          window.close();
                      }, 500);
                  };
              </script>
            </body>
            </html>
        `;
        printWindow.document.write(htmlContent);
        printWindow.document.close();
    } else {
        alert("Please allow popups to print.");
    }
  };

  const handleExportPdf = () => {
    const element = document.getElementById('report-content-wrapper');
    if (!element) return;
    const originalOverflow = element.style.overflow;
    const originalHeight = element.style.height;
    element.style.overflow = 'visible';
    element.style.height = 'auto';

    // @ts-ignore
    if (typeof window.html2pdf !== 'undefined') {
      const opt = {
        margin: [10, 10, 10, 10],
        filename: `ESR-Report-${selectedId || 'general'}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, scrollY: 0 },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      };
      
      // @ts-ignore
      window.html2pdf().set(opt).from(element).save().then(() => {
          element.style.overflow = originalOverflow;
          element.style.height = originalHeight;
      });
    } else {
      alert("PDF library loading... Please try again.");
      element.style.overflow = originalOverflow;
      element.style.height = originalHeight;
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-80px)] md:h-[calc(100vh-100px)] gap-4">
        {/* Top Header */}
        <div className="flex justify-between items-center bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700">
            <div className="flex items-center gap-3">
                 <div className="bg-primary/10 p-2 rounded-lg text-primary">
                    <Bot size={24} />
                 </div>
                 <div>
                     <h2 className="text-xl font-bold text-gray-800 dark:text-white leading-tight">
                         {t('ai_report')}
                     </h2>
                     {selectedId && (
                         <p className="text-xs text-gray-500 md:hidden">
                            {selectedId === 'general' ? 'General' : selectedId === 'predictive' ? 'Predictive' : 'Case Detail'}
                         </p>
                     )}
                 </div>
            </div>
            <Button variant="outline" onClick={handleBack} className="!px-3 !py-2">
                {selectedId ? (
                     // Mobile: Back to list. Desktop: Back to Admin
                     <span className="flex items-center gap-2">
                         <ChevronLeft size={18} className="rtl:rotate-180" /> 
                         <span className="hidden md:inline">{t('back')}</span>
                         <span className="md:hidden">{t('back')}</span>
                     </span>
                ) : (
                    <span className="flex items-center gap-2">
                        <ArrowLeft size={18} className="rtl:rotate-180" /> 
                        <span className="hidden md:inline">{t('back')}</span>
                    </span>
                )}
            </Button>
        </div>

        {/* Main Layout: Responsive Split View */}
        <div className="flex flex-1 gap-6 overflow-hidden relative">
            
            {/* Sidebar List (Full width on mobile if no selection) */}
            <div className={`
                flex-col bg-white dark:bg-gray-800 rounded-xl shadow-md overflow-hidden border border-gray-100 dark:border-gray-700 transition-all duration-300
                w-full md:w-1/3 lg:w-1/4
                ${selectedId ? 'hidden md:flex' : 'flex'}
            `}>
                <div className="p-4 border-b dark:border-gray-700 bg-gray-50 dark:bg-gray-900 font-bold text-gray-700 dark:text-gray-200 flex items-center gap-2">
                    <Menu size={16} /> Available Reports
                </div>
                <div className="flex-1 overflow-y-auto p-3 space-y-3">
                
                    {/* General Report Option */}
                    <div 
                        onClick={handleSelectGeneral}
                        className={`p-4 rounded-xl cursor-pointer transition-all border-l-4 flex items-center justify-between shadow-sm group ${selectedId === 'general' ? 'bg-indigo-50 dark:bg-indigo-900/30 border-indigo-500 ring-1 ring-indigo-200 dark:ring-indigo-800' : 'bg-white dark:bg-gray-700 hover:bg-gray-50 dark:hover:bg-gray-600 border-transparent'}`}
                    >
                        <div className="flex items-center gap-3">
                            <div className={`p-2 rounded-full ${selectedId === 'general' ? 'bg-indigo-200 dark:bg-indigo-700 text-indigo-700 dark:text-white' : 'bg-gray-100 dark:bg-gray-600 text-gray-500 dark:text-gray-300'}`}>
                                <BarChart2 size={20} />
                            </div>
                            <div>
                                <div className="font-bold text-gray-800 dark:text-white text-sm">{t('general_report')}</div>
                                <div className="text-[10px] text-gray-500 dark:text-gray-400">All Analytics</div>
                            </div>
                        </div>
                        {isRtl ? <ChevronLeft size={16} className="text-gray-300" /> : <ChevronRight size={16} className="text-gray-300" />}
                    </div>

                    {/* Predictive Report Option */}
                    <div 
                        onClick={handleSelectPredictive}
                        className={`p-4 rounded-xl cursor-pointer transition-all border-l-4 flex items-center justify-between shadow-sm group ${selectedId === 'predictive' ? 'bg-purple-50 dark:bg-purple-900/30 border-purple-500 ring-1 ring-purple-200 dark:ring-purple-800' : 'bg-white dark:bg-gray-700 hover:bg-gray-50 dark:hover:bg-gray-600 border-transparent'}`}
                    >
                        <div className="flex items-center gap-3">
                            <div className={`p-2 rounded-full ${selectedId === 'predictive' ? 'bg-purple-200 dark:bg-purple-700 text-purple-700 dark:text-white' : 'bg-gray-100 dark:bg-gray-600 text-gray-500 dark:text-gray-300'}`}>
                                <BrainCircuit size={20} />
                            </div>
                            <div>
                                <div className="font-bold text-gray-800 dark:text-white text-sm">Strategic Forecast</div>
                                <div className="text-[10px] text-gray-500 dark:text-gray-400">Predictive AI</div>
                            </div>
                        </div>
                        {isRtl ? <ChevronLeft size={16} className="text-gray-300" /> : <ChevronRight size={16} className="text-gray-300" />}
                    </div>
                    
                    <div className="px-2 py-2 text-[10px] font-bold text-gray-400 uppercase tracking-wider">Individual Cases ({closedEmergencies.length})</div>

                    {closedEmergencies.length === 0 ? (
                        <div className="p-8 text-center text-gray-400 bg-gray-50 dark:bg-gray-900/50 rounded-xl border border-dashed border-gray-200 dark:border-gray-700">
                            No closed cases found
                        </div>
                    ) : (
                        closedEmergencies.map(e => (
                            <div 
                                key={e.id}
                                onClick={() => handleSelectSingle(e)}
                                className={`p-3 rounded-xl cursor-pointer transition-all border-l-4 flex justify-between items-center ${selectedId === e.id ? 'bg-blue-50 dark:bg-blue-900/30 border-blue-500 shadow-md' : 'bg-white dark:bg-gray-700 hover:bg-gray-50 dark:hover:bg-gray-600 border-transparent'}`}
                            >
                                <div>
                                    <div className="font-bold text-sm text-gray-800 dark:text-gray-200">{e.typeName}</div>
                                    <div className="text-[10px] text-gray-500 flex items-center gap-1">
                                        <span>{new Date(e.createdAt).toLocaleDateString()}</span>
                                        <span>•</span>
                                        <span className="truncate max-w-[80px]">{e.locationName}</span>
                                    </div>
                                </div>
                                {e.aiReport ? (
                                    <CheckCircle size={16} className="text-green-500" />
                                ) : (
                                    <div className="w-2 h-2 rounded-full bg-gray-300 dark:bg-gray-500"></div>
                                )}
                            </div>
                        ))
                    )}
                </div>
            </div>

            {/* Content View (Full width on mobile if selection active) */}
            <div className={`
                flex-1 flex flex-col gap-4 overflow-hidden
                w-full
                ${!selectedId ? 'hidden md:flex' : 'flex'}
            `}>
                 {/* 1. Detail Header Panel */}
                <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-4 md:p-6 border border-gray-100 dark:border-gray-700 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div>
                        <h2 className="text-lg md:text-xl font-bold dark:text-white flex items-center gap-2">
                        {selectedId ? (
                            selectedId === 'general' ? <><BarChart2 className="text-indigo-500"/> {t('general_report')}</> :
                            selectedId === 'predictive' ? <><BrainCircuit className="text-purple-500"/> Strategy & Risks</> :
                            <><FileText className="text-blue-500"/> Case Analysis</>
                        ) : "Select a Report"}
                        </h2>
                        {selectedId && (
                            <p className="text-xs text-gray-500 mt-1 hidden md:block">
                                {selectedId === 'general' ? t('general_report_desc') :
                                selectedId === 'predictive' ? "Forward-looking analysis based on historical data patterns." :
                                `Case ID: ${selectedId}`}
                            </p>
                        )}
                    </div>
                    
                    {/* Actions Toolbar */}
                    {selectedId && (
                        <div id="report-actions" className="flex items-center gap-2 w-full md:w-auto">
                             {report && (
                                <div className="flex gap-2 mr-2">
                                    <button onClick={handlePrint} className="p-2 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors" title={t('print')}>
                                        <Printer size={20} />
                                    </button>
                                    <button onClick={handleExportPdf} className="p-2 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors" title={t('export_pdf')}>
                                        <FileDown size={20} />
                                    </button>
                                </div>
                             )}
                             <Button onClick={handleGenerate} disabled={generating} className="flex-1 md:flex-none justify-center min-w-[140px] shadow-lg shadow-blue-500/20">
                                {generating ? <><Loader2 className="animate-spin mr-2" size={18} /> {t('loading')}</> : (
                                    <>
                                        {selectedId === 'general' ? t('analyze_all') : t('generate_report')}
                                        <Bot className="ml-2" size={18} />
                                    </>
                                )}
                            </Button>
                        </div>
                    )}
                </div>

                {/* 2. Content Area */}
                <div id="report-content-wrapper" className="flex-1 bg-white dark:bg-gray-800 rounded-xl shadow-md p-6 md:p-8 overflow-y-auto border border-gray-100 dark:border-gray-700 relative">
                    {generating ? (
                        <div className="flex flex-col items-center justify-center h-full text-gray-500 animate-pulse">
                            <div className="bg-blue-50 dark:bg-blue-900/20 p-6 rounded-full mb-4">
                                <Bot size={48} className="text-blue-500" />
                            </div>
                            <p className="text-lg font-medium dark:text-gray-300">Gemini AI is analyzing...</p>
                            <p className="text-sm">Generating comprehensive insights</p>
                        </div>
                    ) : report ? (
                        <article className="prose prose-sm md:prose-base dark:prose-invert max-w-none">
                            <div ref={reportContentRef} className="font-sans text-gray-800 dark:text-gray-200 leading-relaxed">
                                <ReactMarkdown>{report}</ReactMarkdown>
                            </div>
                        </article>
                    ) : (
                        <div className="flex flex-col items-center justify-center h-full text-gray-400">
                        {selectedId ? (
                            <>
                                <motion.div 
                                    initial={{ scale: 0.9, opacity: 0 }}
                                    animate={{ scale: 1, opacity: 1 }}
                                    className="bg-gray-50 dark:bg-gray-700/50 p-8 rounded-full mb-6"
                                >
                                    {selectedId === 'general' ? <BarChart2 size={64} className="text-indigo-300" /> : <FileText size={64} className="text-gray-300" />}
                                </motion.div>
                                <p className="text-lg text-center px-4">Tap <span className="font-bold text-primary">Generate Report</span> to create a new AI analysis.</p>
                            </>
                        ) : (
                             <div className="text-center p-6">
                                <FileText size={64} className="mx-auto mb-4 text-gray-200 dark:text-gray-700" />
                                <h3 className="text-xl font-bold text-gray-700 dark:text-gray-300 mb-2">Select a Report</h3>
                                <p className="text-sm max-w-xs mx-auto">Choose a case or general report from the menu to view details.</p>
                             </div>
                        )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    </div>
  );
};

export default AiReports;