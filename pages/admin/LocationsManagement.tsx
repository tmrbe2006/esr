import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../../firebase';
import { collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, writeBatch } from 'firebase/firestore';
import { Location } from '../../types';
import { Button } from '../../components/Button';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Map, Plus, MapPin, Layers, AlertCircle, Trash2, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AdminTable, Column } from '../../components/AdminTable';
import { Modal, ConfirmModal } from '../../components/Modal';
import { useApp } from '../../context/AppContext';

const LocationsManagement = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { isOfflineMode, logAdminAction } = useApp();
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  
  // Search State
  const [searchQuery, setSearchQuery] = useState('');

  // Sorting State
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(null);

  // Create/Edit Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentLocation, setCurrentLocation] = useState<Location | null>(null);
  
  // Form Data
  const [formData, setFormData] = useState({
    name: '',
    floor_number: '',
    lat: '',
    lng: ''
  });

  // Delete Confirmation State
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Bulk Selection
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);

  // Load Data
  useEffect(() => {
    setLoading(true);

    const localData = localStorage.getItem('esr_locations');
    if (localData) {
        setLocations(JSON.parse(localData));
        setLoading(false);
    }

    if (isOfflineMode) {
        setLoading(false);
        return;
    }

    const unsubscribe = onSnapshot(collection(db, 'locations'), (snapshot) => {
      try {
        const loadedLocations = snapshot.docs.map(doc => {
            const data = doc.data();
            return {
                id: doc.id,
                name: data.name,
                floor_number: data.floor_number,
                coords: data.coords || { lat: 0, lng: 0 }
            };
        }) as Location[];
        setLocations(loadedLocations);
        localStorage.setItem('esr_locations', JSON.stringify(loadedLocations));
      } catch (err) {
        console.error(err);
        setError("Failed to load locations.");
      } finally {
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, [isOfflineMode]);

  // Filter and Sort Data
  const filteredLocations = useMemo(() => {
    let data = locations.filter(loc => 
      loc.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
      (loc.floor_number && loc.floor_number.toLowerCase().includes(searchQuery.toLowerCase()))
    );

    if (sortConfig) {
      data.sort((a, b) => {
        const aValue = a[sortConfig.key as keyof Location] || '';
        const bValue = b[sortConfig.key as keyof Location] || '';
        
        if (aValue < bValue) {
          return sortConfig.direction === 'asc' ? -1 : 1;
        }
        if (aValue > bValue) {
          return sortConfig.direction === 'asc' ? 1 : -1;
        }
        return 0;
      });
    }

    return data;
  }, [locations, searchQuery, sortConfig]);

  const handleSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const openModal = (location?: Location) => {
    setModalError(null);
    if (location) {
      setCurrentLocation(location);
      setFormData({
        name: location.name,
        floor_number: location.floor_number || '',
        lat: location.coords?.lat.toString() || '',
        lng: location.coords?.lng.toString() || ''
      });
    } else {
      setCurrentLocation(null);
      setFormData({
        name: '',
        floor_number: '',
        lat: '',
        lng: ''
      });
    }
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setCurrentLocation(null);
    setModalError(null);
  };

  const updateLocalData = (newLocs: Location[]) => {
      setLocations(newLocs);
      localStorage.setItem('esr_locations', JSON.stringify(newLocs));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    
    const nameToSave = formData.name.trim();
    const floorToSave = formData.floor_number.trim();
    
    if (!nameToSave) {
        setModalError("Location name is required");
        return;
    }
    if (!floorToSave) {
        setModalError("Floor number is required");
        return;
    }

    const normalize = (str: string) => str.toLowerCase().replace(/\s+/g, ' ').trim();
    const normName = normalize(nameToSave);
    const normFloor = normalize(floorToSave);

    const isDuplicate = locations.some(loc => {
      if (currentLocation && loc.id === currentLocation.id) {
        return false;
      }
      const existingName = normalize(loc.name);
      const existingFloor = normalize(loc.floor_number || '');
      return existingName === normName && existingFloor === normFloor;
    });

    if (isDuplicate) {
      setModalError(t('duplicate_error') + " (Name + Floor combination already exists)");
      return;
    }

    const locationData = {
        name: nameToSave,
        floor_number: floorToSave,
        coords: {
            lat: parseFloat(formData.lat) || 0,
            lng: parseFloat(formData.lng) || 0
        }
    };

    try {
      if (isOfflineMode) {
          const newItem: Location = {
              id: currentLocation ? currentLocation.id : `local_${Date.now()}`,
              ...locationData
          };
          updateLocalData(currentLocation ? locations.map(l => l.id === currentLocation.id ? newItem : l) : [...locations, newItem]);
          closeModal();
          return;
      }

      if (currentLocation) {
        await updateDoc(doc(db, 'locations', currentLocation.id), locationData);
        await logAdminAction('UPDATE_LOCATION', `Updated Location: ${nameToSave}`);
      } else {
        await addDoc(collection(db, 'locations'), locationData);
        await logAdminAction('CREATE_LOCATION', `Created Location: ${nameToSave}`);
      }
      closeModal();
    } catch (err) {
      console.error(err);
      setModalError("Save failed.");
    }
  };

  const promptDelete = (item: Location) => {
    setError(null);
    setDeleteId(item.id);
  };

  const confirmDelete = async () => {
    if (deleteId) {
      setIsDeleting(true);
      const locToDelete = locations.find(l => l.id === deleteId);
      try {
        if (!isOfflineMode) {
            await deleteDoc(doc(db, 'locations', deleteId));
            await logAdminAction('DELETE_LOCATION', `Deleted Location: ${locToDelete?.name}`);
        } else {
            updateLocalData(locations.filter(l => l.id !== deleteId));
        }
        setDeleteId(null);
        setSelectedIds(prev => prev.filter(id => id !== deleteId));
      } catch (err) {
        console.error(err);
      } finally {
        setIsDeleting(false);
      }
    }
  };

  const confirmBulkDelete = async () => {
    setIsDeleting(true);
    try {
        if (isOfflineMode) {
            updateLocalData(locations.filter(l => !selectedIds.includes(l.id)));
        } else {
            const batch = writeBatch(db);
            selectedIds.forEach(id => {
                batch.delete(doc(db, 'locations', id));
            });
            await batch.commit();
            await logAdminAction('BULK_DELETE_LOCATIONS', `Bulk deleted ${selectedIds.length} Locations`);
        }
        setSelectedIds([]);
        setIsBulkDeleteModalOpen(false);
    } catch (e) {
        console.error("Bulk delete failed", e);
        setError("Bulk delete failed");
    } finally {
        setIsDeleting(false);
    }
  };

  // UI Fix: Hide coordinates on mobile
  const columns: Column<Location>[] = [
    {
      header: t('location_name'),
      accessor: (loc) => (
         <div className="flex items-center">
            <MapPin size={18} className="text-red-500 mr-2" />
            <span className="font-medium text-gray-900 dark:text-white">{loc.name}</span>
         </div>
      ),
      sortKey: 'name'
    },
    {
      header: t('floor_number'),
      accessor: (loc) => (
        <div className="flex items-center text-gray-500 dark:text-gray-300">
            <Layers size={16} className="text-blue-500 mr-2" />
            {loc.floor_number}
        </div>
      ),
      sortKey: 'floor_number'
    },
    {
      header: t('coordinates'),
      accessor: (loc) => (
         <div className="text-xs text-gray-400 font-mono bg-gray-50 dark:bg-gray-700 px-2 py-1 rounded inline-block">
            {loc.coords.lat.toFixed(4)}, {loc.coords.lng.toFixed(4)}
         </div>
      ),
      className: "hidden md:table-cell" // Hide on mobile
    }
  ];

  return (
    <div className="space-y-6 max-w-full overflow-hidden">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-4 dark:border-gray-700">
        <h2 className="text-2xl font-bold text-gray-800 dark:text-white flex items-center gap-2">
          <Map size={24} className="text-primary" /> {t('locations_management')}
        </h2>

        {/* Actions Bar - Responsive Fix */}
        <div className="flex flex-col md:flex-row gap-3 w-full md:w-auto">
             {/* Search Bar */}
             <div className="relative flex-1 md:w-64">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Search size={16} className="text-gray-400" />
                </div>
                <input 
                    type="text" 
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search locations..."
                    className="w-full pl-9 pr-4 py-2 text-sm border rounded-lg focus:ring-2 focus:ring-primary dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                />
             </div>

             <div className="flex gap-2 w-full md:w-auto">
                {selectedIds.length > 0 && (
                    <Button variant="danger" onClick={() => setIsBulkDeleteModalOpen(true)} className="flex items-center gap-2 justify-center animate-in fade-in flex-1 md:flex-none">
                        <Trash2 size={18} /> ({selectedIds.length})
                    </Button>
                )}
                <Button onClick={() => openModal()} className="flex items-center gap-2 justify-center whitespace-nowrap flex-1 md:flex-none">
                    <Plus size={18} /> <span className="hidden sm:inline">{t('add_new')}</span>
                </Button>
                <Button variant="outline" onClick={() => navigate('/admin')} className="flex items-center gap-2 justify-center flex-1 md:flex-none">
                    <ArrowLeft size={16} className="rtl:rotate-180" /> {t('back')}
                </Button>
            </div>
        </div>
      </div>

      {isOfflineMode && (
         <div className="bg-yellow-50 text-yellow-800 p-3 rounded mb-4 text-sm border border-yellow-200">
           ⚠️ Offline Mode: Changes are saved locally.
         </div>
      )}

      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border-l-4 border-red-500 p-4 mb-4 rounded flex items-center">
            <AlertCircle className="text-red-500 mr-2" />
            <p className="text-red-700 dark:text-red-300">{error}</p>
        </div>
      )}

      <AdminTable 
        columns={columns}
        data={filteredLocations}
        isLoading={loading}
        onEdit={openModal}
        onDelete={promptDelete}
        enableSelection={true}
        selectedIds={selectedIds}
        onSelectionChange={setSelectedIds}
        sortConfig={sortConfig}
        onSort={handleSort}
      />

      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={currentLocation ? t('edit') : t('add_new')}
      >
        {/* Form content remains same */}
        <form onSubmit={handleSave} className="space-y-5">
            {modalError && (
                <div className="bg-red-50 dark:bg-red-900/20 p-3 rounded text-sm text-red-600 dark:text-red-300 border border-red-200 dark:border-red-800 flex items-center animate-pulse">
                    <AlertCircle size={16} className="mr-2" />
                    {modalError}
                </div>
            )}
            <div>
                <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1">{t('location_name')}</label>
                <input 
                    type="text" 
                    required
                    value={formData.name}
                    onChange={(e) => {
                        setFormData({...formData, name: e.target.value});
                        if (modalError) setModalError(null);
                    }}
                    className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white ${modalError ? 'border-red-500 ring-1 ring-red-500' : 'dark:border-gray-600'}`}
                    placeholder="e.g., ICU Ward 1"
                />
            </div>
            <div>
                <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1">{t('floor_number')}</label>
                <input 
                    type="text" 
                    required
                    value={formData.floor_number}
                    onChange={(e) => {
                        setFormData({...formData, floor_number: e.target.value});
                        if (modalError) setModalError(null);
                    }}
                    className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                    placeholder="e.g., 2nd Floor"
                />
            </div>
            <div className="grid grid-cols-2 gap-4">
                    <div>
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1">{t('latitude')}</label>
                    <input 
                        type="number"
                        step="any"
                        value={formData.lat}
                        onChange={(e) => setFormData({...formData, lat: e.target.value})}
                        className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                    />
                </div>
                <div>
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1">{t('longitude')}</label>
                    <input 
                        type="number"
                        step="any"
                        value={formData.lng}
                        onChange={(e) => setFormData({...formData, lng: e.target.value})}
                        className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                    />
                </div>
            </div>
            
            <div className="flex justify-end gap-3 pt-4 border-t dark:border-gray-700">
                <Button type="button" variant="outline" onClick={closeModal}>{t('cancel')}</Button>
                <Button type="submit">{currentLocation ? t('update') : t('save')}</Button>
            </div>
        </form>
      </Modal>

      <ConfirmModal 
        isOpen={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={confirmDelete}
        isDeleting={isDeleting}
      />
      
      <ConfirmModal 
        isOpen={isBulkDeleteModalOpen}
        onClose={() => setIsBulkDeleteModalOpen(false)}
        onConfirm={confirmBulkDelete}
        isDeleting={isDeleting}
        title={`Delete ${selectedIds.length} items?`}
        message="Are you sure you want to delete the selected items? This cannot be undone."
      />
    </div>
  );
};

export default LocationsManagement;