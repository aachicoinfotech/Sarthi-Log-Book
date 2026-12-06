import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { UiThemeConfig } from '../config/uiThemes';
import {
  CURRENCY_META,
  type DriverProfile,
  type LogEntry,
  TRIP_TYPES,
  type TripType,
} from '../types/logbook';
import {
  calculateDutyHours,
  calculateOvertimeHours,
  formatCurrency,
  formatHours,
  generateSafeId,
  getKnownVehicles,
  getLastEndKmForVehicle,
  getTodayDate,
  isNonDrivingStatus,
  normalizeVehicleNumber,
  round2,
} from '../utils/calculations';

interface EntryFormModalProps {
  isOpen: boolean;
  editingEntry: LogEntry | null;
  allEntries: LogEntry[];
  profile: DriverProfile;
  ownerId: string;
  theme: UiThemeConfig;
  onClose: () => void;
  onSave: (entry: LogEntry, isNew: boolean) => Promise<void>;
}

export const EntryFormModal: React.FC<EntryFormModalProps> = ({
  isOpen,
  editingEntry,
  allEntries,
  profile,
  ownerId,
  theme,
  onClose,
  onSave,
}) => {
  const [date, setDate] = useState(getTodayDate());
  const [tripType, setTripType] = useState<TripType>('Local');
  const [vehicleNumber, setVehicleNumber] = useState(profile.vehicleNumber || '');
  const [timeIn, setTimeIn] = useState('09:00');
  const [timeOut, setTimeOut] = useState('18:00');
  const [startKm, setStartKm] = useState<string>('0');
  const [endKm, setEndKm] = useState<string>('0');
  const [startKmManuallyEdited, setStartKmManuallyEdited] = useState(false);
  const [overtimeManualOverride, setOvertimeManualOverride] = useState(false);
  const [manualOvertime, setManualOvertime] = useState<string>('0');
  const [fuelCost, setFuelCost] = useState<string>('0');
  const [fuelLiters, setFuelLiters] = useState<string>('0');
  const [tolls, setTolls] = useState<string>('0');
  const [parkingCharges, setParkingCharges] = useState<string>('0');
  const [nightAllowance, setNightAllowance] = useState<string>('0');
  const [extraAllowance, setExtraAllowance] = useState<string>('0');
  const [advance, setAdvance] = useState<string>('0');
  const [route, setRoute] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const knownVehicles = useMemo(
    () => getKnownVehicles(allEntries, profile.vehicleNumber),
    [allEntries, profile.vehicleNumber]
  );

  const lastRecordedEndKm = useMemo(
    () => getLastEndKmForVehicle(allEntries, vehicleNumber, profile.vehicleNumber),
    [allEntries, vehicleNumber, profile.vehicleNumber]
  );

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    if (editingEntry) {
      setDate(editingEntry.date);
      setTripType(editingEntry.tripType);
      setVehicleNumber(editingEntry.vehicleNumber || profile.vehicleNumber || '');
      setTimeIn(editingEntry.timeIn);
      setTimeOut(editingEntry.timeOut);
      setStartKm(String(editingEntry.startKm));
      setEndKm(String(editingEntry.endKm));
      setStartKmManuallyEdited(true);
      setOvertimeManualOverride(editingEntry.overtimeManualOverride);
      setManualOvertime(String(editingEntry.overtimeHours));
      setFuelCost(String(editingEntry.fuelCost));
      setFuelLiters(String(editingEntry.fuelLiters));
      setTolls(String(editingEntry.tolls));
      setParkingCharges(String(editingEntry.parkingCharges));
      setNightAllowance(String(editingEntry.nightAllowance ?? 0));
      setExtraAllowance(String(editingEntry.extraAllowance ?? 0));
      setAdvance(String(editingEntry.advance));
      setRoute(editingEntry.route);
      setNotes(editingEntry.notes);
    } else {
      const initialCar = profile.vehicleNumber || knownVehicles[0] || '';
      const initialEndKm = getLastEndKmForVehicle(
        allEntries,
        initialCar,
        profile.vehicleNumber
      );
      const suggestedStart = initialEndKm !== null ? String(initialEndKm) : '0';
      setDate(getTodayDate());
      setTripType('Local');
      setVehicleNumber(initialCar);
      setTimeIn('09:00');
      setTimeOut('18:00');
      setStartKm(suggestedStart);
      setEndKm(suggestedStart);
      setStartKmManuallyEdited(false);
      setOvertimeManualOverride(false);
      setManualOvertime('0');
      setFuelCost('0');
      setFuelLiters('0');
      setTolls('0');
      setParkingCharges('0');
      setNightAllowance('0');
      setExtraAllowance('0');
      setAdvance('0');
      setRoute('');
      setNotes('');
    }
  }, [isOpen, editingEntry, profile.vehicleNumber, allEntries, knownVehicles]);

  const handleVehicleChange = (nextCarRaw: string) => {
    const nextCar = nextCarRaw.toUpperCase();
    setVehicleNumber(nextCar);
    if (!editingEntry && !startKmManuallyEdited && !isNonDrivingStatus(tripType)) {
      const prevEnd = getLastEndKmForVehicle(allEntries, nextCar, profile.vehicleNumber);
      const suggested = prevEnd !== null ? String(prevEnd) : '0';
      setStartKm(suggested);
      setEndKm(suggested);
    }
  };

  const handleTripTypeChange = (nextType: TripType) => {
    setTripType(nextType);
    if (isNonDrivingStatus(nextType)) {
      setTimeIn('00:00');
      setTimeOut('00:00');
      if (!editingEntry) {
        setStartKm('0');
        setEndKm('0');
      }
      if (nextType === 'Outstation Hold') {
        if ((Number(nightAllowance) || 0) === 0 && (profile.defaultNightAllowance || 0) > 0) {
          setNightAllowance(String(profile.defaultNightAllowance));
        }
      } else {
        setNightAllowance('0');
        setExtraAllowance('0');
      }
    } else {
      if (timeIn === '00:00' && timeOut === '00:00') {
        setTimeIn('09:00');
        setTimeOut('18:00');
      }
      if (!editingEntry && !startKmManuallyEdited) {
        const prevEnd = getLastEndKmForVehicle(allEntries, vehicleNumber, profile.vehicleNumber);
        const suggested = prevEnd !== null ? String(prevEnd) : '0';
        setStartKm(suggested);
        setEndKm(suggested);
      }
      if (nextType === 'Outstation' && (Number(nightAllowance) || 0) === 0 && (profile.defaultNightAllowance || 0) > 0) {
        setNightAllowance(String(profile.defaultNightAllowance));
      }
    }
  };

  const dutyHours = useMemo(() => calculateDutyHours(timeIn, timeOut), [timeIn, timeOut]);
  const autoOvertime = useMemo(
    () => calculateOvertimeHours(dutyHours, profile.standardShiftHours),
    [dutyHours, profile.standardShiftHours]
  );
  const effectiveOvertime = overtimeManualOverride
    ? Math.max(0, round2(Number(manualOvertime) || 0))
    : autoOvertime;

  const numStartKm = Number(startKm) || 0;
  const numEndKm = Number(endKm) || 0;
  const totalKm = round2(numEndKm - numStartKm);

  const numFuel = Math.max(0, Number(fuelCost) || 0);
  const numTolls = Math.max(0, Number(tolls) || 0);
  const numParking = Math.max(0, Number(parkingCharges) || 0);
  const numNightAllow = Math.max(0, Number(nightAllowance) || 0);
  const numExtraAllow = Math.max(0, Number(extraAllowance) || 0);
  const numAdvance = Math.max(0, Number(advance) || 0);

  const totalExpenses = round2(numFuel + numTolls + numParking);
  const totalAllowances = round2(numNightAllow + numExtraAllow);
  const otPay = round2(effectiveOvertime * profile.overtimeHourlyRate);
  const netDay = round2(totalExpenses + otPay + totalAllowances - numAdvance);

  const continuityWarning =
    !editingEntry &&
    !isNonDrivingStatus(tripType) &&
    lastRecordedEndKm !== null &&
    Number.isFinite(numStartKm) &&
    numStartKm > 0 &&
    numStartKm < lastRecordedEndKm;

  if (!isOpen) return null;

  const currencySymbol = (CURRENCY_META[profile.currency]?.symbol || '₹').trim();
  const inputClass = `w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums ${theme.inputBg} border ${theme.inputBorder} ${theme.textPrimary} rounded-xl focus:outline-none focus:ring-2 focus:ring-current`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setFormError('Please select a valid log date.');
      return;
    }
    if (numStartKm < 0 || numEndKm < 0) {
      setFormError('Odometer readings cannot be negative.');
      return;
    }
    if (numEndKm < numStartKm) {
      setFormError('End KM must be greater than or equal to Start KM.');
      return;
    }
    if (totalKm > 100000) {
      setFormError('Single entry distance cannot exceed 100,000 km.');
      return;
    }

    const entry: LogEntry = {
      id: editingEntry ? editingEntry.id : generateSafeId('log'),
      ownerId,
      date,
      timeIn,
      timeOut,
      startKm: round2(numStartKm),
      endKm: round2(numEndKm),
      totalKm: Math.max(0, totalKm),
      dutyHours,
      overtimeHours: effectiveOvertime,
      overtimeManualOverride,
      advance: round2(numAdvance),
      parkingCharges: round2(numParking),
      fuelCost: round2(numFuel),
      fuelLiters: Math.max(0, round2(Number(fuelLiters) || 0)),
      tolls: round2(numTolls),
      nightAllowance: round2(numNightAllow),
      extraAllowance: round2(numExtraAllow),
      tripType,
      vehicleNumber:
        tripType === 'Leave / Off'
          ? ''
          : normalizeVehicleNumber(vehicleNumber).slice(0, 32),
      route: route.trim().slice(0, 160),
      notes: notes.trim().slice(0, 300),
    };

    try {
      setSaving(true);
      await onSave(entry, !editingEntry);
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save entry.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="entry-modal-title"
    >
      <div
        className={`w-full sm:max-w-2xl ${theme.surface} ${theme.border} border rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col`}
      >
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-400/40" />
        </div>

        <div className={`flex items-center justify-between px-5 py-3.5 border-b ${theme.border}`}>
          <div>
            <h2 id="entry-modal-title" className={`text-base font-semibold ${theme.textPrimary}`}>
              {editingEntry ? 'Edit Duty / Attendance Log' : 'Log Duty / Day Status'}
            </h2>
            <p className={`text-xs mt-0.5 ${theme.textMuted}`}>
              Shift {profile.standardShiftHours}h · OT{' '}
              {formatCurrency(profile.overtimeHourlyRate, profile.currency, true)}/hr · Night{' '}
              {formatCurrency(profile.defaultNightAllowance || 0, profile.currency, true)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close entry form"
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl ${theme.textMuted} hover:opacity-80`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-5 space-y-5 overflow-y-auto flex-1">
            {formError && (
              <div className="p-3 bg-red-500/15 border border-red-500/30 rounded-xl text-xs text-red-500">
                {formError}
              </div>
            )}

            {/* 1. Date & Duty / Attendance Type */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={`block text-xs font-medium mb-1.5 ${theme.textSecondary}`}>
                  Date
                </label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={`block text-xs font-medium mb-1.5 ${theme.textSecondary}`}>
                  Duty / Day Status
                </label>
                <select
                  value={tripType}
                  onChange={(e) => handleTripTypeChange(e.target.value as TripType)}
                  className={`w-full min-h-[44px] px-3 py-2 text-sm ${theme.inputBg} border ${theme.inputBorder} ${theme.textPrimary} rounded-xl focus:outline-none`}
                >
                  {TRIP_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {isNonDrivingStatus(tripType) && (
              <div className={`text-xs border rounded-xl px-3.5 py-2.5 ${theme.warningBox}`}>
                {tripType === 'Outstation Hold'
                  ? 'Outstation Hold: 0 KM driving allowed — Night Allowance & Parking/Advance can still be recorded.'
                  : tripType === 'Standby / No Work'
                  ? 'Standby / No Work: Recorded in your monthly attendance sheet with 0 driving hours and 0 KM.'
                  : 'Leave / Off: Recorded as a holiday/chhuti day in your monthly statement.'}
              </div>
            )}

            {/* 2. Car / Vehicle Number */}
            {tripType !== 'Leave / Off' && (
              <div className="space-y-2">
                <label className={`block text-xs font-medium ${theme.textSecondary}`}>
                  Car / Vehicle Number
                </label>
                <input
                  type="text"
                  maxLength={32}
                  placeholder="e.g., MH-12-TR-4820"
                  value={vehicleNumber}
                  onChange={(e) => handleVehicleChange(e.target.value)}
                  className={`${inputClass} uppercase`}
                />
                {knownVehicles.length > 0 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5">
                    {knownVehicles.map((car) => {
                      const selected = normalizeVehicleNumber(vehicleNumber) === car;
                      return (
                        <button
                          key={car}
                          type="button"
                          onClick={() => handleVehicleChange(car)}
                          className={`min-h-[34px] px-2.5 text-xs font-mono rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                            selected
                              ? `${theme.accentBg} ${theme.accentTextOnBg} border-transparent font-semibold`
                              : `${theme.surfaceAlt} ${theme.border} ${theme.textSecondary}`
                          }`}
                        >
                          {car}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 3. Shift Times & Overtime */}
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={`block text-xs font-medium mb-1.5 ${theme.textSecondary}`}>
                    Time In
                  </label>
                  <input
                    type="time"
                    required
                    value={timeIn}
                    onChange={(e) => setTimeIn(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={`block text-xs font-medium mb-1.5 ${theme.textSecondary}`}>
                    Time Out
                  </label>
                  <input
                    type="time"
                    required
                    value={timeOut}
                    onChange={(e) => setTimeOut(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div
                className={`p-3 rounded-xl ${theme.surfaceAlt} border ${theme.border} flex flex-wrap items-center justify-between gap-3 text-xs`}
              >
                <div className="flex items-center gap-3">
                  <span className={theme.textMuted}>
                    Duty:{' '}
                    <strong className={`font-mono tabular-nums ${theme.textPrimary}`}>
                      {formatHours(dutyHours)}
                    </strong>
                  </span>
                  <span className={theme.textMuted}>
                    OT:{' '}
                    <strong className={`font-mono tabular-nums ${theme.accentText}`}>
                      {effectiveOvertime.toFixed(2)}h
                    </strong>
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-2 min-h-[36px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={overtimeManualOverride}
                      onChange={(e) => {
                        setOvertimeManualOverride(e.target.checked);
                        if (e.target.checked && manualOvertime === '0') {
                          setManualOvertime(String(autoOvertime));
                        }
                      }}
                      className="w-4 h-4 rounded"
                    />
                    <span className={theme.textSecondary}>Edit OT</span>
                  </label>
                  {overtimeManualOverride && (
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.25"
                      min="0"
                      max="48"
                      value={manualOvertime}
                      onChange={(e) => setManualOvertime(e.target.value)}
                      aria-label="Manual overtime hours"
                      className={`w-20 min-h-[36px] px-2 text-xs font-mono tabular-nums ${theme.inputBg} border ${theme.inputBorder} ${theme.textPrimary} rounded-lg`}
                    />
                  )}
                </div>
              </div>
            </div>

            {/* 4. Odometer */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-semibold ${theme.textPrimary}`}>
                  Odometer (KM)
                </span>
                {lastRecordedEndKm !== null && !editingEntry && (
                  <span className={`text-xs font-mono tabular-nums truncate ${theme.textMuted}`}>
                    Prev ({normalizeVehicleNumber(vehicleNumber) || 'Car'}):{' '}
                    {lastRecordedEndKm.toLocaleString('en-IN')} km
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className={`block text-xs font-medium mb-1 ${theme.textSecondary}`}>
                    Start KM
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    min="0"
                    required
                    value={startKm}
                    onChange={(e) => {
                      setStartKmManuallyEdited(true);
                      setStartKm(e.target.value);
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={`block text-xs font-medium mb-1 ${theme.textSecondary}`}>
                    End KM
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    min="0"
                    required
                    value={endKm}
                    onChange={(e) => setEndKm(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={`block text-xs font-medium mb-1 ${theme.textSecondary}`}>
                    Total KM
                  </label>
                  <div
                    className={`min-h-[44px] px-3 py-2 flex items-center text-sm font-mono tabular-nums font-semibold rounded-xl border ${
                      totalKm < 0
                        ? 'bg-red-500/15 border-red-500/40 text-red-500'
                        : `${theme.surfaceAlt} ${theme.border} ${theme.textPrimary}`
                    }`}
                  >
                    {totalKm >= 0 ? `${totalKm.toLocaleString('en-IN')}` : 'Error'}
                  </div>
                </div>
              </div>

              {continuityWarning && (
                <p className={`text-xs border rounded-xl px-3 py-2 ${theme.warningBox}`}>
                  Start KM ({numStartKm.toLocaleString('en-IN')}) is below last recorded End KM for{' '}
                  {normalizeVehicleNumber(vehicleNumber) || 'this car'} (
                  {lastRecordedEndKm?.toLocaleString('en-IN')}).
                </p>
              )}
            </div>

            {/* 5. Night & Event Allowances */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-semibold ${theme.textPrimary}`}>
                  Allowances / Bhatta ({currencySymbol})
                </span>
                {(profile.defaultNightAllowance || 0) > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setNightAllowance(String(profile.defaultNightAllowance || 0))
                    }
                    className={`min-h-[30px] px-2.5 text-[11px] font-medium rounded-lg ${theme.accentSoftBg} ${theme.accentText}`}
                  >
                    + Night Bhatta ({currencySymbol}
                    {profile.defaultNightAllowance})
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={`block text-xs font-medium mb-1 ${theme.textSecondary}`}>
                    Night / Hold Allowance
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={nightAllowance}
                    onChange={(e) => setNightAllowance(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={`block text-xs font-medium mb-1 ${theme.textSecondary}`}>
                    Event / Extra Allowance
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={extraAllowance}
                    onChange={(e) => setExtraAllowance(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>

            {/* 6. Expenses & Advance */}
            <div className="space-y-3">
              <span className={`block text-xs font-semibold ${theme.textPrimary}`}>
                Trip Expenses & Advance ({currencySymbol})
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className={`block text-xs font-medium mb-1 ${theme.textSecondary}`}>
                    Fuel ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={fuelCost}
                    onChange={(e) => setFuelCost(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={`block text-xs font-medium mb-1 ${theme.textSecondary}`}>
                    Fuel (Liters)
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={fuelLiters}
                    onChange={(e) => setFuelLiters(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={`block text-xs font-medium mb-1 ${theme.textSecondary}`}>
                    Tolls ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={tolls}
                    onChange={(e) => setTolls(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={`block text-xs font-medium mb-1 ${theme.textSecondary}`}>
                    Parking ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={parkingCharges}
                    onChange={(e) => setParkingCharges(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="col-span-2 sm:col-span-2">
                  <label className={`block text-xs font-medium mb-1 ${theme.textSecondary}`}>
                    Cash Advance Taken ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={advance}
                    onChange={(e) => setAdvance(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>

            {/* 7. Route & Notes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={`block text-xs font-medium mb-1 ${theme.textSecondary}`}>
                  Route / Event / Location
                </label>
                <input
                  type="text"
                  maxLength={160}
                  placeholder="e.g., Wedding Pickup-Drop / Pune Hold"
                  value={route}
                  onChange={(e) => setRoute(e.target.value)}
                  className={`w-full min-h-[44px] px-3 py-2 text-sm ${theme.inputBg} border ${theme.inputBorder} ${theme.textPrimary} rounded-xl focus:outline-none`}
                />
              </div>
              <div>
                <label className={`block text-xs font-medium mb-1 ${theme.textSecondary}`}>
                  Notes / Slip Ref
                </label>
                <input
                  type="text"
                  maxLength={300}
                  placeholder="e.g., Night halt at hotel / FASTag slip"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className={`w-full min-h-[44px] px-3 py-2 text-sm ${theme.inputBg} border ${theme.inputBorder} ${theme.textPrimary} rounded-xl focus:outline-none`}
                />
              </div>
            </div>
          </div>

          {/* Sticky Bottom Save Bar */}
          <div className={`p-4 border-t ${theme.border} ${theme.surface} space-y-3 pb-safe`}>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className={theme.textMuted}>
                Exp{' '}
                <strong className={`font-mono tabular-nums ${theme.textPrimary}`}>
                  {formatCurrency(totalExpenses, profile.currency, true)}
                </strong>
                {' · '}OT+Allow{' '}
                <strong className={`font-mono tabular-nums ${theme.textPrimary}`}>
                  {formatCurrency(otPay + totalAllowances, profile.currency, true)}
                </strong>
              </span>
              <span className={theme.textMuted}>
                Net{' '}
                <strong
                  className={`font-mono tabular-nums ${
                    netDay >= 0 ? theme.positiveText : theme.negativeText
                  }`}
                >
                  {formatCurrency(netDay, profile.currency, true)}
                </strong>
              </span>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className={`h-12 px-5 rounded-xl text-sm font-medium border ${theme.border} ${theme.textSecondary} hover:opacity-80 transition-opacity`}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || totalKm < 0}
                className={`flex-1 h-12 rounded-xl text-sm font-semibold ${theme.accentBg} ${theme.accentHover} ${theme.accentTextOnBg} disabled:opacity-50 transition-all active:scale-[0.98]`}
              >
                {saving ? 'Saving...' : editingEntry ? 'Update Shift Log' : 'Save Log Entry'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
