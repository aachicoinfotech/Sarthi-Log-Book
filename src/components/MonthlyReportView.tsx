import React, { useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
} from 'lucide-react';
import type { UiThemeConfig } from '../config/uiThemes';
import type { DriverProfile, LogEntry, MonthlySummary } from '../types/logbook';
import {
  formatCurrency,
  formatHours,
  formatMonthLabel,
  getEntryExpenses,
  shiftMonthKey,
} from '../utils/calculations';
import {
  exportToCsv,
  exportToExcel,
  exportToJsonBackup,
  exportToPdf,
} from '../utils/exports';

interface MonthlyReportViewProps {
  allEntries: LogEntry[];
  monthEntries: LogEntry[];
  summary: MonthlySummary;
  profile: DriverProfile;
  monthKey: string;
  theme: UiThemeConfig;
  onChangeMonth: (monthKey: string) => void;
  onAddEntry: () => void;
}

export const MonthlyReportView: React.FC<MonthlyReportViewProps> = ({
  allEntries,
  monthEntries,
  summary,
  profile,
  monthKey,
  theme,
  onChangeMonth,
  onAddEntry,
}) => {
  const dailyChartData = useMemo(() => {
    const sorted = [...monthEntries].sort(
      (a, b) => a.date.localeCompare(b.date) || a.timeIn.localeCompare(b.timeIn)
    );
    const byDate = new Map<string, { date: string; km: number; expenses: number }>();
    for (const item of sorted) {
      const existing = byDate.get(item.date) || { date: item.date, km: 0, expenses: 0 };
      existing.km += item.totalKm;
      existing.expenses += getEntryExpenses(item);
      byDate.set(item.date, existing);
    }
    return Array.from(byDate.values());
  }, [monthEntries]);

  const maxKm = useMemo(
    () => Math.max(1, ...dailyChartData.map((d) => d.km)),
    [dailyChartData]
  );

  const fuelPct =
    summary.totalExpenses > 0
      ? Math.round((summary.totalFuelCost / summary.totalExpenses) * 100)
      : 0;
  const tollsPct =
    summary.totalExpenses > 0
      ? Math.round((summary.totalTolls / summary.totalExpenses) * 100)
      : 0;
  const parkingPct =
    summary.totalExpenses > 0 ? Math.max(0, 100 - fuelPct - tollsPct) : 0;

  return (
    <div className="space-y-5">
      {/* Month Navigator & Export Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonthKey(monthKey, -1))}
            aria-label="Previous month"
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center ${theme.surface} border ${theme.border} rounded-xl ${theme.textSecondary}`}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="month"
            value={monthKey}
            onChange={(e) => {
              if (e.target.value) onChangeMonth(e.target.value);
            }}
            aria-label="Report month"
            className={`min-h-[44px] px-3 text-sm font-medium ${theme.surface} border ${theme.border} ${theme.textPrimary} rounded-xl focus:outline-none`}
          />
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonthKey(monthKey, 1))}
            aria-label="Next month"
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center ${theme.surface} border ${theme.border} rounded-xl ${theme.textSecondary}`}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            disabled={monthEntries.length === 0}
            onClick={() => exportToExcel(monthEntries, summary, profile, monthKey)}
            className={`min-h-[44px] inline-flex items-center justify-center gap-2 px-4 text-xs font-semibold ${theme.accentBg} ${theme.accentHover} ${theme.accentTextOnBg} rounded-xl disabled:opacity-40 whitespace-nowrap`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            disabled={monthEntries.length === 0}
            onClick={() => exportToPdf(monthEntries, summary, profile, monthKey)}
            className={`min-h-[44px] inline-flex items-center justify-center gap-2 px-4 text-xs font-medium ${theme.surface} border ${theme.border} ${theme.textPrimary} rounded-xl disabled:opacity-40 whitespace-nowrap`}
          >
            <FileText className="w-4 h-4 text-rose-500" />
            <span>PDF Statement</span>
          </button>
          <button
            type="button"
            disabled={monthEntries.length === 0}
            onClick={() => exportToCsv(monthEntries, monthKey)}
            className={`min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 text-xs font-medium ${theme.surface} border ${theme.border} ${theme.textPrimary} rounded-xl disabled:opacity-40 whitespace-nowrap`}
          >
            <Download className="w-4 h-4" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            disabled={allEntries.length === 0}
            onClick={() => exportToJsonBackup(allEntries, profile)}
            className={`min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 text-xs font-medium ${theme.surface} border ${theme.border} ${theme.textPrimary} rounded-xl disabled:opacity-40 whitespace-nowrap`}
          >
            <Printer className="w-4 h-4" />
            <span>Backup</span>
          </button>
        </div>
      </div>

      {monthEntries.length === 0 ? (
        <div
          className={`${theme.surface} border ${theme.border} ${theme.cardRadius} px-6 py-12 text-center`}
        >
          <h3 className={`text-base font-semibold ${theme.textPrimary}`}>
            No report data for {formatMonthLabel(monthKey)}
          </h3>
          <p className={`mt-1.5 text-xs sm:text-sm max-w-md mx-auto ${theme.textMuted}`}>
            Add at least one duty, hold, standby, or leave entry for this month to view settlement
            calculations and download PDF/Excel reports.
          </p>
          <button
            type="button"
            onClick={onAddEntry}
            className={`mt-5 min-h-[48px] px-5 text-sm font-semibold ${theme.accentBg} ${theme.accentHover} ${theme.accentTextOnBg} rounded-xl`}
          >
            Log Entry
          </button>
        </div>
      ) : (
        <>
          {/* Attendance & Day Status Strip */}
          <div
            className={`grid grid-cols-5 ${theme.surface} border ${theme.border} ${theme.cardRadius} divide-x ${theme.divider} text-center`}
          >
            <div className="p-3">
              <div className={`text-[11px] ${theme.textMuted}`}>Working</div>
              <div className={`mt-0.5 text-base font-bold font-mono tabular-nums ${theme.textPrimary}`}>
                {summary.workingDays}d
              </div>
            </div>
            <div className="p-3">
              <div className={`text-[11px] ${theme.textMuted}`}>Hold</div>
              <div className={`mt-0.5 text-base font-bold font-mono tabular-nums ${theme.accentText}`}>
                {summary.holdDays}d
              </div>
            </div>
            <div className="p-3">
              <div className={`text-[11px] ${theme.textMuted}`}>Events</div>
              <div className={`mt-0.5 text-base font-bold font-mono tabular-nums ${theme.textPrimary}`}>
                {summary.eventDays}d
              </div>
            </div>
            <div className="p-3">
              <div className={`text-[11px] ${theme.textMuted}`}>Standby</div>
              <div className={`mt-0.5 text-base font-bold font-mono tabular-nums ${theme.textSecondary}`}>
                {summary.standbyDays}d
              </div>
            </div>
            <div className="p-3">
              <div className={`text-[11px] ${theme.textMuted}`}>Leave</div>
              <div className={`mt-0.5 text-base font-bold font-mono tabular-nums ${theme.textMuted}`}>
                {summary.leaveDays}d
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
            {/* Settlement Ledger Card */}
            <div
              className={`lg:col-span-7 ${theme.surface} border ${theme.border} ${theme.cardRadius} p-5 sm:p-6 space-y-5`}
            >
              <div className={`flex flex-wrap items-start justify-between gap-4 pb-4 border-b ${theme.border}`}>
                <div>
                  <h2 className={`text-base font-semibold ${theme.textPrimary}`}>
                    Monthly Settlement
                  </h2>
                  <p className={`text-xs mt-0.5 ${theme.textMuted}`}>
                    {profile.driverName} · {formatMonthLabel(monthKey)}
                  </p>
                </div>
                <div className="text-right">
                  <div className={`text-xs ${theme.textMuted}`}>
                    {summary.netSettlement >= 0 ? 'Net Payable' : 'Advance Surplus'}
                  </div>
                  <div
                    className={`text-xl font-bold font-mono tabular-nums ${
                      summary.netSettlement >= 0 ? theme.positiveText : theme.negativeText
                    }`}
                  >
                    {formatCurrency(Math.abs(summary.netSettlement), profile.currency)}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 text-sm">
                <div className="flex items-center justify-between py-1">
                  <span className={theme.textSecondary}>Base Monthly Salary</span>
                  <span className={`font-mono tabular-nums font-medium ${theme.textPrimary}`}>
                    {formatCurrency(summary.baseSalary, profile.currency)}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1">
                  <span className={theme.textSecondary}>
                    Overtime ({summary.totalOvertimeHours.toFixed(2)}h ×{' '}
                    {formatCurrency(profile.overtimeHourlyRate, profile.currency, true)})
                  </span>
                  <span className={`font-mono tabular-nums font-medium ${theme.textPrimary}`}>
                    {formatCurrency(summary.overtimePay, profile.currency)}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1">
                  <span className={theme.textSecondary}>Night / Outstation Hold Allowances</span>
                  <span className={`font-mono tabular-nums font-medium ${theme.textPrimary}`}>
                    {formatCurrency(summary.totalNightAllowance, profile.currency)}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1">
                  <span className={theme.textSecondary}>Event / Wedding / Extra Allowances</span>
                  <span className={`font-mono tabular-nums font-medium ${theme.textPrimary}`}>
                    {formatCurrency(summary.totalExtraAllowance, profile.currency)}
                  </span>
                </div>

                <div className={`pt-2 border-t ${theme.border} space-y-2`}>
                  <div className="flex items-center justify-between">
                    <span className={theme.textSecondary}>
                      Fuel Costs
                      {summary.totalFuelLiters > 0 && (
                        <span className={`text-xs ml-1.5 font-mono tabular-nums ${theme.textMuted}`}>
                          ({summary.totalFuelLiters.toFixed(1)} L)
                        </span>
                      )}
                    </span>
                    <span className={`font-mono tabular-nums ${theme.textPrimary}`}>
                      {formatCurrency(summary.totalFuelCost, profile.currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className={theme.textSecondary}>Toll Charges</span>
                    <span className={`font-mono tabular-nums ${theme.textPrimary}`}>
                      {formatCurrency(summary.totalTolls, profile.currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className={theme.textSecondary}>Parking Charges</span>
                    <span className={`font-mono tabular-nums ${theme.textPrimary}`}>
                      {formatCurrency(summary.totalParking, profile.currency)}
                    </span>
                  </div>
                </div>

                <div className={`flex items-center justify-between pt-3 border-t ${theme.border} font-medium`}>
                  <span className={theme.textPrimary}>Gross Payable</span>
                  <span className={`font-mono tabular-nums ${theme.textPrimary}`}>
                    {formatCurrency(summary.grossPayable, profile.currency)}
                  </span>
                </div>

                <div className={`flex items-center justify-between ${theme.negativeText}`}>
                  <span>Less: Advances Received</span>
                  <span className="font-mono tabular-nums font-medium">
                    - {formatCurrency(summary.totalAdvance, profile.currency)}
                  </span>
                </div>

                <div className={`flex items-center justify-between pt-3 border-t ${theme.border} text-base font-bold`}>
                  <span className={theme.textPrimary}>Net Settlement</span>
                  <span
                    className={`font-mono tabular-nums ${
                      summary.netSettlement >= 0 ? theme.positiveText : theme.negativeText
                    }`}
                  >
                    {formatCurrency(summary.netSettlement, profile.currency)}
                  </span>
                </div>
              </div>

              {/* Daily KM Chart */}
              <div className={`pt-4 border-t ${theme.border} space-y-3`}>
                <div className="flex items-center justify-between">
                  <h3 className={`text-sm font-semibold ${theme.textPrimary}`}>
                    Daily Distance (KM)
                  </h3>
                  <span className={`text-xs font-mono tabular-nums ${theme.textMuted}`}>
                    Avg {summary.avgKmPerDay.toFixed(1)} km/drive day
                  </span>
                </div>
                <div className="flex items-end gap-1.5 h-28 pt-2">
                  {dailyChartData.map((d) => {
                    const pct = d.km > 0 ? Math.max(10, Math.round((d.km / maxKm) * 100)) : 4;
                    return (
                      <div
                        key={d.date}
                        className="flex-1 min-w-[12px] h-full flex flex-col justify-end items-center"
                        title={`${d.date}: ${d.km} km`}
                      >
                        <div
                          style={{ height: `${pct}%` }}
                          className={`w-full max-w-[26px] ${
                            d.km > 0 ? theme.chartBar : theme.surfaceAlt
                          } rounded-t transition-all`}
                        />
                        <span className={`mt-1.5 text-[10px] font-mono tabular-nums ${theme.textMuted}`}>
                          {d.date.slice(8)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Column: Expense Split, Fleet Telemetry & Car-wise Summary */}
            <div className="lg:col-span-5 space-y-4 sm:space-y-6">
              <div
                className={`${theme.surface} border ${theme.border} ${theme.cardRadius} p-5 space-y-4`}
              >
                <div className="flex items-center justify-between">
                  <h3 className={`text-sm font-semibold ${theme.textPrimary}`}>Expense Split</h3>
                  <span className={`text-xs font-mono tabular-nums ${theme.textMuted}`}>
                    {formatCurrency(summary.totalExpenses, profile.currency, true)}
                  </span>
                </div>

                <div className={`h-2.5 w-full ${theme.surfaceAlt} rounded-full overflow-hidden flex`}>
                  {fuelPct > 0 && (
                    <div style={{ width: `${fuelPct}%` }} className={`${theme.chartBar} h-full`} />
                  )}
                  {tollsPct > 0 && (
                    <div style={{ width: `${tollsPct}%` }} className="bg-sky-500 h-full" />
                  )}
                  {parkingPct > 0 && (
                    <div style={{ width: `${parkingPct}%` }} className="bg-amber-500 h-full" />
                  )}
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className={theme.textSecondary}>Fuel ({fuelPct}%)</span>
                    <span className={`font-mono tabular-nums ${theme.textPrimary}`}>
                      {formatCurrency(summary.totalFuelCost, profile.currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className={theme.textSecondary}>Tolls ({tollsPct}%)</span>
                    <span className={`font-mono tabular-nums ${theme.textPrimary}`}>
                      {formatCurrency(summary.totalTolls, profile.currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className={theme.textSecondary}>Parking ({parkingPct}%)</span>
                    <span className={`font-mono tabular-nums ${theme.textPrimary}`}>
                      {formatCurrency(summary.totalParking, profile.currency)}
                    </span>
                  </div>
                </div>
              </div>

              <div
                className={`${theme.surface} border ${theme.border} ${theme.cardRadius} p-5 space-y-4`}
              >
                <h3 className={`text-sm font-semibold ${theme.textPrimary}`}>Fleet Metrics</h3>
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <div className={theme.textMuted}>Total Duty</div>
                    <div className={`mt-1 text-base font-bold font-mono tabular-nums ${theme.textPrimary}`}>
                      {formatHours(summary.totalDutyHours)}
                    </div>
                  </div>
                  <div>
                    <div className={theme.textMuted}>Regular / OT</div>
                    <div className={`mt-1 text-base font-bold font-mono tabular-nums ${theme.textPrimary}`}>
                      {summary.regularHours.toFixed(1)}h / {summary.totalOvertimeHours.toFixed(1)}h
                    </div>
                  </div>
                  <div>
                    <div className={theme.textMuted}>Fuel Mileage</div>
                    <div className={`mt-1 text-base font-bold font-mono tabular-nums ${theme.textPrimary}`}>
                      {summary.avgMileageKmPerL !== null
                        ? `${summary.avgMileageKmPerL.toFixed(1)} km/L`
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className={theme.textMuted}>Cost per KM</div>
                    <div className={`mt-1 text-base font-bold font-mono tabular-nums ${theme.textPrimary}`}>
                      {summary.costPerKm !== null
                        ? `${formatCurrency(summary.costPerKm, profile.currency)}/km`
                        : '—'}
                    </div>
                  </div>
                </div>
              </div>

              {summary.byVehicle.length > 0 && (
                <div
                  className={`${theme.surface} border ${theme.border} ${theme.cardRadius} p-5 space-y-3`}
                >
                  <h3 className={`text-sm font-semibold ${theme.textPrimary}`}>
                    Car-wise Summary ({summary.byVehicle.length})
                  </h3>
                  <div className={`divide-y ${theme.divider} text-xs`}>
                    {summary.byVehicle.map((car) => (
                      <div key={car.vehicleNumber} className="py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className={`font-mono font-semibold ${theme.textPrimary}`}>
                            {car.vehicleNumber}
                          </span>
                          <span className={`mx-1.5 ${theme.textMuted}`}>·</span>
                          <span className={theme.textMuted}>
                            {car.count} {car.count === 1 ? 'day' : 'days'}
                          </span>
                        </div>
                        <div className="text-right font-mono tabular-nums shrink-0">
                          <span className={`font-medium ${theme.textPrimary}`}>
                            {car.totalKm.toLocaleString('en-IN')} km
                          </span>
                          <span className={`mx-1.5 ${theme.textMuted}`}>·</span>
                          <span className={theme.textSecondary}>
                            {formatCurrency(car.totalExpense, profile.currency, true)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
