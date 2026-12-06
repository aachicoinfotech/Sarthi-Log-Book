import React, { useMemo, useState } from 'react';
import {
  CalendarOff,
  Car,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Hotel,
  Moon,
  Navigation,
  Plane,
  Plus,
  Search,
  Trash2,
  Users,
  Wrench,
} from 'lucide-react';
import type { UiThemeConfig } from '../config/uiThemes';
import {
  type DriverProfile,
  type LogEntry,
  type MonthlySummary,
  TRIP_TYPES,
  type TripType,
} from '../types/logbook';
import {
  formatCurrency,
  formatHours,
  formatMonthLabel,
  getEntryAllowances,
  getEntryExpenses,
  shiftMonthKey,
} from '../utils/calculations';
import { exportToExcel, exportToPdf } from '../utils/exports';

interface LogbookViewProps {
  entries: LogEntry[];
  monthEntries: LogEntry[];
  summary: MonthlySummary;
  profile: DriverProfile;
  monthKey: string;
  loading: boolean;
  theme: UiThemeConfig;
  onChangeMonth: (monthKey: string) => void;
  onAddEntry: () => void;
  onEditEntry: (entry: LogEntry) => void;
  onDeleteEntry: (entryId: string) => Promise<void>;
  onLoadSampleData: () => Promise<void>;
}

function TripIcon({ type }: { type: TripType }) {
  switch (type) {
    case 'Outstation':
      return <Navigation className="w-4 h-4" />;
    case 'Outstation Hold':
      return <Hotel className="w-4 h-4" />;
    case 'Event / Wedding':
      return <Users className="w-4 h-4" />;
    case 'Airport':
      return <Plane className="w-4 h-4" />;
    case 'Night Duty':
      return <Moon className="w-4 h-4" />;
    case 'Standby / No Work':
      return <Clock className="w-4 h-4" />;
    case 'Leave / Off':
      return <CalendarOff className="w-4 h-4" />;
    case 'Maintenance':
      return <Wrench className="w-4 h-4" />;
    default:
      return <Car className="w-4 h-4" />;
  }
}

function ProgressRing({
  percent,
  stroke,
  track,
}: {
  percent: number;
  stroke: string;
  track: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const r = 18;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;
  return (
    <svg width="44" height="44" viewBox="0 0 44 44" className="shrink-0">
      <circle cx="22" cy="22" r={r} fill="none" stroke={track} strokeWidth="4" />
      <circle
        cx="22"
        cy="22"
        r={r}
        fill="none"
        stroke={stroke}
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={circ}
        strokeDashoffset={offset}
        transform="rotate(-90 22 22)"
      />
    </svg>
  );
}

export const LogbookView: React.FC<LogbookViewProps> = ({
  entries,
  monthEntries,
  summary,
  profile,
  monthKey,
  loading,
  theme,
  onChangeMonth,
  onAddEntry,
  onEditEntry,
  onDeleteEntry,
  onLoadSampleData,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [tripFilter, setTripFilter] = useState<'All' | TripType>('All');
  const [carFilter, setCarFilter] = useState<string>('All');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const monthCars = useMemo(() => {
    const set = new Set<string>();
    for (const e of monthEntries) {
      if (e.tripType === 'Leave / Off') continue;
      const car = (e.vehicleNumber || profile.vehicleNumber || '').trim().toUpperCase();
      if (car) set.add(car);
    }
    return Array.from(set);
  }, [monthEntries, profile.vehicleNumber]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return monthEntries.filter((entry) => {
      if (tripFilter !== 'All' && entry.tripType !== tripFilter) return false;
      const entryCar = (entry.vehicleNumber || profile.vehicleNumber || '').trim().toUpperCase();
      if (carFilter !== 'All' && entryCar !== carFilter) return false;
      if (!q) return true;
      return (
        entry.date.includes(q) ||
        entryCar.toLowerCase().includes(q) ||
        entry.route.toLowerCase().includes(q) ||
        entry.notes.toLowerCase().includes(q) ||
        entry.tripType.toLowerCase().includes(q)
      );
    });
  }, [monthEntries, searchQuery, tripFilter, carFilter, profile.vehicleNumber]);

  const handleConfirmDelete = async (id: string) => {
    try {
      setDeletingId(id);
      await onDeleteEntry(id);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  const shiftProgressPct = Math.min(100, Math.round((summary.workingDays / 26) * 100));
  const otRatioPct =
    summary.totalDutyHours > 0
      ? Math.round((summary.totalOvertimeHours / summary.totalDutyHours) * 100)
      : 0;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Month Switcher + Quick Export Row */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonthKey(monthKey, -1))}
            aria-label="Previous month"
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center ${theme.surface} border ${theme.border} rounded-xl ${theme.textSecondary} active:scale-95 transition-transform`}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <input
            type="month"
            value={monthKey}
            onChange={(e) => {
              if (e.target.value) onChangeMonth(e.target.value);
            }}
            aria-label="Select month"
            className={`min-h-[44px] px-3 text-sm font-medium ${theme.surface} border ${theme.border} ${theme.textPrimary} rounded-xl focus:outline-none`}
          />

          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonthKey(monthKey, 1))}
            aria-label="Next month"
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center ${theme.surface} border ${theme.border} rounded-xl ${theme.textSecondary} active:scale-95 transition-transform`}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={monthEntries.length === 0}
            onClick={() => exportToExcel(monthEntries, summary, profile, monthKey)}
            className={`min-h-[44px] inline-flex items-center gap-1.5 px-3.5 text-xs font-medium ${theme.surface} border ${theme.border} ${theme.textPrimary} rounded-xl disabled:opacity-40 active:scale-95 transition-transform whitespace-nowrap`}
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            disabled={monthEntries.length === 0}
            onClick={() => exportToPdf(monthEntries, summary, profile, monthKey)}
            className={`min-h-[44px] inline-flex items-center gap-1.5 px-3.5 text-xs font-medium ${theme.surface} border ${theme.border} ${theme.textPrimary} rounded-xl disabled:opacity-40 active:scale-95 transition-transform whitespace-nowrap`}
          >
            <FileText className="w-4 h-4 text-rose-500" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      {/* 2-Column Mobile Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div
          className={`${theme.surface} border ${theme.border} ${theme.cardRadius} p-4 flex items-center justify-between gap-2`}
        >
          <div className="min-w-0">
            <div className={`text-xs ${theme.textMuted}`}>Distance</div>
            <div
              className={`mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums truncate ${theme.textPrimary}`}
            >
              {summary.totalKm.toLocaleString('en-IN')}
              <span className="text-xs font-normal ml-1">km</span>
            </div>
            <div className={`mt-0.5 text-[11px] font-mono tabular-nums truncate ${theme.textMuted}`}>
              {summary.workingDays}d work · {summary.holdDays}d hold
            </div>
          </div>
          <ProgressRing
            percent={shiftProgressPct}
            stroke={theme.ringStroke}
            track={theme.ringTrack}
          />
        </div>

        <div
          className={`${theme.surface} border ${theme.border} ${theme.cardRadius} p-4 flex items-center justify-between gap-2`}
        >
          <div className="min-w-0">
            <div className={`text-xs ${theme.textMuted}`}>Duty & OT</div>
            <div
              className={`mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums truncate ${theme.textPrimary}`}
            >
              {formatHours(summary.totalDutyHours)}
            </div>
            <div className={`mt-0.5 text-[11px] font-mono tabular-nums truncate ${theme.accentText}`}>
              +{summary.totalOvertimeHours.toFixed(1)}h OT
              {summary.totalAllowances > 0
                ? ` · +${formatCurrency(summary.totalAllowances, profile.currency, true)}`
                : ''}
            </div>
          </div>
          <ProgressRing
            percent={otRatioPct}
            stroke={theme.ringStroke}
            track={theme.ringTrack}
          />
        </div>

        <div className={`${theme.surface} border ${theme.border} ${theme.cardRadius} p-4`}>
          <div className={`text-xs ${theme.textMuted}`}>Trip Expenses</div>
          <div
            className={`mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums truncate ${theme.textPrimary}`}
          >
            {formatCurrency(summary.totalExpenses, profile.currency, true)}
          </div>
          <div className={`mt-0.5 text-[11px] font-mono tabular-nums truncate ${theme.textMuted}`}>
            Fuel {formatCurrency(summary.totalFuelCost, profile.currency, true)} · Toll{' '}
            {formatCurrency(summary.totalTolls, profile.currency, true)}
          </div>
        </div>

        <div className={`${theme.surface} border ${theme.border} ${theme.cardRadius} p-4`}>
          <div className={`text-xs ${theme.textMuted}`}>Net Settlement</div>
          <div
            className={`mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums truncate ${
              summary.netSettlement >= 0 ? theme.positiveText : theme.negativeText
            }`}
          >
            {formatCurrency(summary.netSettlement, profile.currency, true)}
          </div>
          <div className={`mt-0.5 text-[11px] font-mono tabular-nums truncate ${theme.textMuted}`}>
            Adv {formatCurrency(summary.totalAdvance, profile.currency, true)} ·{' '}
            {summary.netSettlement >= 0 ? 'Due' : 'Held'}
          </div>
        </div>
      </div>

      {/* Horizontal Filter Bar & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div
          className={`flex items-center gap-1 p-1 ${theme.surface} border ${theme.border} rounded-xl overflow-x-auto`}
        >
          {(['All', ...TRIP_TYPES] as const).map((type) => {
            const active = tripFilter === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => setTripFilter(type)}
                className={`min-h-[38px] px-3 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? `${theme.accentBg} ${theme.accentTextOnBg}`
                    : `${theme.textMuted} hover:opacity-80`
                }`}
              >
                {type}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          {monthCars.length > 1 && (
            <select
              value={carFilter}
              onChange={(e) => setCarFilter(e.target.value)}
              aria-label="Filter by car number"
              className={`min-h-[44px] px-3 text-xs font-mono ${theme.surface} border ${theme.border} ${theme.textPrimary} rounded-xl focus:outline-none`}
            >
              <option value="All">All Cars ({monthCars.length})</option>
              {monthCars.map((car) => (
                <option key={car} value={car}>
                  {car}
                </option>
              ))}
            </select>
          )}
          <div className="relative flex-1 sm:w-56">
            <Search
              className={`w-4 h-4 ${theme.textMuted} absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none`}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search car, route, status..."
              className={`w-full min-h-[44px] pl-10 pr-3 text-xs ${theme.surface} border ${theme.border} ${theme.textPrimary} rounded-xl focus:outline-none`}
            />
          </div>
        </div>
      </div>

      {/* Loading / Empty / List */}
      {loading ? (
        <div className={`${theme.surface} border ${theme.border} ${theme.cardRadius} p-4 space-y-3`}>
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className={`h-14 ${theme.surfaceAlt} rounded-xl animate-pulse`} />
          ))}
        </div>
      ) : filteredEntries.length === 0 ? (
        <div
          className={`${theme.surface} border ${theme.border} ${theme.cardRadius} px-6 py-12 text-center`}
        >
          <h3 className={`text-base font-semibold ${theme.textPrimary}`}>
            {monthEntries.length === 0
              ? `No entries logged for ${formatMonthLabel(monthKey)}`
              : 'No matching entries found'}
          </h3>
          <p className={`mt-1.5 text-xs sm:text-sm max-w-md mx-auto ${theme.textMuted}`}>
            {monthEntries.length === 0
              ? 'Log daily duty shifts, outstation holds with night bhatta, event/wedding pickups, standby days, or leave days.'
              : 'Try clearing your search or selecting All shifts.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onAddEntry}
              className={`min-h-[48px] inline-flex items-center gap-2 px-5 text-sm font-semibold ${theme.accentBg} ${theme.accentHover} ${theme.accentTextOnBg} rounded-xl active:scale-[0.98] transition-transform`}
            >
              <Plus className="w-4 h-4" />
              <span>Log First Entry</span>
            </button>
            {entries.length === 0 && (
              <button
                type="button"
                onClick={onLoadSampleData}
                className={`min-h-[48px] inline-flex items-center gap-2 px-4 text-sm font-medium ${theme.surfaceAlt} border ${theme.border} ${theme.textPrimary} rounded-xl active:scale-[0.98] transition-transform`}
              >
                <Download className="w-4 h-4" />
                <span>Load Sample Month</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Mobile & Tablet Touch List Rows */}
          <div
            className={`lg:hidden ${theme.surface} border ${theme.border} ${theme.cardRadius} divide-y ${theme.divider} overflow-hidden`}
          >
            {filteredEntries.map((entry) => {
              const tripExpense = getEntryExpenses(entry);
              const allow = getEntryAllowances(entry);
              const isDeleting = confirmDeleteId === entry.id;
              return (
                <div key={entry.id} className="p-3.5 transition-colors">
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => onEditEntry(entry)}
                      className="flex-1 min-w-0 flex items-start gap-3 text-left min-h-[56px]"
                    >
                      <div
                        className={`w-10 h-10 rounded-xl ${theme.accentSoftBg} ${theme.accentText} flex items-center justify-center shrink-0 mt-0.5`}
                      >
                        <TripIcon type={entry.tripType} />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-sm font-semibold truncate ${theme.textPrimary}`}>
                            <span className="font-mono tabular-nums">{entry.date}</span>
                            <span className={`mx-1.5 ${theme.textMuted}`}>·</span>
                            <span>{entry.tripType}</span>
                          </span>
                          <span
                            className={`text-sm font-bold font-mono tabular-nums shrink-0 ${theme.textPrimary}`}
                          >
                            {entry.totalKm > 0
                              ? `${entry.totalKm.toLocaleString('en-IN')} km`
                              : allow > 0
                              ? `+${formatCurrency(allow, profile.currency, true)}`
                              : '0 km'}
                          </span>
                        </div>

                        <div className={`text-xs truncate mt-0.5 ${theme.textSecondary}`}>
                          {entry.tripType !== 'Leave / Off' && (
                            <span className={`font-mono ${theme.accentText}`}>
                              {entry.vehicleNumber || profile.vehicleNumber || 'No Car'}
                            </span>
                          )}
                          {entry.route && (
                            <>
                              {entry.tripType !== 'Leave / Off' && (
                                <span className={`mx-1.5 ${theme.textMuted}`}>·</span>
                              )}
                              <span>{entry.route}</span>
                            </>
                          )}
                        </div>

                        <div
                          className={`mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono tabular-nums ${theme.textMuted}`}
                        >
                          {entry.dutyHours > 0 && (
                            <span>
                              {entry.timeIn}–{entry.timeOut} ({entry.dutyHours.toFixed(1)}h)
                            </span>
                          )}
                          {entry.overtimeHours > 0 && (
                            <span className={`font-semibold ${theme.accentText}`}>
                              +{entry.overtimeHours.toFixed(1)}h OT
                            </span>
                          )}
                          {allow > 0 && (
                            <span className={`font-semibold ${theme.positiveText}`}>
                              Allow {formatCurrency(allow, profile.currency, true)}
                            </span>
                          )}
                          {tripExpense > 0 && (
                            <span className={theme.textPrimary}>
                              Exp {formatCurrency(tripExpense, profile.currency, true)}
                            </span>
                          )}
                          {entry.advance > 0 && (
                            <span>
                              Adv {formatCurrency(entry.advance, profile.currency, true)}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="shrink-0">
                      {isDeleting ? (
                        <div className="flex flex-col gap-1">
                          <button
                            type="button"
                            disabled={deletingId === entry.id}
                            onClick={() => handleConfirmDelete(entry.id)}
                            className="min-h-[36px] px-2.5 text-xs font-medium text-white bg-rose-600 rounded-lg"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className={`min-h-[32px] px-2 text-xs ${theme.textMuted}`}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(entry.id)}
                          aria-label={`Delete entry for ${entry.date}`}
                          className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl ${theme.textMuted} hover:text-rose-500`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div
            className={`hidden lg:block ${theme.surface} border ${theme.border} ${theme.cardRadius} overflow-hidden`}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr
                    className={`${theme.surfaceAlt} border-b ${theme.border} text-xs font-semibold ${theme.textMuted}`}
                  >
                    <th className="py-3 px-4 whitespace-nowrap">Date, Car & Status</th>
                    <th className="py-3 px-3 whitespace-nowrap">In – Out</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Duty / OT</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">KM</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Fuel</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Tolls/Park</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Allowances</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Advance</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Expenses</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${theme.divider} text-xs`}>
                  {filteredEntries.map((entry) => {
                    const tripExpense = getEntryExpenses(entry);
                    const allow = getEntryAllowances(entry);
                    const isDeleting = confirmDeleteId === entry.id;
                    return (
                      <tr
                        key={entry.id}
                        onClick={() => onEditEntry(entry)}
                        className="cursor-pointer hover:opacity-90 transition-opacity"
                      >
                        <td className="py-3 px-4 max-w-[260px]">
                          <div className={`flex items-center gap-1.5 font-medium ${theme.textPrimary}`}>
                            <span className="font-mono tabular-nums">{entry.date}</span>
                            {entry.tripType !== 'Leave / Off' && (
                              <>
                                <span aria-hidden="true" className={theme.textMuted}>
                                  ·
                                </span>
                                <span className={`font-mono ${theme.accentText}`}>
                                  {entry.vehicleNumber || profile.vehicleNumber || '-'}
                                </span>
                              </>
                            )}
                            <span aria-hidden="true" className={theme.textMuted}>
                              ·
                            </span>
                            <span className={theme.textSecondary}>{entry.tripType}</span>
                          </div>
                          {entry.route && (
                            <div className={`truncate mt-0.5 ${theme.textMuted}`} title={entry.route}>
                              {entry.route}
                            </div>
                          )}
                        </td>
                        <td
                          className={`py-3 px-3 font-mono tabular-nums whitespace-nowrap ${theme.textSecondary}`}
                        >
                          {entry.dutyHours > 0 ? `${entry.timeIn} – ${entry.timeOut}` : '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <span className={theme.textPrimary}>
                            {entry.dutyHours > 0 ? `${entry.dutyHours.toFixed(1)}h` : '—'}
                          </span>
                          {entry.overtimeHours > 0 && (
                            <span className={`ml-1.5 font-semibold ${theme.accentText}`}>
                              +{entry.overtimeHours.toFixed(1)}h
                            </span>
                          )}
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${theme.textPrimary}`}
                        >
                          {entry.totalKm > 0 ? entry.totalKm.toLocaleString('en-IN') : '—'}
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap ${theme.textSecondary}`}
                        >
                          {entry.fuelCost > 0
                            ? formatCurrency(entry.fuelCost, profile.currency, true)
                            : '—'}
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap ${theme.textSecondary}`}
                        >
                          {entry.tolls + entry.parkingCharges > 0
                            ? formatCurrency(
                                entry.tolls + entry.parkingCharges,
                                profile.currency,
                                true
                              )
                            : '—'}
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                            allow > 0 ? theme.positiveText : theme.textMuted
                          }`}
                        >
                          {allow > 0 ? formatCurrency(allow, profile.currency, true) : '—'}
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap ${theme.textSecondary}`}
                        >
                          {entry.advance > 0
                            ? formatCurrency(entry.advance, profile.currency, true)
                            : '—'}
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${theme.textPrimary}`}
                        >
                          {tripExpense > 0
                            ? formatCurrency(tripExpense, profile.currency, true)
                            : '—'}
                        </td>
                        <td
                          className="py-3 px-4 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {isDeleting ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deletingId === entry.id}
                                onClick={() => handleConfirmDelete(entry.id)}
                                className="px-2.5 py-1 text-xs font-medium text-white bg-rose-600 rounded-md"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className={`px-2 py-1 text-xs ${theme.textMuted}`}
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(entry.id)}
                              aria-label={`Delete entry for ${entry.date}`}
                              className={`p-2 rounded-lg ${theme.textMuted} hover:text-rose-500`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
