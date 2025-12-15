import React, { createContext, useContext, useState, useEffect, ReactNode, useRef } from 'react';
import { User, UserRole, Settings, Emergency, EmergencyStatus, OfflineAction, OfflineActionType } from '../types';
import { db, auth } from '../firebase';
import { 
  collection, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  setDoc, 
  doc, 
  arrayUnion, 
  query,
  enableNetwork,
  disableNetwork
} from 'firebase/firestore';
import { signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import i18n from '../i18n';

interface AppContextType {
  user: User | null;
  users: User[];
  login: (username: string, role: UserRole, password?: string, initialCoords?: {lat: number, lng: number}) => Promise<void>;
  logout: () => void;
  updateUserRole: (userId: string, newRole: UserRole) => Promise<void>;
  syncLocalUsers: (newUsers: User[]) => void;
  settings: Settings;
  updateSettings: (newSettings: Partial<Settings>) => void;
  emergencies: Emergency[];
  activeEmergencies: Emergency[];
  latestEmergency: Emergency | null; 
  createEmergency: (data: Partial<Emergency>) => Promise<string>;
  respondToEmergency: (id: string) => Promise<void>;
  closeEmergency: (id: string) => Promise<void>;
  escalateEmergency: (id: string) => Promise<void>;
  updateEmergencyReport: (id: string, report: string) => Promise<void>;
  logAdminAction: (action: string, details: string) => Promise<void>;
  loading: boolean;
  isOfflineMode: boolean;
  pendingSyncCount: number;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const DEFAULT_SETTINGS: Settings = {
  darkMode: false,
  language: 'ar',
  doNotDisturb: { enabled: false, start: "22:00", end: "07:00" },
  themeColor: 'blue'
};

const THEME_COLORS: Record<string, string> = {
  blue: '#1976d2',
  red: '#dc004e',
  green: '#10b981',
  purple: '#7c3aed',
  orange: '#f97316',
  teal: '#14b8a6',
  indigo: '#6366f1',
  slate: '#64748b'
};

const getDeviceInfo = (): { type: 'mobile' | 'desktop' | 'tablet', model: string, browser: string } => {
    const ua = navigator.userAgent;
    let type: 'mobile' | 'desktop' | 'tablet' = 'desktop';
    let model = 'PC';
    let browser = 'Unknown';

    if (/iPad|Android(?!.*Mobile)|Tablet/i.test(ua)) {
        type = 'tablet';
    } else if (/Mobile|Android|iP(hone|od)|IEMobile|BlackBerry|Kindle|Silk-Accelerated/i.test(ua)) {
        type = 'mobile';
    }

    if (ua.includes("iPhone")) model = "iPhone";
    else if (ua.includes("iPad")) model = "iPad";
    else if (ua.includes("Macintosh")) model = "Mac";
    else if (ua.includes("Windows")) model = "Windows PC";
    else if (ua.includes("Android")) {
        const androidMatch = ua.match(/Android\s[0-9.]+(?:; [a-zA-Z]{2}-[a-zA-Z]{2})?;\s([^)]+)\sBuild/);
        model = androidMatch && androidMatch[1] ? androidMatch[1].trim() : "Android Device";
    }

    if (ua.includes("Chrome")) browser = "Chrome";
    else if (ua.includes("Safari")) browser = "Safari";
    else if (ua.includes("Firefox")) browser = "Firefox";

    return { type, model, browser };
};

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [emergencies, setEmergencies] = useState<Emergency[]>([]);
  const [latestEmergency, setLatestEmergency] = useState<Emergency | null>(null);
  const [loading, setLoading] = useState(true);
  const [isFirebaseReady, setIsFirebaseReady] = useState(false);
  const [isOfflineMode, setIsOfflineMode] = useState(!navigator.onLine);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  
  const watchIdRef = useRef<number | null>(null);
  const lastLocationUpdateRef = useRef<number>(0);

  // Initial Load from Local Storage (Cache-First Strategy)
  useEffect(() => {
    const savedUser = localStorage.getItem('esr_user');
    if (savedUser) setUser(JSON.parse(savedUser));
    
    const savedSettings = localStorage.getItem('esr_settings');
    if (savedSettings) setSettings(JSON.parse(savedSettings));
    
    const savedEmergencies = localStorage.getItem('esr_emergencies');
    if (savedEmergencies) {
        setEmergencies(JSON.parse(savedEmergencies));
        setLoading(false); 
    }

    const savedUsers = localStorage.getItem('esr_users');
    if (savedUsers) setUsers(JSON.parse(savedUsers));

    const queue = JSON.parse(localStorage.getItem('esr_offline_queue') || '[]');
    setPendingSyncCount(queue.length);
  }, []);

  // --- LOCATION TRACKING & HEARTBEAT ---
  useEffect(() => {
    if (!user) return;

    // 1. Setup Geolocation Watcher
    if ('geolocation' in navigator) {
        if (watchIdRef.current !== null) navigator.geolocation.clearWatch(watchIdRef.current);
        
        watchIdRef.current = navigator.geolocation.watchPosition(
            async (position) => {
                const now = Date.now();
                // Update Firestore if > 30 seconds since last update to avoid spamming
                if (now - lastLocationUpdateRef.current > 30000) {
                    try {
                        await updateDoc(doc(db, 'users', user.id), {
                            lastLocation: {
                                lat: position.coords.latitude,
                                lng: position.coords.longitude,
                                timestamp: now
                            }
                        });
                        lastLocationUpdateRef.current = now;
                    } catch (err) {
                        console.warn("Location update failed", err);
                    }
                }
            },
            (err) => console.warn("GPS Watch Error", err),
            { 
                enableHighAccuracy: true, 
                maximumAge: 0, 
                timeout: 10000 
            }
        );
    }

    // 2. Heartbeat (Keep Alive) - Runs every 60s
    // Ensures user stays "online" even if location doesn't change
    const updateHeartbeat = async () => {
         try {
            // Only update if it's been > 1 min to save writes, but if forced (visibility change), do it anyway
            if (Date.now() - lastLocationUpdateRef.current > 60000) {
                 await updateDoc(doc(db, 'users', user.id), {
                    "lastLocation.timestamp": Date.now()
                });
                lastLocationUpdateRef.current = Date.now();
            }
        } catch(e) { /* ignore offline errors */ }
    };

    const heartbeatInterval = setInterval(updateHeartbeat, 60000); 

    return () => {
        if (watchIdRef.current !== null) navigator.geolocation.clearWatch(watchIdRef.current);
        clearInterval(heartbeatInterval);
    };
  }, [user?.id]); 


  // Network Status Listeners & Sync Logic
  useEffect(() => {
    const handleOnline = () => {
      setIsOfflineMode(false);
      enableNetwork(db).catch(e => console.log(e));
      processOfflineQueue();
    };
    const handleOffline = () => {
      setIsOfflineMode(true);
      disableNetwork(db).catch(e => console.log(e));
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [user]);

  // Sync Settings
  useEffect(() => {
    localStorage.setItem('esr_settings', JSON.stringify(settings));
    if (settings.darkMode) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
    const colorHex = THEME_COLORS[settings.themeColor] || settings.themeColor || THEME_COLORS.blue;
    document.documentElement.style.setProperty('--color-primary', colorHex);
    if (i18n.language !== settings.language) i18n.changeLanguage(settings.language);
    document.documentElement.lang = settings.language;
    document.documentElement.dir = settings.language === 'ar' ? 'rtl' : 'ltr';
  }, [settings]);

  // Auth
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      if (u) {
        setIsFirebaseReady(true);
        if (navigator.onLine) setIsOfflineMode(false);
      } else {
        signInAnonymously(auth)
            .then(() => {})
            .catch((e) => {
                console.warn("Auth failed, working offline", e);
                setIsOfflineMode(true);
                setIsFirebaseReady(true);
            });
      }
    });
    return () => unsubscribe();
  }, []);

  // Emergencies Sync
  useEffect(() => {
    if (!isFirebaseReady) return;

    const q = query(collection(db, 'emergencies'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loadedEmergencies: Emergency[] = snapshot.docs.map(doc => {
          const data = doc.data();
          return { id: doc.id, ...data } as Emergency;
      });
      
      loadedEmergencies.sort((a, b) => b.createdAt - a.createdAt);
      setEmergencies(loadedEmergencies);
      localStorage.setItem('esr_emergencies', JSON.stringify(loadedEmergencies));
      setLoading(false);
      
      if (snapshot.metadata.fromCache && navigator.onLine) {
          console.log("Serving emergencies from cache");
      }

      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
            const data = { id: change.doc.id, ...change.doc.data() } as Emergency;
            const isRecent = (Date.now() - data.createdAt) < 60000; 
            if (data.status === EmergencyStatus.ACTIVE && isRecent) {
                setLatestEmergency(data);
            }
        }
      });
    }, (error) => {
      console.warn("Firestore emergencies error:", error);
      const localData = localStorage.getItem('esr_emergencies');
      if (localData) setEmergencies(JSON.parse(localData));
      setIsOfflineMode(true);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [isFirebaseReady]);

  // Users Sync
  useEffect(() => {
    if (!isFirebaseReady) return;
    
    // Realtime listener for Users
    const unsubscribe = onSnapshot(collection(db, 'users'), (snapshot) => {
      const loadedUsers: User[] = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as User[];
      setUsers(loadedUsers);
      localStorage.setItem('esr_users', JSON.stringify(loadedUsers));
    }, (error) => {
        console.warn("Firestore users error:", error);
        const localUsers = localStorage.getItem('esr_users');
        if (localUsers) setUsers(JSON.parse(localUsers));
    });
    return () => unsubscribe();
  }, [isFirebaseReady]);


  // --- OFFLINE QUEUE LOGIC ---
  const queueAction = (type: OfflineActionType, payload: any) => {
    const action: OfflineAction = {
      id: crypto.randomUUID(),
      type,
      payload,
      timestamp: Date.now()
    };
    const queue = JSON.parse(localStorage.getItem('esr_offline_queue') || '[]');
    queue.push(action);
    localStorage.setItem('esr_offline_queue', JSON.stringify(queue));
    setPendingSyncCount(queue.length);
  };

  const processOfflineQueue = async () => {
    const queue: OfflineAction[] = JSON.parse(localStorage.getItem('esr_offline_queue') || '[]');
    if (queue.length === 0) return;

    const remainingQueue = [];

    for (const action of queue) {
      try {
        switch (action.type) {
          case 'CREATE_EMERGENCY':
            const { id, ...data } = action.payload;
            await addDoc(collection(db, 'emergencies'), data); 
            break;
          case 'RESPOND':
            await updateDoc(doc(db, 'emergencies', action.payload.id), {
              responders: arrayUnion(action.payload.userName)
            });
            break;
          case 'CLOSE':
             await updateDoc(doc(db, 'emergencies', action.payload.id), {
                status: EmergencyStatus.CLOSED,
                closedAt: action.payload.closedAt,
                closedBy: action.payload.closedBy
            });
            break;
          case 'ESCALATE':
             await updateDoc(doc(db, 'emergencies', action.payload.id), { escalated: true });
             break;
        }
      } catch (e) {
        remainingQueue.push(action); 
      }
    }

    localStorage.setItem('esr_offline_queue', JSON.stringify(remainingQueue));
    setPendingSyncCount(remainingQueue.length);
  };


  // --- ACTIONS ---

  const saveLocalEmergencies = (newEmergencies: Emergency[]) => {
      setEmergencies(newEmergencies);
      localStorage.setItem('esr_emergencies', JSON.stringify(newEmergencies));
  };
  
  const syncLocalUsers = (newUsers: User[]) => {
      setUsers(newUsers);
      localStorage.setItem('esr_users', JSON.stringify(newUsers));
  };

  const login = async (username: string, role: UserRole, password?: string, initialCoords?: {lat: number, lng: number}) => {
    const id = username.toLowerCase().replace(/\s+/g, '-');
    const existingUser = users.find(u => u.id === id);
    
    // 1. Detect IP and Country (Fetch LIVE data)
    let detectedCountry = existingUser?.country || 'Unknown';
    let detectedIp = existingUser?.ip || '';

    if (navigator.onLine) {
        try {
            const res = await fetch('https://ipapi.co/json/');
            const data = await res.json();
            if (data.country_name) detectedCountry = data.country_name;
            if (data.ip) detectedIp = data.ip;
        } catch (e) {
            console.warn("Could not fetch IP info");
        }
    }

    // 2. Detect Device Info
    const deviceInfo = getDeviceInfo();

    // 3. Prepare User Object
    const newUser: User = existingUser ? 
      { 
          ...existingUser, 
          name: username, 
          country: detectedCountry,
          ip: detectedIp,
          deviceInfo,
          lastLocation: { 
              lat: initialCoords?.lat || existingUser.lastLocation?.lat || 0, 
              lng: initialCoords?.lng || existingUser.lastLocation?.lng || 0, 
              timestamp: Date.now() 
          }
      } : 
      { 
          id, 
          name: username, 
          username, 
          role, 
          password: password || '', 
          country: detectedCountry,
          ip: detectedIp,
          deviceInfo,
          lastLocation: { lat: initialCoords?.lat || 0, lng: initialCoords?.lng || 0, timestamp: Date.now() }
      };

    // Optimistic Update: Update Local State Immediately
    const updatedUsers = existingUser ? users.map(u => u.id === id ? newUser : u) : [...users, newUser];
    syncLocalUsers(updatedUsers);
    setUser(newUser);
    localStorage.setItem('esr_user', JSON.stringify(newUser));

    // Async Update to Firestore
    try {
        await setDoc(doc(db, 'users', id), newUser, { merge: true });
        
        // --- LOG LOGIN EVENT ---
        const logData = {
            userId: id,
            userName: username,
            loginTime: Date.now(),
            ip: detectedIp,
            device: `${deviceInfo.model} (${deviceInfo.type})`
        };
        const logRef = await addDoc(collection(db, 'login_logs'), logData);
        localStorage.setItem('esr_current_log_id', logRef.id);

    } catch (e) { 
        console.warn("Login background sync queued/failed", e);
    }
  };

  const logout = async () => {
    if (user) {
        // Stop local listeners
        if (watchIdRef.current !== null) navigator.geolocation.clearWatch(watchIdRef.current);

        // OPTIMISTIC UPDATE:
        // Update local users state instantly to remove lastLocation, so UI reacts immediately (under 2s)
        const updatedUsers = users.map(u => u.id === user.id ? { ...u, lastLocation: undefined } : u);
        setUsers(updatedUsers);

        if (!isOfflineMode) {
            try {
                // Background sync to Firestore
                await updateDoc(doc(db, 'users', user.id), {
                    lastLocation: null
                });

                // --- LOG LOGOUT EVENT ---
                const logId = localStorage.getItem('esr_current_log_id');
                if (logId) {
                    await updateDoc(doc(db, 'login_logs', logId), {
                        logoutTime: Date.now()
                    });
                    localStorage.removeItem('esr_current_log_id');
                }

            } catch (e) {
                console.warn("Logout sync failed", e);
            }
        }
    }
    
    setUser(null);
    localStorage.removeItem('esr_user');
  };

  const updateUserRole = async (userId: string, newRole: UserRole) => {
    const updatedUsers = users.map(u => u.id === userId ? { ...u, role: newRole } : u);
    syncLocalUsers(updatedUsers);
    try { await updateDoc(doc(db, 'users', userId), { role: newRole }); } catch (e) {}
  };

  const updateSettings = (newSettings: Partial<Settings>) => {
    setSettings(prev => ({ ...prev, ...newSettings }));
  };

  const createEmergency = async (data: Partial<Emergency>) => {
    if (!user) throw new Error("Not authenticated");
    
    // Always create locally first (Optimistic UI)
    const tempId = `local_${Date.now()}`;
    const newEmergency: Emergency = {
      id: tempId, 
      typeId: data.typeId || '',
      typeName: data.typeName || '',
      locationId: data.locationId || '',
      locationName: data.locationName || '',
      notes: data.notes,
      createdBy: user.id,
      creatorName: user.name,
      createdAt: Date.now(),
      status: EmergencyStatus.ACTIVE,
      responders: [],
      escalated: false
    };

    const updatedList = [newEmergency, ...emergencies];
    saveLocalEmergencies(updatedList);

    try {
        const { id, ...dataToSave } = newEmergency;
        const docRef = await addDoc(collection(db, 'emergencies'), dataToSave);
        return docRef.id;
    } catch (e) {
        console.error("Create failed (using local)", e);
        queueAction('CREATE_EMERGENCY', newEmergency);
        return tempId;
    }
  };

  const respondToEmergency = async (id: string) => {
    if (!user) return;
    
    const updatedEmergencies = emergencies.map(e => {
        if (e.id === id && !e.responders.includes(user.name)) {
            return { ...e, responders: [...e.responders, user.name] };
        }
        return e;
    });
    saveLocalEmergencies(updatedEmergencies);

    try {
        await updateDoc(doc(db, 'emergencies', id), { responders: arrayUnion(user.name) });
    } catch (e) { 
        queueAction('RESPOND', { id, userName: user.name });
    }
  };

  const closeEmergency = async (id: string) => {
    if (!user) return;
    const now = Date.now();
    const updatedEmergencies = emergencies.map(e => 
        e.id === id ? { ...e, status: EmergencyStatus.CLOSED, closedAt: now, closedBy: user.id } : e
    );
    saveLocalEmergencies(updatedEmergencies);

    try {
        await updateDoc(doc(db, 'emergencies', id), {
            status: EmergencyStatus.CLOSED,
            closedAt: now,
            closedBy: user.id
        });
    } catch (e) {
        queueAction('CLOSE', { id, closedAt: now, closedBy: user.id });
    }
  };

  const escalateEmergency = async (id: string) => {
    const updatedEmergencies = emergencies.map(e => e.id === id ? { ...e, escalated: true } : e);
    saveLocalEmergencies(updatedEmergencies);

    try {
        await updateDoc(doc(db, 'emergencies', id), { escalated: true });
    } catch (e) {
        queueAction('ESCALATE', { id });
    }
  };

  const updateEmergencyReport = async (id: string, report: string) => {
    const updatedEmergencies = emergencies.map(e => e.id === id ? { ...e, aiReport: report } : e);
    saveLocalEmergencies(updatedEmergencies);
    try {
        await updateDoc(doc(db, 'emergencies', id), { aiReport: report });
    } catch (e) {}
  };

  const logAdminAction = async (action: string, details: string) => {
    if (!user) return;
    try {
        await addDoc(collection(db, 'audit_logs'), {
            action, details, performedBy: user.id, performedByName: user.name, timestamp: Date.now()
        });
    } catch (e) {}
  };

  const activeEmergencies = emergencies.filter(e => e.status === EmergencyStatus.ACTIVE);

  return (
    <AppContext.Provider value={{
      user, users, login, logout, updateUserRole, syncLocalUsers,
      settings, updateSettings,
      emergencies, activeEmergencies, latestEmergency,
      createEmergency, respondToEmergency, closeEmergency, escalateEmergency, updateEmergencyReport, logAdminAction,
      loading, isOfflineMode, pendingSyncCount
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used within AppProvider");
  return context;
};