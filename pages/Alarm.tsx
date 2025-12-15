import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { Button } from '../components/Button';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { Clock, Users, MapPin, AlertCircle, Volume2, VolumeX, AlertTriangle, CheckCircle, ArrowRight } from 'lucide-react';
import { ConfirmModal } from '../components/Modal';
import { UserRole } from '../types';

const Alarm = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { emergencies, user, respondToEmergency, closeEmergency, escalateEmergency, settings } = useApp();
  
  const emergency = emergencies.find(e => e.id === id);
  const [elapsedTime, setElapsedTime] = useState('00:00');
  const [minutesElapsed, setMinutesElapsed] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isCloseModalOpen, setIsCloseModalOpen] = useState(false);
  const [isResponding, setIsResponding] = useState(false);
  
  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);

  // Timer logic
  useEffect(() => {
    if (!emergency) return;
    const interval = setInterval(() => {
      const start = emergency.createdAt;
      const now = Date.now();
      const diff = Math.floor((now - start) / 1000);
      const m = Math.floor(diff / 60);
      setMinutesElapsed(m);
      const s = (diff % 60).toString().padStart(2, '0');
      setElapsedTime(`${m.toString().padStart(2, '0')}:${s}`);
    }, 1000);
    return () => clearInterval(interval);
  }, [emergency]);

  // Audio Logic (Web Audio API)
  useEffect(() => {
    if (isMuted) {
      stopSound();
      return;
    }

    // Check Do Not Disturb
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

      if (isDndActive) return;
    }

    playSound();

    return () => stopSound();
  }, [settings, isMuted]);

  const playSound = () => {
    try {
      // Prevent multiple instances
      if (audioCtxRef.current && audioCtxRef.current.state === 'running') return;

      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContext) return;

      const ctx = new AudioContext();
      audioCtxRef.current = ctx;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.connect(gain);
      gain.connect(ctx.destination);

      // Siren configuration
      osc.type = 'sawtooth';
      osc.frequency.value = 500;
      gain.gain.value = 0.2; // Volume

      // Modulate frequency to create siren effect
      const now = ctx.currentTime;
      // High-low pattern loop
      for(let i = 0; i < 60; i++) { // Schedule for 60 seconds
         osc.frequency.exponentialRampToValueAtTime(900, now + i + 0.5);
         osc.frequency.exponentialRampToValueAtTime(500, now + i + 1.0);
      }
      
      osc.start();
      oscRef.current = osc;

    } catch (e) {
      console.error("Failed to play alarm sound", e);
    }
  };

  const stopSound = () => {
    try {
      if (oscRef.current) {
        oscRef.current.stop();
        oscRef.current.disconnect();
        oscRef.current = null;
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
    } catch (e) {
      console.error("Error stopping sound", e);
    }
  };

  const toggleMute = () => {
    setIsMuted(!isMuted);
  };

  if (!emergency) return <div className="p-10 text-center">{t('loading')}</div>;

  const isAdmin = user?.role === UserRole.ADMIN;
  const isCreator = user?.id === emergency.createdBy;
  const isEscalated = emergency.escalated || minutesElapsed > 15;
  const hasResponded = emergency.responders?.includes(user?.name || '');

  const handleRespond = async () => {
    if (hasResponded) return;
    setIsResponding(true);
    stopSound();
    await respondToEmergency(emergency.id);
    setIsResponding(false);
    navigate('/');
  };

  const handleEscalate = async () => {
    await escalateEmergency(emergency.id);
  };

  const confirmClose = async () => {
    stopSound();
    await closeEmergency(emergency.id);
    setIsCloseModalOpen(false);
    navigate('/');
  };

  // Determine flash color based on type
  const flashColor = emergency.typeId === 'fire' ? 'bg-red-500' : 'bg-blue-500';

  return (
    <div className="relative min-h-[80vh] flex flex-col items-center justify-center overflow-hidden rounded-xl">
      {/* Flashing Background */}
      <motion.div
        animate={{ opacity: [0.1, 0.4, 0.1] }}
        transition={{ duration: isEscalated ? 0.5 : 1, repeat: Infinity }}
        className={`absolute inset-0 ${flashColor} z-0 pointer-events-none`}
      />

      {/* Sound Control Toggle */}
      <button 
        onClick={toggleMute}
        className="absolute top-4 right-4 z-20 bg-white/80 dark:bg-black/50 p-2 rounded-full shadow-lg hover:bg-white dark:hover:bg-black transition-all"
        title={isMuted ? "Unmute" : "Mute"}
      >
        {isMuted ? <VolumeX className="text-gray-600 dark:text-gray-300" /> : <Volume2 className="text-red-600 animate-pulse" />}
      </button>

      <div className={`z-10 w-full max-w-3xl bg-white dark:bg-gray-900 rounded-xl shadow-2xl overflow-hidden border-4 ${isEscalated ? 'border-red-600 shadow-red-500/50' : 'border-red-600'}`}>
        <div className={`${isEscalated ? 'bg-red-700' : 'bg-red-600'} text-white p-6 text-center relative overflow-hidden`}>
          {isEscalated && (
              <div className="absolute inset-0 bg-black/10 flex items-center justify-center pointer-events-none">
                  <div className="text-9xl text-white/5 font-black rotate-12">ESCALATED</div>
              </div>
          )}
          <h1 className="text-4xl font-black uppercase tracking-wider animate-pulse relative z-10">
            {emergency.typeName}
          </h1>
          <p className="mt-2 text-xl font-semibold opacity-90 relative z-10">{t('emergency_type')}</p>
        </div>

        <div className="p-8 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-center">
            <div className="p-4 bg-gray-50 dark:bg-gray-800 rounded-lg">
              <MapPin className="mx-auto mb-2 text-red-500" size={32} />
              <div className="text-sm text-gray-500">{t('location')}</div>
              <div className="text-xl font-bold">{emergency.locationName}</div>
            </div>

            <div className="p-4 bg-gray-50 dark:bg-gray-800 rounded-lg">
              <Users className="mx-auto mb-2 text-blue-500" size={32} />
              <div className="text-sm text-gray-500">{t('responders')}</div>
              <div className="text-3xl font-bold">{emergency.responders?.length || 0}</div>
            </div>

            <div className="p-4 bg-gray-50 dark:bg-gray-800 rounded-lg relative overflow-hidden">
              <Clock className={`mx-auto mb-2 ${isEscalated ? 'text-red-600 animate-bounce' : 'text-orange-500'}`} size={32} />
              <div className="text-sm text-gray-500">Elapsed Time</div>
              <div className={`text-3xl font-mono font-bold ${isEscalated ? 'text-red-700' : 'text-red-600'}`}>{elapsedTime}</div>
              {isEscalated && (
                 <div className="absolute inset-0 border-2 border-red-500 rounded-lg animate-pulse"></div>
              )}
            </div>
          </div>

          {emergency.notes && (
            <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 dark:bg-yellow-900/20">
               <div className="flex">
                 <div className="flex-shrink-0">
                   <AlertCircle className="h-5 w-5 text-yellow-400" />
                 </div>
                 <div className="ml-3">
                   <p className="text-sm text-yellow-700 dark:text-yellow-200">
                     {emergency.notes}
                   </p>
                 </div>
               </div>
             </div>
          )}

          <div className="flex flex-col md:flex-row gap-4 pt-4 border-t dark:border-gray-700">
            <Button 
              variant={hasResponded ? "secondary" : "primary"} 
              className={`flex-1 py-4 text-xl flex flex-col items-center justify-center leading-tight ${hasResponded ? 'bg-green-100 text-green-800 border-green-200 hover:bg-green-200' : ''}`}
              onClick={handleRespond}
              disabled={isResponding || hasResponded}
            >
              {isResponding ? t('loading') : (
                hasResponded ? (
                   <span className="flex items-center gap-2">
                       <CheckCircle size={24} /> {t('responded')}
                   </span>
                ) : t('respond')
              )}
            </Button>

            {/* Escalate Button for Admins */}
            {isAdmin && !emergency.escalated && (
                <Button 
                  variant="danger" 
                  className="flex-1 py-4 text-xl flex flex-col items-center justify-center leading-tight"
                  onClick={handleEscalate}
                >
                  <span className="flex items-center gap-2"><AlertTriangle size={18} /> {t('escalate_case')}</span>
                </Button>
            )}
            
            <Button 
              variant="danger" 
              className="flex-1 py-4 text-xl opacity-80 hover:opacity-100"
              onClick={() => navigate('/new-emergency')}
            >
              {t('new_emergency')}
            </Button>

            {/* Back Button for Admins OR Creators (to leave without closing) */}
            {(isAdmin || isCreator) && (
                <Button 
                  variant="secondary" 
                  className="flex-1 py-4 text-xl"
                  onClick={() => navigate('/')}
                >
                   <span className="flex items-center gap-2 justify-center"><ArrowRight size={18} className="rotate-180 rtl:rotate-0" /> {t('back_to_dashboard')}</span>
                </Button>
            )}

            {/* Close Button: Creator OR Admin */}
            {(isCreator || isAdmin) && (
              <Button 
                variant="outline" 
                className="flex-1 py-4 text-xl border-red-500 text-red-500 hover:bg-red-50"
                onClick={() => setIsCloseModalOpen(true)}
              >
                {t('close_case')}
              </Button>
            )}
          </div>
        </div>
      </div>

      <ConfirmModal
        isOpen={isCloseModalOpen}
        onClose={() => setIsCloseModalOpen(false)}
        onConfirm={confirmClose}
        title={t('close_confirm_title')}
        message={t('close_confirm_msg')}
      />
    </div>
  );
};

export default Alarm;