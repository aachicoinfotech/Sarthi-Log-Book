import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { Cloud, HardDrive, Palette, Upload } from 'lucide-react';
import type { UiThemeConfig } from '../config/uiThemes';
import {
  CURRENCY_META,
  type CurrencyCode,
  type DriverProfile,
  type LogEntry,
} from '../types/logbook';
import { exportToJsonBackup } from '../utils/exports';

interface ProfileSettingsViewProps {
  profile: DriverProfile;
  user: User | null;
  entries: LogEntry[];
  localEntryCount: number;
  theme: UiThemeConfig;
  onOpenThemePicker: () => void;
  onSaveProfile: (profile: DriverProfile) => Promise<void>;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onMigrateLocalToCloud: () => Promise<void>;
  onImportEntries: (entries: LogEntry[], profile?: DriverProfile) => Promise<void>;
}

export const ProfileSettingsView: React.FC<ProfileSettingsViewProps> = ({
  profile,
  user,
  entries,
  localEntryCount,
  theme,
  onOpenThemePicker,
  onSaveProfile,
  onSignInGoogle,
  onSignOut,
  onMigrateLocalToCloud,
  onImportEntries,
}) => {
  const [driverName, setDriverName] = useState(profile.driverName);
  const [vehicleNumber, setVehicleNumber] = useState(profile.vehicleNumber);
  const [vehicleModel, setVehicleModel] = useState(profile.vehicleModel);
  const [currency, setCurrency] = useState<CurrencyCode>(profile.currency);
  const [standardShiftHours, setStandardShiftHours] = useState(
    String(profile.standardShiftHours)
  );
  const [overtimeHourlyRate, setOvertimeHourlyRate] = useState(
    String(profile.overtimeHourlyRate)
  );
  const [monthlyBaseSalary, setMonthlyBaseSalary] = useState(String(profile.monthlyBaseSalary));
  const [defaultNightAllowance, setDefaultNightAllowance] = useState(
    String(profile.defaultNightAllowance ?? 400)
  );
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setDriverName(profile.driverName);
    setVehicleNumber(profile.vehicleNumber);
    setVehicleModel(profile.vehicleModel);
    setCurrency(profile.currency);
    setStandardShiftHours(String(profile.standardShiftHours));
    setOvertimeHourlyRate(String(profile.overtimeHourlyRate));
    setMonthlyBaseSalary(String(profile.monthlyBaseSalary));
    setDefaultNightAllowance(String(profile.defaultNightAllowance ?? 400));
  }, [profile]);

  const inputClass = `w-full min-h-[44px] px-3 py-2 text-sm ${theme.inputBg} border ${theme.inputBorder} ${theme.textPrimary} rounded-xl focus:outline-none`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      setSaving(true);
      await onSaveProfile({
        ...profile,
        driverName: driverName.trim() || 'Driver',
        vehicleNumber: vehicleNumber.trim(),
        vehicleModel: vehicleModel.trim(),
        currency,
        standardShiftHours: Math.max(1, Math.min(24, Number(standardShiftHours) || 8)),
        overtimeHourlyRate: Math.max(0, Number(overtimeHourlyRate) || 0),
        monthlyBaseSalary: Math.max(0, Number(monthlyBaseSalary) || 0),
        defaultNightAllowance: Math.max(0, Number(defaultNightAllowance) || 0),
      });
      setStatusMessage('Driver profile and overtime rates saved.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { entries?: LogEntry[]; profile?: DriverProfile };
      if (!Array.isArray(parsed.entries)) {
        throw new Error('Invalid backup file format.');
      }
      await onImportEntries(parsed.entries, parsed.profile);
      setStatusMessage(`Imported ${parsed.entries.length} log entries successfully.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to import JSON backup.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <form
        onSubmit={handleSubmit}
        className={`lg:col-span-7 ${theme.surface} border ${theme.border} ${theme.cardRadius} p-5 sm:p-6 space-y-5`}
      >
        <div>
          <h2 className={`text-base font-semibold ${theme.textPrimary}`}>
            Driver & Overtime Rates
          </h2>
          <p className={`text-xs mt-0.5 ${theme.textMuted}`}>
            Used for monthly settlement reports and PDF/Excel statements.
          </p>
        </div>

        {statusMessage && (
          <div className="p-3 bg-emerald-500/15 border border-emerald-500/30 rounded-xl text-xs text-emerald-500">
            {statusMessage}
          </div>
        )}
        {errorMessage && (
          <div className="p-3 bg-rose-500/15 border border-rose-500/30 rounded-xl text-xs text-rose-500">
            {errorMessage}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className={`block text-xs font-medium mb-1.5 ${theme.textSecondary}`}>
              Driver Name
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label className={`block text-xs font-medium mb-1.5 ${theme.textSecondary}`}>
              Vehicle Number
            </label>
            <input
              type="text"
              maxLength={32}
              value={vehicleNumber}
              onChange={(e) => setVehicleNumber(e.target.value)}
              className={`${inputClass} font-mono`}
            />
          </div>

          <div>
            <label className={`block text-xs font-medium mb-1.5 ${theme.textSecondary}`}>
              Vehicle Model
            </label>
            <input
              type="text"
              maxLength={64}
              value={vehicleModel}
              onChange={(e) => setVehicleModel(e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label className={`block text-xs font-medium mb-1.5 ${theme.textSecondary}`}>
              Currency
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className={inputClass}
            >
              {(Object.keys(CURRENCY_META) as CurrencyCode[]).map((code) => (
                <option key={code} value={code}>
                  {CURRENCY_META[code].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={`block text-xs font-medium mb-1.5 ${theme.textSecondary}`}>
              Standard Shift (Hours)
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.5"
              min="1"
              max="24"
              required
              value={standardShiftHours}
              onChange={(e) => setStandardShiftHours(e.target.value)}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>

          <div>
            <label className={`block text-xs font-medium mb-1.5 ${theme.textSecondary}`}>
              Overtime Rate / Hr
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="1"
              min="0"
              value={overtimeHourlyRate}
              onChange={(e) => setOvertimeHourlyRate(e.target.value)}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>

          <div>
            <label className={`block text-xs font-medium mb-1.5 ${theme.textSecondary}`}>
              Base Monthly Salary
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="100"
              min="0"
              value={monthlyBaseSalary}
              onChange={(e) => setMonthlyBaseSalary(e.target.value)}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>

          <div className="sm:col-span-2">
            <label className={`block text-xs font-medium mb-1.5 ${theme.textSecondary}`}>
              Default Night / Outstation Hold Allowance (per night)
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="50"
              min="0"
              value={defaultNightAllowance}
              onChange={(e) => setDefaultNightAllowance(e.target.value)}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className={`w-full h-12 rounded-xl text-sm font-semibold ${theme.accentBg} ${theme.accentHover} ${theme.accentTextOnBg} disabled:opacity-50 active:scale-[0.98] transition-all`}
        >
          {saving ? 'Saving...' : 'Save Driver Settings'}
        </button>
      </form>

      <div className="lg:col-span-5 space-y-5">
        {/* UI Style Switcher Card */}
        <div
          className={`${theme.surface} border ${theme.border} ${theme.cardRadius} p-5 flex items-center justify-between gap-4`}
        >
          <div className="flex items-start gap-3 min-w-0">
            <Palette className={`w-5 h-5 shrink-0 mt-0.5 ${theme.accentText}`} />
            <div className="min-w-0">
              <h3 className={`text-sm font-semibold ${theme.textPrimary}`}>Mobile UI Style</h3>
              <p className={`text-xs truncate mt-0.5 ${theme.textMuted}`}>{theme.name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenThemePicker}
            className={`min-h-[44px] px-4 text-xs font-semibold rounded-xl ${theme.accentBg} ${theme.accentTextOnBg} shrink-0`}
          >
            10 Styles
          </button>
        </div>

        {/* Cloud Sync */}
        <div
          className={`${theme.surface} border ${theme.border} ${theme.cardRadius} p-5 space-y-4`}
        >
          <div className="flex items-start gap-3">
            {user ? (
              <Cloud className={`w-5 h-5 shrink-0 mt-0.5 ${theme.accentText}`} />
            ) : (
              <HardDrive className={`w-5 h-5 shrink-0 mt-0.5 ${theme.textMuted}`} />
            )}
            <div>
              <h3 className={`text-sm font-semibold ${theme.textPrimary}`}>
                {user ? 'Google Cloud Sync Active' : 'Local Phone Storage'}
              </h3>
              <p className={`text-xs mt-1 ${theme.textMuted}`}>
                {user
                  ? `Signed in as ${user.email || user.displayName}. Synced across devices.`
                  : 'Connect Google Sign-In to keep your logbook backed up in the cloud.'}
              </p>
            </div>
          </div>

          {user ? (
            <div className="space-y-2.5">
              {localEntryCount > 0 && (
                <button
                  type="button"
                  onClick={onMigrateLocalToCloud}
                  className={`w-full min-h-[44px] px-4 text-xs font-semibold ${theme.accentSoftBg} ${theme.accentText} rounded-xl`}
                >
                  Sync {localEntryCount} Local Entries to Cloud
                </button>
              )}
              <button
                type="button"
                onClick={onSignOut}
                className={`w-full min-h-[44px] px-4 text-xs font-medium ${theme.surfaceAlt} border ${theme.border} ${theme.textPrimary} rounded-xl`}
              >
                Sign Out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignInGoogle}
              className={`w-full h-12 text-sm font-semibold ${theme.accentBg} ${theme.accentHover} ${theme.accentTextOnBg} rounded-xl`}
            >
              Sign in with Google
            </button>
          )}
        </div>

        {/* JSON Backup */}
        <div
          className={`${theme.surface} border ${theme.border} ${theme.cardRadius} p-5 space-y-3`}
        >
          <h3 className={`text-sm font-semibold ${theme.textPrimary}`}>Backup & Restore</h3>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={entries.length === 0}
              onClick={() => exportToJsonBackup(entries, profile)}
              className={`min-h-[44px] px-3 text-xs font-medium ${theme.surfaceAlt} border ${theme.border} ${theme.textPrimary} rounded-xl disabled:opacity-40`}
            >
              Export JSON
            </button>
            <label
              className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 text-xs font-medium ${theme.surfaceAlt} border ${theme.border} ${theme.textPrimary} rounded-xl cursor-pointer`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import JSON</span>
              <input
                type="file"
                accept="application/json"
                onChange={handleFileImport}
                className="hidden"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
};
