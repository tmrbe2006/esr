import React, { useMemo, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Emergency, User } from '../types';
import { MapPin, User as UserIcon, AlertTriangle, Plus, Minus, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../context/AppContext';

interface LiveMapProps {
  emergencies: Emergency[];
  users?: User[]; // Active users list
  height?: string;
}

interface Point {
  lat: number;
  lng: number;
}

// Fallback to generate visual spread if everyone is at 0,0 or pseudo location
const getPseudoCoordinates = (inputString: string) => {
  let hash = 0;
  for (let i = 0; i < inputString.length; i++) {
    hash = inputString.charCodeAt(i) + ((hash << 5) - hash);
  }
  const x = Math.abs(hash % 80) + 10; 
  const y = Math.abs((hash >> 3) % 80) + 10;
  return { x, y };
};

const getFlagEmoji = (countryName?: string) => {
    if (!countryName) return "🌐";
    const lower = countryName.toLowerCase();
    if (lower.includes('egypt') || lower.includes('مصر')) return "🇪🇬";
    if (lower.includes('saudi') || lower.includes('السعودية')) return "🇸🇦";
    if (lower.includes('emirates') || lower.includes('uae') || lower.includes('الإمارات')) return "🇦🇪";
    if (lower.includes('qatar') || lower.includes('قطر')) return "🇶🇦";
    if (lower.includes('kuwait') || lower.includes('الكويت')) return "🇰🇼";
    if (lower.includes('bahrain') || lower.includes('البحرين')) return "🇧🇭";
    if (lower.includes('oman') || lower.includes('عمان')) return "🇴🇲";
    if (lower.includes('jordan') || lower.includes('الأردن')) return "🇯🇴";
    if (lower.includes('iraq') || lower.includes('العراق')) return "🇮🇶";
    if (lower.includes('united states') || lower.includes('usa')) return "🇺🇸";
    if (lower.includes('united kingdom') || lower.includes('uk')) return "🇬🇧";
    if (lower.includes('france')) return "🇫🇷";
    if (lower.includes('germany')) return "🇩🇪";
    return "🌐";
};

export const LiveMap: React.FC<LiveMapProps> = ({ emergencies, users = [], height = "600px" }) => {
  const { t } = useTranslation();
  const { user: currentUser } = useApp();
  const [zoomLevel, setZoomLevel] = useState(1);
  const containerRef = useRef<HTMLDivElement>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  // Filter valid GPS users and Apply Jitter/Spacing
  const { renderedMarkers } = useMemo(() => {
     const withGPS: User[] = [];
     const points: Point[] = [];

     users.forEach(u => {
         // Include users even with 0,0 coordinates (often mobile default before GPS fix)
         // We will group them at the center but space them out
         if (u.lastLocation) {
             withGPS.push(u);
             points.push({ lat: u.lastLocation.lat, lng: u.lastLocation.lng });
         }
     });

     // Calculate Bounds to frame the map
     let b = { minLat: Infinity, maxLat: -Infinity, minLng: Infinity, maxLng: -Infinity };
     if (points.length > 0) {
        points.forEach(p => {
            // Ignore strict 0,0 for bounds calculation unless they are the only points
            // so the map doesn't zoom out to show the gulf of guinea for everyone
            if (Math.abs(p.lat) > 0.1 || Math.abs(p.lng) > 0.1) {
                if (p.lat < b.minLat) b.minLat = p.lat;
                if (p.lat > b.maxLat) b.maxLat = p.lat;
                if (p.lng < b.minLng) b.minLng = p.lng;
                if (p.lng > b.maxLng) b.maxLng = p.lng;
            }
        });
     }
     
     // Fallback bounds if everyone is at 0,0 or no GPS
     if (b.minLat === Infinity) {
         b = { minLat: -0.01, maxLat: 0.01, minLng: -0.01, maxLng: 0.01 };
     }

     // 1. Calculate Initial Positions
     const rawMarkers = withGPS.map(u => {
         const pos = getRelativePosition(u.lastLocation!.lat, u.lastLocation!.lng, b);
         return { user: u, x: pos.x, y: pos.y, lat: u.lastLocation!.lat, lng: u.lastLocation!.lng };
     });

     // 2. Apply Spacing (Jitter) for overlapping markers
     const spacedMarkers = applySpacing(rawMarkers);
     
     return { renderedMarkers: spacedMarkers, bounds: b };
  }, [users]);

  // Convert Lat/Lng to % (0-100)
  function getRelativePosition(lat: number, lng: number, bounds: any) {
      // If 0,0 (No GPS), place in center
      if (Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001) {
          return { x: 50, y: 50 };
      }

      const { minLat, maxLat, minLng, maxLng } = bounds;
      const latSpan = maxLat - minLat;
      const lngSpan = maxLng - minLng;

      if (latSpan === 0 && lngSpan === 0) return { x: 50, y: 50 };

      const padding = 20; // Increase padding to keep markers away from edges
      const safeLatSpan = latSpan === 0 ? 0.001 : latSpan;
      const safeLngSpan = lngSpan === 0 ? 0.001 : lngSpan;
      
      // Invert Y because Lat goes up (North) but CSS Top goes down
      const x = ((lng - minLng) / safeLngSpan) * (100 - padding * 2) + padding; 
      const y = (1 - ((lat - minLat) / safeLatSpan)) * (100 - padding * 2) + padding;

      return { x, y };
  }

  // Spacing Algorithm (Spiderfy)
  function applySpacing(markers: any[]) {
      // Group markers that are very close to each other
      const threshold = 3; // % distance
      const processed: any[] = [];
      
      // Simple O(N^2) clustering for this scale is fine
      const clusters: any[][] = [];
      const visited = new Set();

      markers.forEach((m, i) => {
          if (visited.has(i)) return;
          
          const cluster = [m];
          visited.add(i);

          for (let j = i + 1; j < markers.length; j++) {
              if (visited.has(j)) continue;
              const other = markers[j];
              const dist = Math.sqrt(Math.pow(other.x - m.x, 2) + Math.pow(other.y - m.y, 2));
              
              if (dist < threshold) {
                  cluster.push(other);
                  visited.add(j);
              }
          }
          clusters.push(cluster);
      });

      // Apply spiral offset to clusters
      clusters.forEach(cluster => {
          if (cluster.length === 1) {
              processed.push(cluster[0]);
          } else {
              // Spiral logic
              const angleStep = (Math.PI * 2) / cluster.length;
              const radius = 6; // Base radius %
              
              cluster.forEach((m, i) => {
                  const angle = i * angleStep;
                  m.x = m.x + Math.cos(angle) * radius;
                  m.y = m.y + Math.sin(angle) * radius;
                  processed.push(m);
              });
          }
      });
      
      return processed;
  }

  const handleZoomIn = () => setZoomLevel(prev => Math.min(prev + 0.5, 4)); 
  const handleZoomOut = () => setZoomLevel(prev => Math.max(prev - 0.5, 0.5));

  const UserInfoCard = ({ user, x, y, onClose }: { user: User, x: number, y: number, onClose: () => void }) => {
    // Smart Positioning to keep popup inside map
    const isLeft = x < 50;
    const isTop = y < 50;
    
    return (
        <motion.div 
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            className={`absolute z-[100] w-64 bg-gray-900/95 text-white backdrop-blur-md rounded-xl p-4 shadow-2xl border border-gray-600 pointer-events-auto cursor-default
                ${isTop ? 'top-full mt-4' : 'bottom-full mb-4'}
                ${isLeft ? 'left-0' : 'right-0'}
            `}
            style={{ 
                transform: `scale(${1/zoomLevel})`,
                transformOrigin: `${isLeft ? 'left' : 'right'} ${isTop ? 'top' : 'bottom'}`
            }}
            onClick={(e) => e.stopPropagation()}
        >
            <button onClick={onClose} className="absolute top-2 right-2 text-gray-400 hover:text-white">
                <X size={14} />
            </button>
            <div className="flex items-center gap-2 mb-3 pb-2 border-b border-gray-700">
                <div className="bg-gray-700 p-1.5 rounded-full">
                    <UserIcon size={16} />
                </div>
                <div>
                    <h4 className="font-bold text-sm">{user.name}</h4>
                    <p className="text-[10px] text-gray-400">@{user.username}</p>
                </div>
            </div>
            <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                    <span className="text-gray-400">Status</span>
                    <span className="text-green-400 font-bold flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></span> Online</span>
                </div>
                <div className="flex items-center justify-between">
                    <span className="text-gray-400">Country</span>
                    <span className="flex items-center gap-1">{getFlagEmoji(user.country)} {user.country || 'Unknown'}</span>
                </div>
                <div className="flex items-center justify-between">
                    <span className="text-gray-400">Device</span>
                    <span className="truncate max-w-[100px]">{user.deviceInfo?.model || 'PC'}</span>
                </div>
                {user.lastLocation && (Math.abs(user.lastLocation.lat) < 0.0001 && Math.abs(user.lastLocation.lng) < 0.0001) && (
                    <div className="text-orange-400 text-[10px] mt-1 text-center bg-orange-900/20 rounded p-1">
                        ⚠️ Low Accuracy / No GPS
                    </div>
                )}
            </div>
        </motion.div>
    );
  };

  return (
    <div 
        ref={containerRef}
        className="relative w-full rounded-xl shadow-2xl overflow-hidden group border border-gray-800 bg-[#0a0a0a]" 
        style={{ height, boxShadow: 'inset 0 0 100px #000' }}
    >
      {/* Header Overlay */}
      <div className="absolute top-4 left-4 z-50 bg-black/60 backdrop-blur-md px-3 py-1.5 rounded-full border border-gray-700 flex items-center gap-2 text-xs text-green-400 font-mono shadow-lg">
           <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
            </span>
           LIVE OPERATIONS • {renderedMarkers.length} Online
      </div>

      {/* Controls */}
      <div className="absolute bottom-4 right-4 z-50 flex flex-col gap-2">
          <button onClick={handleZoomIn} className="p-2 bg-gray-800 text-white rounded-lg hover:bg-gray-700 border border-gray-600 shadow-lg"><Plus size={18} /></button>
          <button onClick={handleZoomOut} className="p-2 bg-gray-800 text-white rounded-lg hover:bg-gray-700 border border-gray-600 shadow-lg"><Minus size={18} /></button>
      </div>

      <motion.div 
        className="w-full h-full relative cursor-grab active:cursor-grabbing"
        animate={{ scale: zoomLevel }}
        drag
        dragConstraints={containerRef}
        dragElastic={0.1}
        onClick={() => setSelectedUserId(null)}
        style={{ transformOrigin: 'center' }}
      >
        {/* Dark Grid */}
        <div className="absolute inset-0 opacity-20 pointer-events-none" 
             style={{ backgroundImage: 'radial-gradient(#374151 1px, transparent 1px)', backgroundSize: '30px 30px' }}>
        </div>

        {/* --- USERS --- */}
        <AnimatePresence>
        {renderedMarkers.map(({ user, x, y }) => {
             const isMe = currentUser?.id === user.id;
             const isSelected = selectedUserId === user.id;
             
             // DISTINCT COLORS: Green for current user, Orange for others
             const markerColor = isMe ? 'bg-green-500 border-green-300' : 'bg-orange-500 border-orange-300';
             const shadowColor = isMe ? 'shadow-green-500/50' : 'shadow-orange-500/50';
             
             // Scale marker inverse to zoom to keep visible size consistent
             const scale = Math.max(0.6, 1 / zoomLevel);

             return (
                <motion.div
                    key={user.id}
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: isSelected ? scale * 1.5 : scale, opacity: 1, left: `${x}%`, top: `${y}%` }}
                    exit={{ scale: 0, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                    className="absolute transform -translate-x-1/2 -translate-y-1/2 z-20"
                    onClick={(e) => {
                        e.stopPropagation();
                        setSelectedUserId(isSelected ? null : user.id);
                    }}
                >
                    <div className="relative flex flex-col items-center group cursor-pointer">
                        {/* Pulse Effect */}
                        <div className={`absolute w-full h-full rounded-full animate-ping opacity-50 ${isMe ? 'bg-green-500' : 'bg-orange-500'}`}></div>
                        
                        {/* Pin Head */}
                        <div className={`relative w-4 h-4 rounded-full border-2 shadow-lg ${markerColor} ${shadowColor} flex items-center justify-center transition-transform group-hover:scale-125`}>
                            {isMe && <div className="w-1 h-1 bg-white rounded-full"></div>}
                        </div>
                        
                        {/* Stick */}
                        <div className={`w-0.5 h-3 ${isMe ? 'bg-green-500' : 'bg-orange-500'}`}></div>
                        
                        {/* Base Shadow */}
                        <div className="w-2 h-1 bg-black/50 rounded-full blur-[1px]"></div>

                        {/* Name Label - Always visible if zoomed or hovered */}
                        <div className={`absolute -top-6 whitespace-nowrap bg-black/70 text-white text-[10px] px-2 py-0.5 rounded backdrop-blur-sm transition-opacity ${isSelected || zoomLevel > 2 ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
                            {isMe ? 'YOU' : user.name}
                        </div>

                        {/* Info Popup */}
                        <AnimatePresence>
                            {isSelected && (
                                <UserInfoCard user={user} x={x} y={y} onClose={() => setSelectedUserId(null)} />
                            )}
                        </AnimatePresence>
                    </div>
                </motion.div>
             );
        })}
        </AnimatePresence>

        {/* --- ACTIVE EMERGENCIES (Context) --- */}
        {emergencies.filter(e => e.status === 'active').map(e => {
            const { x, y } = getPseudoCoordinates(e.locationName);
            const scale = Math.max(0.6, 1 / zoomLevel);

            return (
                <motion.div
                    key={e.id}
                    className="absolute transform -translate-x-1/2 -translate-y-1/2 z-10 pointer-events-none"
                    style={{ left: `${x}%`, top: `${y}%` }}
                    animate={{ scale }}
                >
                    <div className="relative flex items-center justify-center">
                        <div className="absolute w-20 h-20 bg-red-500/10 rounded-full animate-pulse"></div>
                        <div className="bg-red-600 p-1.5 rounded-full shadow-lg border border-red-400">
                            <AlertTriangle size={12} className="text-white" />
                        </div>
                    </div>
                </motion.div>
            )
        })}

      </motion.div>
    </div>
  );
};
