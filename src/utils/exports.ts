import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { CurrencyCode, DriverProfile, LogEntry, MonthlySummary } from '../types/logbook';
import { formatMonthLabel, getEntryAllowances, getEntryExpenses, round2 } from './calculations';

function formatPdfMoney(amount: number, currency: CurrencyCode): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);

  switch (currency) {
    case 'INR':
      return `Rs. ${formatted}`;
    case 'USD':
      return `$${formatted}`;
    case 'AED':
      return `AED ${formatted}`;
    case 'EUR':
      return `EUR ${formatted}`;
    case 'GBP':
      return `GBP ${formatted}`;
    default:
      return formatted;
  }
}

export function exportToExcel(
  entries: LogEntry[],
  summary: MonthlySummary,
  profile: DriverProfile,
  monthKey: string
): void {
  const sorted = [...entries].sort(
    (a, b) => a.date.localeCompare(b.date) || a.timeIn.localeCompare(b.timeIn)
  );

  const dailyRows = sorted.map((entry) => {
    const tripExpenses = getEntryExpenses(entry);
    const allowances = getEntryAllowances(entry);
    return {
      Date: entry.date,
      'Car Number': entry.vehicleNumber || profile.vehicleNumber || '-',
      'Duty / Status': entry.tripType,
      'Route / Client': entry.route || '-',
      'Time In': entry.timeIn,
      'Time Out': entry.timeOut,
      'Duty Hrs': round2(entry.dutyHours),
      'Overtime Hrs': round2(entry.overtimeHours),
      'Start KM': entry.startKm,
      'End KM': entry.endKm,
      'Total KM': round2(entry.totalKm),
      [`Fuel (${profile.currency})`]: round2(entry.fuelCost),
      'Fuel (L)': round2(entry.fuelLiters),
      [`Tolls (${profile.currency})`]: round2(entry.tolls),
      [`Parking (${profile.currency})`]: round2(entry.parkingCharges),
      [`Night Allowance (${profile.currency})`]: round2(entry.nightAllowance || 0),
      [`Event/Extra Allowance (${profile.currency})`]: round2(entry.extraAllowance || 0),
      [`Total Expenses (${profile.currency})`]: tripExpenses,
      [`Advance (${profile.currency})`]: round2(entry.advance),
      [`Net Day Balance (${profile.currency})`]: round2(
        tripExpenses + allowances - entry.advance
      ),
      Notes: entry.notes || '',
    };
  });

  // Totals row
  dailyRows.push({
    Date: 'TOTAL',
    'Car Number': `${summary.byVehicle.length} car(s)`,
    'Duty / Status': 'Local',
    'Route / Client': `${summary.entryCount} entries`,
    'Time In': '',
    'Time Out': '',
    'Duty Hrs': summary.totalDutyHours,
    'Overtime Hrs': summary.totalOvertimeHours,
    'Start KM': summary.odometerStart ?? 0,
    'End KM': summary.odometerEnd ?? 0,
    'Total KM': summary.totalKm,
    [`Fuel (${profile.currency})`]: summary.totalFuelCost,
    'Fuel (L)': summary.totalFuelLiters,
    [`Tolls (${profile.currency})`]: summary.totalTolls,
    [`Parking (${profile.currency})`]: summary.totalParking,
    [`Night Allowance (${profile.currency})`]: summary.totalNightAllowance,
    [`Event/Extra Allowance (${profile.currency})`]: summary.totalExtraAllowance,
    [`Total Expenses (${profile.currency})`]: summary.totalExpenses,
    [`Advance (${profile.currency})`]: summary.totalAdvance,
    [`Net Day Balance (${profile.currency})`]: round2(
      summary.totalExpenses + summary.totalAllowances - summary.totalAdvance
    ),
    Notes: '',
  } as (typeof dailyRows)[number]);

  const summaryRows = [
    { Metric: 'Report Period', Value: formatMonthLabel(monthKey) },
    { Metric: 'Driver Name', Value: profile.driverName || 'Driver' },
    { Metric: 'Default Vehicle Number', Value: profile.vehicleNumber || '-' },
    { Metric: 'Total Logged Days', Value: summary.entryCount },
    { Metric: 'Working Shifts (incl. Event/Wedding)', Value: summary.workingDays },
    { Metric: 'Event / Wedding Days', Value: summary.eventDays },
    { Metric: 'Outstation Hold Days', Value: summary.holdDays },
    { Metric: 'Standby / No Work Days', Value: summary.standbyDays },
    { Metric: 'Leave / Off Days', Value: summary.leaveDays },
    { Metric: 'Total Duty Hours', Value: summary.totalDutyHours },
    { Metric: 'Overtime Hours', Value: summary.totalOvertimeHours },
    {
      Metric: `Overtime Earnings (${profile.currency})`,
      Value: summary.overtimePay,
    },
    {
      Metric: `Night / Hold Allowances (${profile.currency})`,
      Value: summary.totalNightAllowance,
    },
    {
      Metric: `Event / Extra Allowances (${profile.currency})`,
      Value: summary.totalExtraAllowance,
    },
    {
      Metric: `Monthly Base Salary (${profile.currency})`,
      Value: summary.baseSalary,
    },
    { Metric: 'Total Distance Driven (KM)', Value: summary.totalKm },
    {
      Metric: 'Average Fuel Efficiency (KM/L)',
      Value: summary.avgMileageKmPerL ?? '-',
    },
    { Metric: `Fuel Cost (${profile.currency})`, Value: summary.totalFuelCost },
    { Metric: `Tolls (${profile.currency})`, Value: summary.totalTolls },
    { Metric: `Parking Charges (${profile.currency})`, Value: summary.totalParking },
    {
      Metric: `Total Trip Expenses (${profile.currency})`,
      Value: summary.totalExpenses,
    },
    {
      Metric: `Gross Payable (Salary + OT + Allowances + Expenses) (${profile.currency})`,
      Value: summary.grossPayable,
    },
    {
      Metric: `Less: Total Advance Received (${profile.currency})`,
      Value: summary.totalAdvance,
    },
    {
      Metric: `Net Settlement Balance (${profile.currency})`,
      Value: summary.netSettlement,
    },
  ];

  const wb = XLSX.utils.book_new();
  const wsDaily = XLSX.utils.json_to_sheet(dailyRows);
  wsDaily['!cols'] = [
    { wch: 12 },
    { wch: 16 },
    { wch: 17 },
    { wch: 24 },
    { wch: 9 },
    { wch: 9 },
    { wch: 10 },
    { wch: 12 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 12 },
    { wch: 9 },
    { wch: 11 },
    { wch: 12 },
    { wch: 15 },
    { wch: 17 },
    { wch: 15 },
    { wch: 12 },
    { wch: 16 },
    { wch: 26 },
  ];

  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 48 }, { wch: 24 }];

  XLSX.utils.book_append_sheet(wb, wsDaily, 'Daily Logbook');
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Monthly Settlement');

  const safeVehicle = (profile.vehicleNumber || 'Logbook').replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(wb, `DriveLedger_${safeVehicle}_${monthKey}.xlsx`);
}

export function exportToPdf(
  entries: LogEntry[],
  summary: MonthlySummary,
  profile: DriverProfile,
  monthKey: string
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const sorted = [...entries].sort(
    (a, b) => a.date.localeCompare(b.date) || a.timeIn.localeCompare(b.timeIn)
  );
  const cur = profile.currency;

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text('DRIVER DUTY, ALLOWANCE & EXPENSE LOGBOOK', 14, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Period: ${formatMonthLabel(monthKey)}   |   Driver: ${profile.driverName || 'Driver'}   |   Work: ${summary.workingDays}d  Hold: ${summary.holdDays}d  Event: ${summary.eventDays}d  Standby: ${summary.standbyDays}d  Leave: ${summary.leaveDays}d`,
    14,
    20.5
  );
  doc.text(`Generated: ${new Date().toLocaleDateString('en-GB')}`, 283, 14, { align: 'right' });

  // Summary strip
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 24, 269, 20, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('TOTAL KM', 18, 30.5);
  doc.text('DUTY / OT', 54, 30.5);
  doc.text('EXPENSES (F+T+P)', 92, 30.5);
  doc.text('NIGHT + EVENT ALLOW.', 136, 30.5);
  doc.text('OT + BASE PAY', 182, 30.5);
  doc.text('ADVANCE', 218, 30.5);
  doc.text('NET SETTLEMENT', 248, 30.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`${summary.totalKm.toLocaleString('en-IN')} km`, 18, 38);
  doc.text(`${summary.totalDutyHours.toFixed(1)}h / ${summary.totalOvertimeHours.toFixed(1)}h`, 54, 38);
  doc.text(formatPdfMoney(summary.totalExpenses, cur), 92, 38);
  doc.text(formatPdfMoney(summary.totalAllowances, cur), 136, 38);
  doc.text(formatPdfMoney(summary.overtimePay + summary.baseSalary, cur), 182, 38);
  doc.text(formatPdfMoney(summary.totalAdvance, cur), 218, 38);

  if (summary.netSettlement >= 0) {
    doc.setTextColor(22, 163, 74);
  } else {
    doc.setTextColor(220, 38, 38);
  }
  doc.text(formatPdfMoney(summary.netSettlement, cur), 248, 38);

  const tableRows = sorted.map((e) => {
    const exp = getEntryExpenses(e);
    const allow = getEntryAllowances(e);
    return [
      e.date,
      e.vehicleNumber || '-',
      e.tripType,
      e.route || '-',
      `${e.timeIn}-${e.timeOut}`,
      `${e.dutyHours.toFixed(1)}h`,
      e.overtimeHours > 0 ? `${e.overtimeHours.toFixed(1)}h` : '-',
      e.totalKm > 0 ? `${e.startKm}-${e.endKm}` : '-',
      `${e.totalKm}`,
      e.fuelCost.toFixed(0),
      e.tolls.toFixed(0),
      e.parkingCharges.toFixed(0),
      allow > 0 ? allow.toFixed(0) : '-',
      exp.toFixed(0),
      e.advance.toFixed(0),
      e.notes || '-',
    ];
  });

  autoTable(doc, {
    startY: 48,
    head: [
      [
        'Date',
        'Car No.',
        'Status',
        'Route',
        'In-Out',
        'Duty',
        'OT',
        'Odometer',
        'KM',
        'Fuel',
        'Tolls',
        'Park',
        'Allow.',
        'Exp.',
        'Adv.',
        'Notes',
      ],
    ],
    body: tableRows,
    foot: [
      [
        'TOTAL',
        `${summary.byVehicle.length} car(s)`,
        `${summary.entryCount}d`,
        '',
        '',
        `${summary.totalDutyHours.toFixed(1)}h`,
        `${summary.totalOvertimeHours.toFixed(1)}h`,
        '',
        `${summary.totalKm}`,
        summary.totalFuelCost.toFixed(0),
        summary.totalTolls.toFixed(0),
        summary.totalParking.toFixed(0),
        summary.totalAllowances.toFixed(0),
        summary.totalExpenses.toFixed(0),
        summary.totalAdvance.toFixed(0),
        `Net: ${formatPdfMoney(summary.netSettlement, cur)}`,
      ],
    ],
    styles: {
      fontSize: 7,
      cellPadding: 1.8,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
    },
    columnStyles: {
      5: { halign: 'right' },
      6: { halign: 'right' },
      8: { halign: 'right' },
      9: { halign: 'right' },
      10: { halign: 'right' },
      11: { halign: 'right' },
      12: { halign: 'right' },
      13: { halign: 'right' },
      14: { halign: 'right' },
    },
    margin: { left: 14, right: 14 },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 170;
  const sigY = Math.min(finalY + 16, 192);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.line(14, sigY, 74, sigY);
  doc.text('Driver Signature', 14, sigY + 4.5);

  doc.line(223, sigY, 283, sigY);
  doc.text('Fleet Manager / Authorized Signatory', 223, sigY + 4.5);

  const safeVehicle = (profile.vehicleNumber || 'Logbook').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`DriveLedger_${safeVehicle}_${monthKey}.pdf`);
}

export function exportToCsv(entries: LogEntry[], monthKey: string): void {
  const sorted = [...entries].sort(
    (a, b) => a.date.localeCompare(b.date) || a.timeIn.localeCompare(b.timeIn)
  );
  const headers = [
    'Date',
    'Car Number',
    'Duty / Status',
    'Route',
    'Time In',
    'Time Out',
    'Duty Hours',
    'Overtime Hours',
    'Start KM',
    'End KM',
    'Total KM',
    'Fuel Cost',
    'Fuel Liters',
    'Tolls',
    'Parking Charges',
    'Night Allowance',
    'Event / Extra Allowance',
    'Total Expenses',
    'Advance',
    'Notes',
  ];

  const escapeCsv = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.join(','),
    ...sorted.map((e) =>
      [
        e.date,
        e.vehicleNumber || '',
        e.tripType,
        e.route,
        e.timeIn,
        e.timeOut,
        e.dutyHours,
        e.overtimeHours,
        e.startKm,
        e.endKm,
        e.totalKm,
        e.fuelCost,
        e.fuelLiters,
        e.tolls,
        e.parkingCharges,
        e.nightAllowance || 0,
        e.extraAllowance || 0,
        getEntryExpenses(e),
        e.advance,
        e.notes,
      ]
        .map(escapeCsv)
        .join(',')
    ),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `DriveLedger_${monthKey}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportToJsonBackup(entries: LogEntry[], profile: DriverProfile): void {
  const payload = {
    exportedAt: new Date().toISOString(),
    profile,
    entries,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `DriveLedger_Backup_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
