import {
  CURRENCY_META,
  type CurrencyCode,
  type DriverProfile,
  type LogEntry,
  type MonthlySummary,
  TRIP_TYPES,
  type TripType,
  type TripTypeBreakdown,
  type VehicleBreakdown,
} from '../types/logbook';

export function round2(val: number): number {
  return Math.round((Number.isFinite(val) ? val : 0) * 100) / 100;
}

export function isNonDrivingStatus(tripType: TripType): boolean {
  return (
    tripType === 'Outstation Hold' ||
    tripType === 'Standby / No Work' ||
    tripType === 'Leave / Off'
  );
}

export function calculateDutyHours(timeIn: string, timeOut: string): number {
  const [inH, inM] = timeIn.split(':').map(Number);
  const [outH, outM] = timeOut.split(':').map(Number);
  if (
    !Number.isFinite(inH) ||
    !Number.isFinite(inM) ||
    !Number.isFinite(outH) ||
    !Number.isFinite(outM)
  ) {
    return 0;
  }
  const startMinutes = inH * 60 + inM;
  let endMinutes = outH * 60 + outM;
  if (endMinutes < startMinutes) {
    // Overnight duty crossing midnight
    endMinutes += 24 * 60;
  }
  return round2((endMinutes - startMinutes) / 60);
}

export function calculateOvertimeHours(dutyHours: number, standardShiftHours: number): number {
  if (dutyHours <= standardShiftHours) return 0;
  return round2(dutyHours - standardShiftHours);
}

export function formatCurrency(amount: number, currency: CurrencyCode, compact = false): string {
  const meta = CURRENCY_META[currency] || CURRENCY_META.INR;
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat(meta.locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: compact && Number.isInteger(safe) ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    return `${meta.symbol}${safe.toFixed(2)}`;
  }
}

export function formatNumber(val: number, decimals = 0): string {
  const safe = Number.isFinite(val) ? val : 0;
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
}

export function formatHours(hours: number): string {
  const safe = Math.max(0, Number.isFinite(hours) ? hours : 0);
  const wholeHours = Math.floor(safe);
  const mins = Math.round((safe - wholeHours) * 60);
  if (mins === 60) {
    return `${wholeHours + 1}h 00m`;
  }
  return `${wholeHours}h ${String(mins).padStart(2, '0')}m`;
}

export function getMonthKey(date: string): string {
  return date.slice(0, 7);
}

export function getTodayDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(): string {
  return getTodayDate().slice(0, 7);
}

export function formatMonthLabel(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (!year || !month) return monthKey;
  const date = new Date(year, month - 1, 1);
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (!year || !month) return monthKey;
  const d = new Date(year, month - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function generateSafeId(prefix = 'log'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function getEntryExpenses(entry: LogEntry): number {
  return round2((entry.fuelCost || 0) + (entry.tolls || 0) + (entry.parkingCharges || 0));
}

export function getEntryAllowances(entry: LogEntry): number {
  return round2((entry.nightAllowance || 0) + (entry.extraAllowance || 0));
}

export function normalizeVehicleNumber(val: string | undefined | null): string {
  return (val || '').trim().toUpperCase();
}

export function getKnownVehicles(entries: LogEntry[], defaultVehicle: string): string[] {
  const set = new Set<string>();
  const def = normalizeVehicleNumber(defaultVehicle);
  if (def) set.add(def);
  for (const e of entries) {
    const v = normalizeVehicleNumber(e.vehicleNumber);
    if (v) set.add(v);
  }
  return Array.from(set);
}

export function getLastEndKmForVehicle(
  entries: LogEntry[],
  vehicleNumber: string,
  defaultVehicle: string
): number | null {
  const target = normalizeVehicleNumber(vehicleNumber || defaultVehicle);
  const sorted = [...entries].sort(
    (a, b) => b.date.localeCompare(a.date) || b.timeOut.localeCompare(a.timeOut)
  );
  if (target) {
    const match = sorted.find(
      (e) =>
        normalizeVehicleNumber(e.vehicleNumber || defaultVehicle) === target && e.endKm > 0
    );
    if (match) return match.endKm;
  }
  return null;
}

export function computeMonthlySummary(
  entries: LogEntry[],
  profile: DriverProfile,
  monthKey: string
): MonthlySummary {
  const monthEntries = entries
    .filter((e) => getMonthKey(e.date) === monthKey)
    .sort((a, b) => a.date.localeCompare(b.date) || a.timeIn.localeCompare(b.timeIn));

  let totalDutyHours = 0;
  let totalOvertimeHours = 0;
  let totalKm = 0;
  let totalFuelCost = 0;
  let totalFuelLiters = 0;
  let totalTolls = 0;
  let totalParking = 0;
  let totalAdvance = 0;
  let totalNightAllowance = 0;
  let totalExtraAllowance = 0;

  let workingDays = 0;
  let holdDays = 0;
  let eventDays = 0;
  let standbyDays = 0;
  let leaveDays = 0;

  const tripMap = new Map<string, TripTypeBreakdown>();
  for (const t of TRIP_TYPES) {
    tripMap.set(t, {
      tripType: t,
      count: 0,
      totalKm: 0,
      totalExpense: 0,
      totalAllowances: 0,
    });
  }

  const vehicleMap = new Map<string, VehicleBreakdown>();

  for (const entry of monthEntries) {
    totalDutyHours += entry.dutyHours;
    totalOvertimeHours += entry.overtimeHours;
    totalKm += entry.totalKm;
    totalFuelCost += entry.fuelCost;
    totalFuelLiters += entry.fuelLiters;
    totalTolls += entry.tolls;
    totalParking += entry.parkingCharges;
    totalAdvance += entry.advance;
    totalNightAllowance += entry.nightAllowance || 0;
    totalExtraAllowance += entry.extraAllowance || 0;

    if (entry.tripType === 'Outstation Hold') {
      holdDays += 1;
    } else if (entry.tripType === 'Standby / No Work') {
      standbyDays += 1;
    } else if (entry.tripType === 'Leave / Off') {
      leaveDays += 1;
    } else {
      workingDays += 1;
      if (entry.tripType === 'Event / Wedding') {
        eventDays += 1;
      }
    }

    const entryExp = getEntryExpenses(entry);
    const entryAllow = getEntryAllowances(entry);
    const bucket = tripMap.get(entry.tripType);
    if (bucket) {
      bucket.count += 1;
      bucket.totalKm = round2(bucket.totalKm + entry.totalKm);
      bucket.totalExpense = round2(bucket.totalExpense + entryExp);
      bucket.totalAllowances = round2(bucket.totalAllowances + entryAllow);
    }

    if (entry.tripType !== 'Leave / Off' && entry.tripType !== 'Standby / No Work') {
      const vKey =
        normalizeVehicleNumber(entry.vehicleNumber) ||
        normalizeVehicleNumber(profile.vehicleNumber) ||
        'UNSPECIFIED';
      const vBucket = vehicleMap.get(vKey) || {
        vehicleNumber: vKey,
        count: 0,
        totalKm: 0,
        totalExpense: 0,
      };
      vBucket.count += 1;
      vBucket.totalKm = round2(vBucket.totalKm + entry.totalKm);
      vBucket.totalExpense = round2(vBucket.totalExpense + entryExp);
      vehicleMap.set(vKey, vBucket);
    }
  }

  totalDutyHours = round2(totalDutyHours);
  totalOvertimeHours = round2(totalOvertimeHours);
  const regularHours = round2(Math.max(0, totalDutyHours - totalOvertimeHours));
  totalKm = round2(totalKm);
  totalFuelCost = round2(totalFuelCost);
  totalFuelLiters = round2(totalFuelLiters);
  totalTolls = round2(totalTolls);
  totalParking = round2(totalParking);
  totalAdvance = round2(totalAdvance);
  totalNightAllowance = round2(totalNightAllowance);
  totalExtraAllowance = round2(totalExtraAllowance);
  const totalAllowances = round2(totalNightAllowance + totalExtraAllowance);

  const totalExpenses = round2(totalFuelCost + totalTolls + totalParking);
  const overtimePay = round2(totalOvertimeHours * (profile.overtimeHourlyRate || 0));
  const baseSalary = round2(profile.monthlyBaseSalary || 0);
  const grossPayable = round2(totalExpenses + overtimePay + totalAllowances + baseSalary);
  const netSettlement = round2(grossPayable - totalAdvance);

  const activeKmEntries = monthEntries.filter((e) => e.totalKm > 0);
  const uniqueDriveDays = new Set(activeKmEntries.map((e) => e.date)).size;
  const avgKmPerDay = uniqueDriveDays > 0 ? round2(totalKm / uniqueDriveDays) : 0;
  const avgMileageKmPerL =
    totalFuelLiters > 0 && totalKm > 0 ? round2(totalKm / totalFuelLiters) : null;
  const costPerKm = totalKm > 0 ? round2(totalExpenses / totalKm) : null;

  const odometerEntries = monthEntries.filter((e) => e.endKm > 0);
  const odometerStart = odometerEntries.length > 0 ? odometerEntries[0].startKm : null;
  const odometerEnd =
    odometerEntries.length > 0 ? odometerEntries[odometerEntries.length - 1].endKm : null;

  return {
    monthKey,
    entryCount: monthEntries.length,
    workingDays,
    holdDays,
    eventDays,
    standbyDays,
    leaveDays,
    totalDutyHours,
    regularHours,
    totalOvertimeHours,
    overtimePay,
    totalNightAllowance,
    totalExtraAllowance,
    totalAllowances,
    baseSalary,
    totalKm,
    odometerStart,
    odometerEnd,
    totalFuelCost,
    totalFuelLiters,
    totalTolls,
    totalParking,
    totalExpenses,
    totalAdvance,
    grossPayable,
    netSettlement,
    avgKmPerDay,
    avgMileageKmPerL,
    costPerKm,
    byTripType: Array.from(tripMap.values()).filter((b) => b.count > 0),
    byVehicle: Array.from(vehicleMap.values()).sort((a, b) => b.totalKm - a.totalKm),
  };
}
