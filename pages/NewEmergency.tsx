import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { useApp } from '../context/AppContext';
import { motion, AnimatePresence } from 'framer-motion';
import { MapPin, AlertCircle, Camera, Upload, Bot, X, Loader2, Sparkles } from 'lucide-react';
import { db } from '../firebase';
import { collection, onSnapshot } from 'firebase/firestore';
import { EmergencyType, Location } from '../types';
import { analyzeIncidentImage } from '../services/geminiService';

const NewEmergency = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { createEmergency, isOfflineMode } = useApp();
  
  // State for dynamic data
  const [types, setTypes] = useState<EmergencyType[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  // Form State
  const [typeId, setTypeId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Image Analysis State
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [analyzingImage, setAnalyzingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Default Fallback Data
  const defaultTypes: EmergencyType[] = [
    { id: 'fire', type_name: 'Fire', description: 'Fire detected', severity_level: 'High', alert_color: '#ef4444', default_procedures: 'Evacuate immediately' },
    { id: 'medical', type_name: 'Medical', description: 'Medical emergency', severity_level: 'High', alert_color: '#3b82f6', default_procedures: 'Call medical team' },
    { id: 'security', type_name: 'Security', description: 'Security breach', severity_level: 'Medium', alert_color: '#f59e0b', default_procedures: 'Secure area' }
  ];
  const defaultLocations: Location[] = [
    { id: 'lobby', name: 'Main Lobby', floor_number: '1', coords: { lat: 0, lng: 0 } },
    { id: 'wing-a', name: 'Wing A', floor_number: '1', coords: { lat: 0, lng: 0 } },
    { id: 'wing-b', name: 'Wing B', floor_number: '2', coords: { lat: 0, lng: 0 } }
  ];

  const loadDefaults = () => {
    setTypes(defaultTypes);
    setLocations(defaultLocations);
    setTypeId(defaultTypes[0].id);
    setLocationId(defaultLocations[0].id);
    setLoadingData(false);
  };

  // Fetch Data from Firestore on Mount
  useEffect(() => {
    setLoadingData(true);

    if (isOfflineMode) {
      loadDefaults();
      return;
    }
    
    // Listener for Types
    const unsubscribeTypes = onSnapshot(collection(db, 'emergency_types'), (snapshot) => {
      const loadedTypes = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as EmergencyType[];
      
      setTypes(loadedTypes);
      if (loadedTypes.length > 0 && !typeId) {
        setTypeId(loadedTypes[0].id);
      }
    }, (error) => {
        console.warn("Error loading emergency types (Permissions or Offline):", error.code);
        setTypes(defaultTypes);
        if (!typeId) setTypeId(defaultTypes[0].id);
    });

    // Listener for Locations
    const unsubscribeLocs = onSnapshot(collection(db, 'locations'), (snapshot) => {
      const loadedLocs = snapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          coords: data.coords || { lat: 0, lng: 0 }
        };
      }) as Location[];

      setLocations(loadedLocs);
      if (loadedLocs.length > 0 && !locationId) {
        setLocationId(loadedLocs[0].id);
      }
      setLoadingData(false);
    }, (error) => {
        console.warn("Error loading locations (Permissions or Offline):", error.code);
        setLocations(defaultLocations);
        if (!locationId) setLocationId(defaultLocations[0].id);
        setLoadingData(false);
    });

    return () => {
      unsubscribeTypes();
      unsubscribeLocs();
    };
  }, [isOfflineMode]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
          const reader = new FileReader();
          reader.onloadend = () => {
              const base64 = reader.result as string;
              setImagePreview(base64);
          };
          reader.readAsDataURL(file);
      }
  };

  const handleAnalyzeImage = async () => {
      if (!imagePreview) return;
      setAnalyzingImage(true);
      try {
          const result = await analyzeIncidentImage(imagePreview);
          
          if (result.typeId) {
              const matchedType = types.find(t => t.id === result.typeId);
              if (matchedType) setTypeId(matchedType.id);
          }
          if (result.description) {
              setNotes(prev => prev ? `${prev}\n[AI Analysis]: ${result.description}` : `[AI Analysis]: ${result.description}`);
          }
      } catch (e) {
          console.error("Analysis failed", e);
          alert("Could not analyze image. Check API configuration.");
      } finally {
          setAnalyzingImage(false);
      }
  };

  // Get selected objects for display logic
  const selectedType = types.find(t => t.id === typeId) || defaultTypes[0];
  const selectedLocation = locations.find(l => l.id === locationId) || defaultLocations[0];

  const handleSubmit = async () => {
    if (!selectedType || !selectedLocation) return;
    
    setIsSubmitting(true);
    try {
      const id = await createEmergency({
        typeId: selectedType.id,
        typeName: selectedType.type_name,
        locationId: selectedLocation.id,
        locationName: selectedLocation.name,
        notes
      });
      navigate(`/alarm/${id}`);
    } catch (e) {
      console.error(e);
      alert("Error creating emergency");
    }
    setIsSubmitting(false);
  };

  if (loadingData) {
    return (
      <div className="flex justify-center items-center h-64">
        <Loader2 className="animate-spin text-primary" size={32} />
      </div>
    );
  }

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-3xl mx-auto space-y-6 pb-20"
    >
      <div 
        className="bg-white dark:bg-gray-800 p-8 rounded-2xl shadow-xl border-t-4 transition-all duration-300 relative overflow-hidden"
        style={{ borderColor: selectedType?.alert_color || '#ef4444' }}
      >
        <div className="absolute top-0 right-0 p-10 opacity-5 pointer-events-none transform rotate-12">
             <AlertCircle size={150} style={{ color: selectedType?.alert_color || '#ef4444' }} />
        </div>

        <h2 className="text-3xl font-bold mb-8 text-gray-800 dark:text-white flex items-center gap-3">
          <div className="p-2 rounded-full bg-red-50 dark:bg-red-900/20" style={{ color: selectedType?.alert_color }}>
             <AlertCircle size={32} />
          </div>
          {t('new_emergency')}
        </h2>
        
        {isOfflineMode && (
             <motion.div 
                initial={{ height: 0, opacity: 0 }} 
                animate={{ height: 'auto', opacity: 1 }}
                className="bg-yellow-50 text-yellow-800 p-3 rounded-lg mb-6 text-sm border border-yellow-200 flex items-center gap-2"
             >
               <Sparkles size={16} /> Offline Mode: Using local fallback data.
             </motion.div>
        )}

        {types.length === 0 || locations.length === 0 ? (
           <div className="bg-red-50 text-red-800 p-4 rounded border border-red-200">
             {t('no_data')} - Check System Admin setup or Network Connection.
           </div>
        ) : (
          <div className="space-y-6">
            
            {/* --- AI VISION SECTION --- */}
            <div className="bg-gray-50 dark:bg-gray-700/30 rounded-xl p-5 border border-dashed border-gray-300 dark:border-gray-600">
                <h3 className="text-sm font-bold text-gray-600 dark:text-gray-300 mb-3 flex items-center gap-2">
                    <Camera size={16} /> Quick Analysis (Optional)
                </h3>
                
                {!imagePreview ? (
                    <div 
                        onClick={() => fileInputRef.current?.click()}
                        className="cursor-pointer h-24 rounded-lg bg-white dark:bg-gray-800 flex flex-col items-center justify-center gap-2 text-gray-400 hover:text-primary hover:border-primary border-2 border-transparent hover:border-dashed transition-all shadow-sm"
                    >
                        <Upload size={24} />
                        <span className="text-xs">Upload Incident Photo for AI Analysis</span>
                    </div>
                ) : (
                    <div className="flex gap-4 items-start">
                        <div className="relative w-24 h-24 rounded-lg overflow-hidden shadow-md border border-gray-200 dark:border-gray-600 group">
                            <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" />
                            <button 
                                onClick={() => { setImagePreview(null); setNotes(''); }}
                                className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                                <X size={12} />
                            </button>
                        </div>
                        <div className="flex-1">
                             <Button 
                                onClick={handleAnalyzeImage} 
                                disabled={analyzingImage}
                                className="w-full mb-2 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white border-none shadow-md"
                             >
                                 {analyzingImage ? (
                                     <><Loader2 className="animate-spin mr-2" size={16} /> Analyzing...</>
                                 ) : (
                                     <><Bot className="mr-2" size={16} /> Analyze Type & Severity</>
                                 )}
                             </Button>
                             <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-tight">
                                 Gemini AI will scan the image to automatically select the emergency type and draft a description.
                             </p>
                        </div>
                    </div>
                )}
                <input type="file" ref={fileInputRef} onChange={handleImageUpload} accept="image/*" className="hidden" />
            </div>


            {/* Emergency Type Selection */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">{t('emergency_type')}</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                 {types.map(type => (
                     <div 
                        key={type.id}
                        onClick={() => setTypeId(type.id)}
                        className={`cursor-pointer rounded-xl p-3 border-2 transition-all duration-200 flex flex-col items-center text-center gap-2 ${typeId === type.id ? 'bg-white dark:bg-gray-700 shadow-md transform scale-105' : 'bg-gray-50 dark:bg-gray-800 border-transparent opacity-70 hover:opacity-100'}`}
                        style={{ borderColor: typeId === type.id ? type.alert_color : 'transparent' }}
                     >
                         <div className="w-8 h-8 rounded-full flex items-center justify-center text-white font-bold shadow-sm" style={{ backgroundColor: type.alert_color }}>
                             {type.type_name.charAt(0)}
                         </div>
                         <span className="text-sm font-bold text-gray-800 dark:text-gray-200">{type.type_name}</span>
                     </div>
                 ))}
              </div>
            </div>

            {/* Location Selection */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">{t('location')}</label>
              <select 
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
                className="w-full p-3 rounded-lg border border-gray-300 dark:bg-gray-700 dark:border-gray-600 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none shadow-sm transition-shadow"
              >
                {locations.map(loc => (
                  <option key={loc.id} value={loc.id}>{loc.name}</option>
                ))}
              </select>
            </div>

            {/* Visual Location Map */}
            <div className="bg-gray-900 h-40 rounded-xl flex items-center justify-center relative overflow-hidden group border border-gray-700 shadow-inner">
              {/* Grid Effect */}
              <div className="absolute inset-0 opacity-20 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:24px_24px]"></div>
              
              <div className="z-10 text-center">
                <div className="relative inline-block">
                    <span className="absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping" style={{ backgroundColor: selectedType?.alert_color }}></span>
                    <MapPin 
                    className="relative z-10 drop-shadow-lg" 
                    size={48} 
                    style={{ color: selectedType?.alert_color || '#ef4444' }} 
                    fill={selectedType?.alert_color || '#ef4444'}
                    />
                </div>
                <div className="mt-3 bg-black/60 backdrop-blur-md px-4 py-1.5 rounded-full shadow-lg border border-gray-600">
                  <p className="text-sm font-bold text-white tracking-wide">
                    {selectedLocation?.name || 'Unknown Location'}
                  </p>
                </div>
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">{t('notes')}</label>
              <textarea 
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full p-3 rounded-lg border border-gray-300 dark:bg-gray-700 dark:border-gray-600 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none shadow-sm transition-shadow"
                rows={3}
                placeholder="Describe the situation or paste AI analysis here..."
              />
            </div>

            {/* Actions */}
            <div className="pt-6 flex gap-4">
              <Button variant="outline" className="flex-1 py-3" onClick={() => navigate('/')}>
                {t('back')}
              </Button>
              <Button 
                variant="danger" 
                className="flex-[2] text-lg font-bold py-3 shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 transition-all"
                style={{ backgroundColor: selectedType?.alert_color, borderColor: selectedType?.alert_color }}
                onClick={handleSubmit}
                disabled={isSubmitting}
              >
                {isSubmitting ? <><Loader2 className="animate-spin mr-2" /> Processing...</> : t('activate_alarm')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
};

export default NewEmergency;