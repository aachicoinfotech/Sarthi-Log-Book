export type CurrencyCode = 'INR' | 'USD' | 'AED' | 'EUR' | 'GBP';

export type TripType =
  | 'Local'
  | 'Outstation'
  | 'Outstation Hold'
  | 'Event / Wedding'
  | 'Airport'
  | 'Night Duty'
  | 'Standby / No Work'
  | 'Leave / Off'
  | 'Maintenance';

export interface DriverProfile {
  uid: string;
  driverName: string;
  vehicleNumber: string;
  vehicleModel: string;
  currency: CurrencyCode;
  standardShiftHours: number;
  overtimeHourlyRate: number;
  monthlyBaseSalary: number;
  defaultNightAllowance: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LogEntry {
  id: string;
  ownerId: string;
  date: string; // YYYY-MM-DD
  timeIn: string; // HH:mm
  timeOut: string; // HH:mm
  startKm: number;
  endKm: number;
  totalKm: number;
  dutyHours: number;
  overtimeHours: number;
  overtimeManualOverride: boolean;
  advance: number;
  parkingCharges: number;
  fuelCost: number;
  fuelLiters: number;
  tolls: number;
  nightAllowance: number;
  extraAllowance: number;
  tripType: TripType;
  vehicleNumber: string;
  route: string;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TripTypeBreakdown {
  tripType: TripType;
  count: number;
  totalKm: number;
  totalExpense: number;
  totalAllowances: number;
}

export interface VehicleBreakdown {
  vehicleNumber: string;
  count: number;
  totalKm: number;
  totalExpense: number;
}

export interface MonthlySummary {
  monthKey: string;
  entryCount: number;
  workingDays: number;
  holdDays: number;
  eventDays: number;
  standbyDays: number;
  leaveDays: number;
  totalDutyHours: number;
  regularHours: number;
  totalOvertimeHours: number;
  overtimePay: number;
  totalNightAllowance: number;
  totalExtraAllowance: number;
  totalAllowances: number;
  baseSalary: number;
  totalKm: number;
  odometerStart: number | null;
  odometerEnd: number | null;
  totalFuelCost: number;
  totalFuelLiters: number;
  totalTolls: number;
  totalParking: number;
  totalExpenses: number;
  totalAdvance: number;
  grossPayable: number;
  netSettlement: number; // (totalExpenses + overtimePay + totalAllowances + baseSalary) - totalAdvance
  avgKmPerDay: number;
  avgMileageKmPerL: number | null;
  costPerKm: number | null;
  byTripType: TripTypeBreakdown[];
  byVehicle: VehicleBreakdown[];
}

export const CURRENCY_META: Record<CurrencyCode, { symbol: string; label: string; locale: string }> = {
  INR: { symbol: '₹', label: 'INR (₹)', locale: 'en-IN' },
  USD: { symbol: '$', label: 'USD ($)', locale: 'en-US' },
  AED: { symbol: 'AED ', label: 'AED', locale: 'en-AE' },
  EUR: { symbol: '€', label: 'EUR (€)', locale: 'de-DE' },
  GBP: { symbol: '£', label: 'GBP (£)', locale: 'en-GB' },
};

export const TRIP_TYPES: TripType[] = [
  'Local',
  'Outstation',
  'Outstation Hold',
  'Event / Wedding',
  'Airport',
  'Night Duty',
  'Standby / No Work',
  'Leave / Off',
  'Maintenance',
];
