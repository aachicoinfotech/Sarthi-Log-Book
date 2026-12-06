import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  BarChart3,
  BookOpen,
  Palette,
  Plus,
  PlusCircle,
  Settings,
} from 'lucide-react';
import { auth, googleProvider } from './firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { EntryFormModal } from './components/EntryFormModal';
import { LogbookView } from './components/LogbookView';
import { MonthlyReportView } from './components/MonthlyReportView';
import { ProfileSettingsView } from './components/ProfileSettingsView';
import { ThemePickerSheet } from './components/ThemePickerSheet';
import {
  DEFAULT_THEME_ID,
  getThemeById,
  type UiThemeId,
} from './config/uiThemes';
import {
  buildSampleMonthEntries,
  DEFAULT_PROFILE,
  deleteCloudLogEntry,
  ensureCloudDriverProfile,
  loadLocalEntries,
  loadLocalProfile,
  migrateLocalEntriesToCloud,
  saveCloudLogEntry,
  saveLocalEntries,
  saveLocalProfile,
  subscribeCloudEntries,
  updateCloudDriverProfile,
} from './services/logbookService';
import type { DriverProfile, LogEntry } from './types/logbook';
import {
  computeMonthlySummary,
  getCurrentMonthKey,
  getMonthKey,
} from './utils/calculations';

type ActiveTab = 'logbook' | 'reports' | 'settings';

const THEME_STORAGE_KEY = 'driveledger_ui_theme_v1';

function DriveLedgerApp() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('logbook');
  const [themeId, setThemeId] = useState<UiThemeId>(() => {
    try {
      return (localStorage.getItem(THEME_STORAGE_KEY) as UiThemeId) || DEFAULT_THEME_ID;
    } catch {
      return DEFAULT_THEME_ID;
    }
  });
  const [themePickerOpen, setThemePickerOpen] = useState(false);

  const theme = useMemo(() => getThemeById(themeId), [themeId]);

  useEffect(() => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme.id);
    } catch {
      // Ignore storage error
    }
    if (theme.isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  const [profile, setProfile] = useState<DriverProfile>(() => loadLocalProfile());
  const [entries, setEntries] = useState<LogEntry[]>(() => loadLocalEntries());
  const [localEntriesCache, setLocalEntriesCache] = useState<LogEntry[]>(() =>
    loadLocalEntries()
  );
  const [loadingData, setLoadingData] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthKey());
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<LogEntry | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setSyncError(null);

      if (nextUser) {
        try {
          setLoadingData(true);
          const cloudProfile = await ensureCloudDriverProfile(nextUser);
          setProfile(cloudProfile);
        } catch (err) {
          setSyncError(err instanceof Error ? err.message : 'Unable to load cloud profile.');
          setLoadingData(false);
        }
      } else {
        setProfile(loadLocalProfile());
        setEntries(loadLocalEntries());
        setLoadingData(false);
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    setLoadingData(true);
    const unsub = subscribeCloudEntries(
      user.uid,
      (cloudEntries) => {
        setEntries(cloudEntries);
        setLoadingData(false);
      },
      (err) => {
        setSyncError(err.message);
        setLoadingData(false);
      }
    );
    return unsub;
  }, [authReady, user]);

  const monthEntries = useMemo(
    () =>
      entries
        .filter((e) => getMonthKey(e.date) === selectedMonth)
        .sort((a, b) => b.date.localeCompare(a.date) || b.timeIn.localeCompare(a.timeIn)),
    [entries, selectedMonth]
  );

  const summary = useMemo(
    () => computeMonthlySummary(entries, profile, selectedMonth),
    [entries, profile, selectedMonth]
  );

  const handleSaveEntry = async (entry: LogEntry, isNew: boolean) => {
    setSyncError(null);
    if (user) {
      await saveCloudLogEntry(user.uid, entry, isNew);
    } else {
      const updated = isNew
        ? [entry, ...entries]
        : entries.map((item) => (item.id === entry.id ? entry : item));
      updated.sort((a, b) => b.date.localeCompare(a.date) || b.timeIn.localeCompare(a.timeIn));
      setEntries(updated);
      setLocalEntriesCache(updated);
      saveLocalEntries(updated);
    }
    setSelectedMonth(getMonthKey(entry.date));
  };

  const handleDeleteEntry = async (entryId: string) => {
    setSyncError(null);
    if (user) {
      await deleteCloudLogEntry(user.uid, entryId);
    } else {
      const updated = entries.filter((item) => item.id !== entryId);
      setEntries(updated);
      setLocalEntriesCache(updated);
      saveLocalEntries(updated);
    }
  };

  const handleSaveProfile = async (nextProfile: DriverProfile) => {
    setSyncError(null);
    if (user) {
      await updateCloudDriverProfile(user.uid, nextProfile);
      setProfile({ ...nextProfile, uid: user.uid });
    } else {
      const updated = { ...DEFAULT_PROFILE, ...nextProfile, uid: 'local-driver' };
      setProfile(updated);
      saveLocalProfile(updated);
    }
  };

  const handleSignInGoogle = async () => {
    setSyncError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const signedInUser = result.user;
      await ensureCloudDriverProfile(signedInUser);
      const localItems = loadLocalEntries();
      if (localItems.length > 0) {
        await migrateLocalEntriesToCloud(signedInUser.uid, localItems);
        saveLocalEntries([]);
        setLocalEntriesCache([]);
      }
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleMigrateLocalToCloud = async () => {
    if (!user || localEntriesCache.length === 0) return;
    await migrateLocalEntriesToCloud(user.uid, localEntriesCache);
    saveLocalEntries([]);
    setLocalEntriesCache([]);
  };

  const handleLoadSampleData = async () => {
    const sample = buildSampleMonthEntries(
      user ? user.uid : 'local-driver',
      profile.standardShiftHours,
      selectedMonth
    );
    if (user) {
      await migrateLocalEntriesToCloud(user.uid, sample);
    } else {
      const merged = [...sample, ...entries];
      setEntries(merged);
      setLocalEntriesCache(merged);
      saveLocalEntries(merged);
    }
  };

  const handleImportEntries = async (
    importedEntries: LogEntry[],
    importedProfile?: DriverProfile
  ) => {
    if (importedProfile) {
      await handleSaveProfile({ ...profile, ...importedProfile });
    }
    if (user) {
      await migrateLocalEntriesToCloud(user.uid, importedEntries);
    } else {
      const existingIds = new Set(entries.map((e) => e.id));
      const merged = [
        ...importedEntries.filter((e) => !existingIds.has(e.id)),
        ...entries,
      ].sort((a, b) => b.date.localeCompare(a.date));
      setEntries(merged);
      setLocalEntriesCache(merged);
      saveLocalEntries(merged);
    }
  };

  const openNewEntrySheet = () => {
    setEditingEntry(null);
    setModalOpen(true);
  };

  return (
    <div className={`min-h-screen flex flex-col ${theme.canvas} transition-colors duration-150`}>
      {/* Compact Sticky Top App Bar (52px on mobile) */}
      <header className={`sticky top-0 z-30 h-[54px] px-4 sm:px-6 ${theme.headerBg}`}>
        <div className="max-w-6xl mx-auto h-full flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <span
              className={`text-base sm:text-lg font-bold tracking-tight font-display whitespace-nowrap shrink-0 ${theme.textPrimary}`}
            >
              DriveLedger
            </span>

            {/* Desktop Nav Links */}
            <nav className="hidden lg:flex items-center gap-5 text-sm font-medium">
              <button
                type="button"
                onClick={() => setActiveTab('logbook')}
                className={`whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === 'logbook' ? theme.accentText : theme.textMuted
                }`}
              >
                Logbook
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('reports')}
                className={`whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === 'reports' ? theme.accentText : theme.textMuted
                }`}
              >
                Monthly Reports
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className={`whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === 'settings' ? theme.accentText : theme.textMuted
                }`}
              >
                Driver & Rates
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setThemePickerOpen(true)}
              className={`min-h-[40px] px-3 inline-flex items-center gap-1.5 text-xs font-semibold rounded-xl ${theme.accentSoftBg} ${theme.accentText} active:scale-95 transition-transform whitespace-nowrap shrink-0`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>10 UI Styles</span>
            </button>

            <button
              type="button"
              onClick={openNewEntrySheet}
              className={`hidden sm:inline-flex min-h-[40px] items-center gap-1.5 px-4 text-xs font-semibold rounded-xl ${theme.accentBg} ${theme.accentHover} ${theme.accentTextOnBg} active:scale-95 transition-transform whitespace-nowrap shrink-0`}
            >
              <Plus className="w-4 h-4" />
              <span>Log Shift</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Scrollable Feed */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-24 lg:pb-10 space-y-4">
        {/* Driver Subheader */}
        <div className="flex items-center justify-between text-xs px-0.5">
          <span className={`truncate ${theme.textMuted}`}>
            {profile.driverName} · {profile.vehicleNumber || 'Set Vehicle'}
          </span>
          <span className={`font-medium truncate ${theme.accentText}`}>
            {theme.name.replace(/^\d+\.\s*/, '')}
          </span>
        </div>

        {syncError && (
          <div className="p-3 bg-rose-500/15 border border-rose-500/30 rounded-xl text-xs text-rose-500 flex items-center justify-between gap-3">
            <span className="break-all">{syncError}</span>
            <button
              type="button"
              onClick={() => setSyncError(null)}
              className="font-semibold underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeTab === 'logbook' && (
          <LogbookView
            entries={entries}
            monthEntries={monthEntries}
            summary={summary}
            profile={profile}
            monthKey={selectedMonth}
            loading={loadingData}
            theme={theme}
            onChangeMonth={setSelectedMonth}
            onAddEntry={openNewEntrySheet}
            onEditEntry={(entry) => {
              setEditingEntry(entry);
              setModalOpen(true);
            }}
            onDeleteEntry={handleDeleteEntry}
            onLoadSampleData={handleLoadSampleData}
          />
        )}

        {activeTab === 'reports' && (
          <MonthlyReportView
            allEntries={entries}
            monthEntries={monthEntries}
            summary={summary}
            profile={profile}
            monthKey={selectedMonth}
            theme={theme}
            onChangeMonth={setSelectedMonth}
            onAddEntry={openNewEntrySheet}
          />
        )}

        {activeTab === 'settings' && (
          <ProfileSettingsView
            profile={profile}
            user={user}
            entries={entries}
            localEntryCount={localEntriesCache.length}
            theme={theme}
            onOpenThemePicker={() => setThemePickerOpen(true)}
            onSaveProfile={handleSaveProfile}
            onSignInGoogle={handleSignInGoogle}
            onSignOut={handleSignOut}
            onMigrateLocalToCloud={handleMigrateLocalToCloud}
            onImportEntries={handleImportEntries}
          />
        )}
      </main>

      {/* Fixed Mobile Bottom Thumb Navigation Bar (60px height, <=15% total sticky height) */}
      <nav
        aria-label="Mobile navigation"
        className={`lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[60px] pb-safe ${theme.bottomNavBg}`}
      >
        <div className="grid grid-cols-4 h-full max-w-lg mx-auto">
          <button
            type="button"
            onClick={() => setActiveTab('logbook')}
            className={`flex flex-col items-center justify-center min-h-[44px] ${
              activeTab === 'logbook' ? theme.navActiveText : theme.navInactiveText
            }`}
          >
            <BookOpen className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-1">Logbook</span>
          </button>

          <button
            type="button"
            onClick={openNewEntrySheet}
            className={`flex flex-col items-center justify-center min-h-[44px] ${theme.accentText}`}
          >
            <PlusCircle className="w-5 h-5" />
            <span className="text-[10px] font-semibold mt-1">Log Shift</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('reports')}
            className={`flex flex-col items-center justify-center min-h-[44px] ${
              activeTab === 'reports' ? theme.navActiveText : theme.navInactiveText
            }`}
          >
            <BarChart3 className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-1">Reports</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`flex flex-col items-center justify-center min-h-[44px] ${
              activeTab === 'settings' ? theme.navActiveText : theme.navInactiveText
            }`}
          >
            <Settings className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-1">Settings</span>
          </button>
        </div>
      </nav>

      <EntryFormModal
        isOpen={modalOpen}
        editingEntry={editingEntry}
        allEntries={entries}
        profile={profile}
        ownerId={user ? user.uid : 'local-driver'}
        theme={theme}
        onClose={() => {
          setModalOpen(false);
          setEditingEntry(null);
        }}
        onSave={handleSaveEntry}
      />

      <ThemePickerSheet
        isOpen={themePickerOpen}
        activeTheme={theme}
        onSelectTheme={(id) => setThemeId(id)}
        onClose={() => setThemePickerOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DriveLedgerApp />
    </ErrorBoundary>
  );
}
