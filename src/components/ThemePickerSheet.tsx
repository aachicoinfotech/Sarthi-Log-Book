import React from 'react';
import { Check, X } from 'lucide-react';
import { UI_THEMES, type UiThemeConfig, type UiThemeId } from '../config/uiThemes';

interface ThemePickerSheetProps {
  isOpen: boolean;
  activeTheme: UiThemeConfig;
  onSelectTheme: (id: UiThemeId) => void;
  onClose: () => void;
}

export const ThemePickerSheet: React.FC<ThemePickerSheetProps> = ({
  isOpen,
  activeTheme,
  onSelectTheme,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="theme-picker-title"
    >
      <div
        className={`w-full sm:max-w-2xl ${activeTheme.surface} ${activeTheme.border} border rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[88vh] flex flex-col`}
      >
        {/* Mobile Drag Handle */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-400/40" />
        </div>

        <div
          className={`px-5 py-3.5 flex items-center justify-between border-b ${activeTheme.border}`}
        >
          <div>
            <h2
              id="theme-picker-title"
              className={`text-base font-semibold ${activeTheme.textPrimary}`}
            >
              Choose Mobile UI Style (10 Options)
            </h2>
            <p className={`text-xs mt-0.5 ${activeTheme.textMuted}`}>
              Tap any theme to switch the entire app look instantly
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close UI style picker"
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl ${activeTheme.textMuted} hover:opacity-80`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3 pb-safe">
          {UI_THEMES.map((item) => {
            const isSelected = item.id === activeTheme.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTheme(item.id);
                }}
                className={`min-h-[76px] p-3.5 text-left rounded-2xl border transition-all active:scale-[0.98] flex items-center gap-3.5 ${
                  isSelected
                    ? `${activeTheme.accentSoftBg} border-2 border-current ${activeTheme.accentText}`
                    : `${activeTheme.surfaceAlt} ${activeTheme.border} hover:opacity-90`
                }`}
              >
                {/* Live Mini Phone Card Swatch */}
                <div
                  style={{ backgroundColor: item.previewBg }}
                  className="w-12 h-14 rounded-xl border border-black/15 p-1.5 flex flex-col justify-between shrink-0 shadow-inner"
                >
                  <div
                    style={{ backgroundColor: item.previewCard }}
                    className="w-full h-5 rounded-md border border-black/10 flex items-center px-1"
                  >
                    <div
                      style={{ backgroundColor: item.previewAccent }}
                      className="w-2.5 h-1.5 rounded-sm"
                    />
                  </div>
                  <div
                    style={{ backgroundColor: item.previewAccent }}
                    className="w-full h-3 rounded-md"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-sm font-semibold truncate ${
                        isSelected ? activeTheme.accentText : activeTheme.textPrimary
                      }`}
                    >
                      {item.name}
                    </span>
                    {isSelected && <Check className="w-4 h-4 shrink-0" />}
                  </div>
                  <p className={`text-xs mt-0.5 line-clamp-2 ${activeTheme.textMuted}`}>
                    {item.tagline}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <div className={`p-4 border-t ${activeTheme.border} pb-safe`}>
          <button
            type="button"
            onClick={onClose}
            className={`w-full h-12 rounded-xl font-medium text-sm ${activeTheme.accentBg} ${activeTheme.accentHover} ${activeTheme.accentTextOnBg} transition-colors active:scale-[0.98]`}
          >
            Done — Use {activeTheme.name.replace(/^\d+\.\s*/, '')}
          </button>
        </div>
      </div>
    </div>
  );
};
