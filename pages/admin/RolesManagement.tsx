import React, { useState, useEffect, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { User, UserRole, JobTitle } from '../../types';
import { Button } from '../../components/Button';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, User as UserIcon, Shield, Plus, Briefcase, AlertCircle, Lock, Trash2, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { db } from '../../firebase';
import { collection, doc, setDoc, updateDoc, deleteDoc, onSnapshot, writeBatch } from 'firebase/firestore';
import { AdminTable, Column } from '../../components/AdminTable';
import { Modal, ConfirmModal } from '../../components/Modal';

const RolesManagement = () => {
  const { users, user: loggedInUser, isOfflineMode, syncLocalUsers, logAdminAction } = useApp();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const isAdmin = loggedInUser?.role === UserRole.ADMIN;

  // State
  const [jobTitles, setJobTitles] = useState<JobTitle[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<Partial<User> | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Bulk Selection
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    username: '',
    password: '',
    role: UserRole.RESPONDER,
    jobTitle: ''
  });

  // Filter Data: Admin sees all, User sees only themselves
  const baseUsers = isAdmin 
    ? users 
    : users.filter(u => u.id === loggedInUser?.id);

  // Sorting & Filtering Logic
  const visibleUsers = useMemo(() => {
    // 1. Filter
    let filteredUsers = baseUsers.filter(u => 
      u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (u.jobTitle && u.jobTitle.toLowerCase().includes(searchQuery.toLowerCase()))
    );

    // 2. Sort
    if (sortConfig) {
      filteredUsers.sort((a: any, b: any) => {
        if (a[sortConfig.key] < b[sortConfig.key]) {
          return sortConfig.direction === 'asc' ? -1 : 1;
        }
        if (a[sortConfig.key] > b[sortConfig.key]) {
          return sortConfig.direction === 'asc' ? 1 : -1;
        }
        return 0;
      });
    }
    return filteredUsers;
  }, [baseUsers, sortConfig, searchQuery]);

  const handleSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  // Fetch Job Titles from Firestore
  useEffect(() => {
    if (isOfflineMode) {
        const localJobs = localStorage.getItem('esr_job_titles');
        if (localJobs) setJobTitles(JSON.parse(localJobs));
        return;
    }

    const unsubscribe = onSnapshot(collection(db, 'job_titles'), (snapshot) => {
      const loadedJobs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as JobTitle[];
      setJobTitles(loadedJobs);
    }, (error) => {
        console.warn("Failed to load job titles:", error.code);
    });
    return () => unsubscribe();
  }, [isOfflineMode]);

  const openModal = (userToEdit?: User) => {
    setError(null);
    if (userToEdit) {
      setCurrentUser(userToEdit);
      setFormData({
        name: userToEdit.name,
        username: userToEdit.username,
        password: '',
        role: userToEdit.role,
        jobTitle: userToEdit.jobTitle || ''
      });
    } else {
      if (!isAdmin) return;
      setCurrentUser(null);
      setFormData({
        name: '',
        username: '',
        password: '',
        role: UserRole.RESPONDER,
        jobTitle: ''
      });
    }
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setCurrentUser(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    
    const cleanUsername = formData.username.trim();
    const cleanName = formData.name.trim();

    if (!cleanUsername || !cleanName) return;
    
    const isDuplicate = users.some(u => {
        if (currentUser && u.id === currentUser.id) return false;
        return u.username.toLowerCase() === cleanUsername.toLowerCase();
    });

    if (isDuplicate) {
        setError(t('duplicate_error') + " (Username exists)");
        return;
    }

    try {
      const id = currentUser?.id || cleanUsername.toLowerCase().replace(/\s+/g, '-');
      
      const finalRole = isAdmin ? formData.role : (currentUser?.role || UserRole.USER);
      const finalJobTitle = isAdmin ? formData.jobTitle : (currentUser?.jobTitle || '');

      const userData: any = {
        id,
        name: cleanName,
        username: cleanUsername,
        role: finalRole,
        jobTitle: finalJobTitle
      };

      if (formData.password) {
          userData.password = formData.password;
      } else if (!currentUser) {
          setError("Password is required for new users");
          return;
      } else if (currentUser && !formData.password) {
           const oldUser = users.find(u => u.id === currentUser.id);
           if (oldUser) userData.password = oldUser.password;
      }

      let updatedUsers = [...users];
      if (currentUser) {
          updatedUsers = users.map(u => u.id === id ? { ...u, ...userData } : u);
      } else {
          updatedUsers.push(userData as User);
      }
      syncLocalUsers(updatedUsers);

      if (!isOfflineMode) {
          if (currentUser) {
             const firestoreData = { ...userData };
             if (!formData.password) delete firestoreData.password;
             await updateDoc(doc(db, 'users', id), firestoreData);
             await logAdminAction('UPDATE_USER', `Updated User: ${cleanUsername}`);
          } else {
             await setDoc(doc(db, 'users', id), userData);
             await logAdminAction('CREATE_USER', `Created User: ${cleanUsername}`);
          }
      }

      closeModal();
    } catch (err: any) {
      console.error(err);
      setError("Failed to save user: " + err.message);
    }
  };

  const promptDelete = (item: User) => {
    setError(null);
    setDeleteId(item.id);
  };

  const confirmDelete = async () => {
    if (deleteId) {
      setIsDeleting(true);
      const userToDelete = users.find(u => u.id === deleteId);
      try {
        const updatedUsers = users.filter(u => u.id !== deleteId);
        syncLocalUsers(updatedUsers);

        if (!isOfflineMode) {
             await deleteDoc(doc(db, 'users', deleteId));
             await logAdminAction('DELETE_USER', `Deleted User: ${userToDelete?.username}`);
        }
        setDeleteId(null);
        setSelectedIds(prev => prev.filter(id => id !== deleteId));
      } catch (err: any) {
        console.error(err);
        setError("Failed to delete user: " + err.message);
      } finally {
        setIsDeleting(false);
      }
    }
  };

  const confirmBulkDelete = async () => {
    setIsDeleting(true);
    try {
        const updatedUsers = users.filter(u => !selectedIds.includes(u.id));
        syncLocalUsers(updatedUsers);

        if (!isOfflineMode) {
            const batch = writeBatch(db);
            selectedIds.forEach(id => {
                batch.delete(doc(db, 'users', id));
            });
            await batch.commit();
            await logAdminAction('BULK_DELETE_USERS', `Bulk deleted ${selectedIds.length} users`);
        }
        setSelectedIds([]);
        setIsBulkDeleteModalOpen(false);
    } catch (e: any) {
        console.error(e);
        setError("Bulk delete failed: " + e.message);
    } finally {
        setIsDeleting(false);
    }
  };

  const roleColors: Record<string, string> = {
    [UserRole.ADMIN]: 'bg-red-100 text-red-800 border-red-200',
    [UserRole.RESPONDER]: 'bg-blue-100 text-blue-800 border-blue-200',
    [UserRole.USER]: 'bg-gray-100 text-gray-800 border-gray-200',
  };

  // UI Fix: Hide Job Title on mobile to save space
  const columns: Column<User>[] = [
    {
      header: t('full_name'),
      accessor: (user) => (
        <div className="flex items-center">
            <div className="flex-shrink-0 h-10 w-10 bg-gray-200 dark:bg-gray-600 rounded-full flex items-center justify-center">
                <UserIcon className="text-gray-500 dark:text-gray-300" size={20} />
            </div>
            <div className="mr-4">
                <div className="text-sm font-medium text-gray-900 dark:text-white">{user.name}</div>
                <div className="text-xs text-gray-500 dark:text-gray-400">@{user.username}</div>
            </div>
        </div>
      ),
      sortKey: 'username'
    },
    {
        header: t('job_name'),
        accessor: (user) => (
            <div className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                <Briefcase size={16} className="text-gray-400" />
                {user.jobTitle || <span className="text-gray-400 italic">Not Assigned</span>}
            </div>
        ),
        sortKey: 'jobTitle',
        className: 'hidden sm:table-cell' // Hide on mobile
    },
    {
        header: t('role'),
        accessor: (user) => (
            <span className={`px-3 py-1 inline-flex text-xs leading-5 font-bold rounded-full border ${roleColors[user.role] || roleColors[UserRole.USER]}`}>
                {user.role.toUpperCase()}
            </span>
        ),
        sortKey: 'role'
    }
  ];

  return (
    <div className="space-y-6 max-w-full overflow-hidden">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b pb-4 dark:border-gray-700">
        <h2 className="text-2xl font-bold text-gray-800 dark:text-white flex items-center gap-2">
          <Shield size={24} className="text-primary" /> {isAdmin ? t('users_management') : t('my_profile_settings')}
        </h2>
        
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
                    placeholder="Search by name, username, or job..."
                    className="w-full pl-9 pr-4 py-2 text-sm border rounded-lg focus:ring-2 focus:ring-primary dark:bg-gray-700 dark:border-gray-600 dark:text-white transition-shadow"
                />
            </div>

            <div className="flex gap-2 w-full md:w-auto">
                {isAdmin && selectedIds.length > 0 && (
                    <Button variant="danger" onClick={() => setIsBulkDeleteModalOpen(true)} className="flex items-center gap-2 justify-center animate-in fade-in flex-1 md:flex-none">
                        <Trash2 size={18} /> ({selectedIds.length})
                    </Button>
                )}
                {isAdmin && (
                    <Button onClick={() => openModal()} className="flex items-center gap-2 justify-center flex-1 md:flex-none">
                        <Plus size={18} /> {t('add_new')}
                    </Button>
                )}
                <Button variant="outline" onClick={() => navigate(isAdmin ? '/admin' : '/')} className="flex items-center gap-2 justify-center flex-1 md:flex-none">
                    <ArrowLeft size={16} className="rtl:rotate-180" /> {t('back')}
                </Button>
            </div>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border-l-4 border-red-500 p-4 mb-4 rounded flex items-center">
            <AlertCircle className="text-red-500 mr-2" />
            <p className="text-red-700 dark:text-red-300">{error}</p>
        </div>
      )}

      {isOfflineMode && (
         <div className="bg-yellow-50 text-yellow-800 p-3 rounded mb-4 text-sm border border-yellow-200">
           ⚠️ Offline Mode: Changes are saved locally.
         </div>
      )}

      <AdminTable 
        columns={columns}
        data={visibleUsers}
        isLoading={false}
        onEdit={openModal}
        onDelete={isAdmin ? promptDelete : () => {}} 
        enableSelection={isAdmin}
        selectedIds={selectedIds}
        onSelectionChange={setSelectedIds}
        sortConfig={sortConfig}
        onSort={handleSort}
      />

      <Modal
         isOpen={isModalOpen}
         onClose={closeModal}
         title={currentUser ? t('edit') : t('add_new')}
      >
        <form onSubmit={handleSave} className="space-y-5">
            {/* Form Fields */}
            <div>
                <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1">{t('full_name')}</label>
                <input 
                    type="text" 
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                    className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                />
            </div>

            <div>
                <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1">{t('username')}</label>
                <input 
                    type="text" 
                    required
                    value={formData.username}
                    onChange={(e) => setFormData({...formData, username: e.target.value})}
                    className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                />
            </div>

            <div>
                <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1 flex items-center gap-1">
                    <Lock size={14} /> {t('password')}
                </label>
                <input 
                    type="text" 
                    required={!currentUser} 
                    value={formData.password}
                    onChange={(e) => setFormData({...formData, password: e.target.value})}
                    className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                    placeholder={currentUser ? "Leave blank to keep unchanged" : "Enter password"}
                />
            </div>

            <div>
                <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1 flex items-center justify-between">
                    {t('job_name')}
                    {!isAdmin && <span className="text-xs text-red-500 font-normal">(Admin Access Only)</span>}
                </label>
                <select 
                    value={formData.jobTitle}
                    onChange={(e) => setFormData({...formData, jobTitle: e.target.value})}
                    disabled={!isAdmin} 
                    className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white disabled:opacity-50 disabled:bg-gray-100 dark:disabled:bg-gray-600 disabled:cursor-not-allowed"
                >
                    <option value="">{t('select_job')}</option>
                    {jobTitles.map(job => (
                        <option key={job.id} value={job.job_name}>{job.job_name}</option>
                    ))}
                </select>
            </div>

            <div>
                <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1 flex items-center justify-between">
                    {t('role')}
                    {!isAdmin && <span className="text-xs text-red-500 font-normal">(Admin Access Only)</span>}
                </label>
                <select 
                    value={formData.role}
                    onChange={(e) => setFormData({...formData, role: e.target.value as UserRole})}
                    disabled={!isAdmin} 
                    className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white disabled:opacity-50 disabled:bg-gray-100 dark:disabled:bg-gray-600 disabled:cursor-not-allowed"
                >
                    <option value={UserRole.ADMIN}>ADMIN</option>
                    <option value={UserRole.RESPONDER}>RESPONDER</option>
                    <option value={UserRole.USER}>USER</option>
                </select>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t dark:border-gray-700">
                <Button type="button" variant="outline" onClick={closeModal}>{t('cancel')}</Button>
                <Button type="submit">{currentUser ? t('update') : t('save')}</Button>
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
        title={`Delete ${selectedIds.length} users?`}
        message="Are you sure you want to delete the selected users? This cannot be undone."
      />
    </div>
  );
};

export default RolesManagement;