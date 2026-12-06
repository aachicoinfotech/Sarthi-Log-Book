import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { DriverProfile, LogEntry } from '../types/logbook';
import {
  calculateDutyHours,
  calculateOvertimeHours,
  generateSafeId,
  getCurrentMonthKey,
  round2,
} from '../utils/calculations';

const LOCAL_ENTRIES_KEY = 'driveledger_local_entries_v1';
const LOCAL_PROFILE_KEY = 'driveledger_local_profile_v1';

export const DEFAULT_PROFILE: DriverProfile = {
  uid: 'local-driver',
  driverName: 'Rajesh Sharma',
  vehicleNumber: 'MH-12-TR-4820',
  vehicleModel: 'Toyota Innova Crysta',
  currency: 'INR',
  standardShiftHours: 8,
  overtimeHourlyRate: 150,
  monthlyBaseSalary: 22000,
  defaultNightAllowance: 400,
};

function sanitizeString(val: string, maxLen: number): string {
  return (val || '').trim().slice(0, maxLen);
}

function clampNumber(val: number, min: number, max: number): number {
  const num = Number.isFinite(val) ? val : 0;
  return round2(Math.min(max, Math.max(min, num)));
}

export function sanitizeProfilePayload(profile: DriverProfile, uid: string) {
  return {
    uid,
    driverName: sanitizeString(profile.driverName, 100) || 'Driver',
    vehicleNumber: sanitizeString(profile.vehicleNumber, 32),
    vehicleModel: sanitizeString(profile.vehicleModel, 64),
    currency: profile.currency,
    standardShiftHours: clampNumber(profile.standardShiftHours, 1, 24),
    overtimeHourlyRate: clampNumber(profile.overtimeHourlyRate, 0, 100000),
    monthlyBaseSalary: clampNumber(profile.monthlyBaseSalary, 0, 10000000),
    defaultNightAllowance: clampNumber(profile.defaultNightAllowance ?? 400, 0, 100000),
  };
}

export function sanitizeEntryPayload(entry: LogEntry, uid: string) {
  const startKm = clampNumber(entry.startKm, 0, 10000000);
  const endKm = clampNumber(Math.max(startKm, entry.endKm), startKm, 10000000);
  const totalKm = clampNumber(endKm - startKm, 0, 100000);
  const dutyHours = clampNumber(entry.dutyHours, 0, 48);
  const overtimeHours = clampNumber(entry.overtimeHours, 0, 48);

  return {
    id: entry.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || generateSafeId(),
    ownerId: uid,
    date: /^\d{4}-\d{2}-\d{2}$/.test(entry.date) ? entry.date : new Date().toISOString().slice(0, 10),
    timeIn: /^\d{2}:\d{2}$/.test(entry.timeIn) ? entry.timeIn : '00:00',
    timeOut: /^\d{2}:\d{2}$/.test(entry.timeOut) ? entry.timeOut : '00:00',
    startKm,
    endKm,
    totalKm,
    dutyHours,
    overtimeHours,
    overtimeManualOverride: Boolean(entry.overtimeManualOverride),
    advance: clampNumber(entry.advance, 0, 10000000),
    parkingCharges: clampNumber(entry.parkingCharges, 0, 1000000),
    fuelCost: clampNumber(entry.fuelCost, 0, 1000000),
    fuelLiters: clampNumber(entry.fuelLiters, 0, 10000),
    tolls: clampNumber(entry.tolls, 0, 1000000),
    nightAllowance: clampNumber(entry.nightAllowance || 0, 0, 1000000),
    extraAllowance: clampNumber(entry.extraAllowance || 0, 0, 1000000),
    tripType: entry.tripType,
    vehicleNumber: sanitizeString(entry.vehicleNumber || '', 32).toUpperCase(),
    route: sanitizeString(entry.route, 160),
    notes: sanitizeString(entry.notes, 300),
  };
}

// Local Storage Persistence
export function loadLocalProfile(): DriverProfile {
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    const parsed = JSON.parse(raw) as Partial<DriverProfile>;
    return { ...DEFAULT_PROFILE, ...parsed, uid: 'local-driver' };
  } catch {
    return DEFAULT_PROFILE;
  }
}

export function saveLocalProfile(profile: DriverProfile): void {
  localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(profile));
}

export function loadLocalEntries(): LogEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_ENTRIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LogEntry[];
    return Array.isArray(parsed)
      ? parsed.map((e) => ({
          ...e,
          nightAllowance: e.nightAllowance ?? 0,
          extraAllowance: e.extraAllowance ?? 0,
        }))
      : [];
  } catch {
    return [];
  }
}

export function saveLocalEntries(entries: LogEntry[]): void {
  localStorage.setItem(LOCAL_ENTRIES_KEY, JSON.stringify(entries));
}

// Cloud Persistence (Firestore)
export async function ensureCloudDriverProfile(user: User): Promise<DriverProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as Partial<DriverProfile>;
      return { ...DEFAULT_PROFILE, ...data, uid: user.uid };
    }
    const local = loadLocalProfile();
    const clean = sanitizeProfilePayload(
      {
        ...local,
        driverName: user.displayName || local.driverName || 'Driver',
      },
      user.uid
    );
    await setDoc(ref, {
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updateCloudDriverProfile(
  uid: string,
  profile: DriverProfile
): Promise<void> {
  const clean = sanitizeProfilePayload(profile, uid);
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        driverName: clean.driverName,
        vehicleNumber: clean.vehicleNumber,
        vehicleModel: clean.vehicleModel,
        currency: clean.currency,
        standardShiftHours: clean.standardShiftHours,
        overtimeHourlyRate: clean.overtimeHourlyRate,
        monthlyBaseSalary: clean.monthlyBaseSalary,
        defaultNightAllowance: clean.defaultNightAllowance,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeCloudEntries(
  uid: string,
  onData: (entries: LogEntry[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/logEntries`;
  const q = query(
    collection(db, 'users', uid, 'logEntries'),
    orderBy('date', 'desc'),
    limit(500)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => {
        const data = d.data() as Partial<LogEntry>;
        return {
          ...data,
          nightAllowance: data.nightAllowance ?? 0,
          extraAllowance: data.extraAllowance ?? 0,
          vehicleNumber: data.vehicleNumber ?? '',
        } as LogEntry;
      });
      items.sort((a, b) => b.date.localeCompare(a.date) || b.timeIn.localeCompare(a.timeIn));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveCloudLogEntry(
  uid: string,
  entry: LogEntry,
  isNew: boolean
): Promise<void> {
  const clean = sanitizeEntryPayload(entry, uid);
  const path = `users/${uid}/logEntries/${clean.id}`;
  const ref = doc(db, 'users', uid, 'logEntries', clean.id);

  try {
    if (isNew) {
      await setDoc(ref, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        date: clean.date,
        timeIn: clean.timeIn,
        timeOut: clean.timeOut,
        startKm: clean.startKm,
        endKm: clean.endKm,
        totalKm: clean.totalKm,
        dutyHours: clean.dutyHours,
        overtimeHours: clean.overtimeHours,
        overtimeManualOverride: clean.overtimeManualOverride,
        advance: clean.advance,
        parkingCharges: clean.parkingCharges,
        fuelCost: clean.fuelCost,
        fuelLiters: clean.fuelLiters,
        tolls: clean.tolls,
        nightAllowance: clean.nightAllowance,
        extraAllowance: clean.extraAllowance,
        tripType: clean.tripType,
        vehicleNumber: clean.vehicleNumber,
        route: clean.route,
        notes: clean.notes,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteCloudLogEntry(uid: string, entryId: string): Promise<void> {
  const path = `users/${uid}/logEntries/${entryId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'logEntries', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function migrateLocalEntriesToCloud(
  uid: string,
  localEntries: LogEntry[]
): Promise<number> {
  if (localEntries.length === 0) return 0;
  const path = `users/${uid}/logEntries`;
  try {
    const batch = writeBatch(db);
    const slice = localEntries.slice(0, 50);
    for (const item of slice) {
      const clean = sanitizeEntryPayload(item, uid);
      const ref = doc(db, 'users', uid, 'logEntries', clean.id);
      batch.set(ref, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return slice.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function buildSampleMonthEntries(
  ownerId: string,
  standardShiftHours: number,
  monthKey = getCurrentMonthKey()
): LogEntry[] {
  const templates: Array<{
    day: string;
    timeIn: string;
    timeOut: string;
    km: number;
    fuelCost: number;
    fuelLiters: number;
    tolls: number;
    parking: number;
    advance: number;
    nightAllowance: number;
    extraAllowance: number;
    tripType: LogEntry['tripType'];
    vehicleNumber: string;
    route: string;
    notes: string;
  }> = [
    {
      day: '01',
      timeIn: '08:30',
      timeOut: '18:30',
      km: 118,
      fuelCost: 2200,
      fuelLiters: 23.2,
      tolls: 180,
      parking: 100,
      advance: 3000,
      nightAllowance: 0,
      extraAllowance: 0,
      tripType: 'Local',
      vehicleNumber: 'MH-12-TR-4820',
      route: 'Andheri West - BKC - Nariman Point',
      notes: 'HPCL tank full + BKC basement parking',
    },
    {
      day: '02',
      timeIn: '07:00',
      timeOut: '20:00',
      km: 312,
      fuelCost: 2950,
      fuelLiters: 31.1,
      tolls: 640,
      parking: 150,
      advance: 2000,
      nightAllowance: 400,
      extraAllowance: 0,
      tripType: 'Outstation',
      vehicleNumber: 'MH-12-TR-4820',
      route: 'Mumbai - Pune Express Highway (Hinjewadi)',
      notes: 'Outstation stay in Pune + FASTag tolls',
    },
    {
      day: '03',
      timeIn: '00:00',
      timeOut: '00:00',
      km: 0,
      fuelCost: 0,
      fuelLiters: 0,
      tolls: 0,
      parking: 120,
      advance: 0,
      nightAllowance: 400,
      extraAllowance: 0,
      tripType: 'Outstation Hold',
      vehicleNumber: 'MH-12-TR-4820',
      route: 'Pune Hotel Hold (No Driving)',
      notes: 'Bahar hold duty — hotel parking + night bhatta',
    },
    {
      day: '04',
      timeIn: '08:00',
      timeOut: '22:00',
      km: 148,
      fuelCost: 1600,
      fuelLiters: 16.9,
      tolls: 90,
      parking: 200,
      advance: 1000,
      nightAllowance: 0,
      extraAllowance: 500,
      tripType: 'Event / Wedding',
      vehicleNumber: 'MH-14-CX-9012',
      route: 'Juhu Banquet - Airport - Hotel Pickup/Drop',
      notes: 'Shadi full day multi-trip pickup/drop + event bhatta',
    },
    {
      day: '05',
      timeIn: '00:00',
      timeOut: '00:00',
      km: 0,
      fuelCost: 0,
      fuelLiters: 0,
      tolls: 0,
      parking: 0,
      advance: 0,
      nightAllowance: 0,
      extraAllowance: 0,
      tripType: 'Standby / No Work',
      vehicleNumber: 'MH-12-TR-4820',
      route: 'Standby — No Trip Assigned',
      notes: 'Office standby, no trip duty today',
    },
    {
      day: '06',
      timeIn: '00:00',
      timeOut: '00:00',
      km: 0,
      fuelCost: 0,
      fuelLiters: 0,
      tolls: 0,
      parking: 0,
      advance: 0,
      nightAllowance: 0,
      extraAllowance: 0,
      tripType: 'Leave / Off',
      vehicleNumber: '',
      route: 'Weekly Off / Leave',
      notes: 'Chhuti',
    },
  ];

  let runningOdometer = 48210;
  return templates.map((t, idx) => {
    const startKm = t.km > 0 ? runningOdometer : 0;
    const endKm = t.km > 0 ? runningOdometer + t.km : 0;
    if (t.km > 0) {
      runningOdometer = endKm;
    }
    const dutyHours = calculateDutyHours(t.timeIn, t.timeOut);
    const overtimeHours = calculateOvertimeHours(dutyHours, standardShiftHours);

    return {
      id: generateSafeId(`sample_${idx + 1}`),
      ownerId,
      date: `${monthKey}-${t.day}`,
      timeIn: t.timeIn,
      timeOut: t.timeOut,
      startKm,
      endKm,
      totalKm: t.km,
      dutyHours,
      overtimeHours,
      overtimeManualOverride: false,
      advance: t.advance,
      parkingCharges: t.parking,
      fuelCost: t.fuelCost,
      fuelLiters: t.fuelLiters,
      tolls: t.tolls,
      nightAllowance: t.nightAllowance,
      extraAllowance: t.extraAllowance,
      tripType: t.tripType,
      vehicleNumber: t.vehicleNumber,
      route: t.route,
      notes: t.notes,
    };
  });
}
