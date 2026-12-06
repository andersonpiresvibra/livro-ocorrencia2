import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatDateBR, getTodayISO } from '../utils/formatReport';

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const WEEKDAY_LABELS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

function parseIsoParts(iso?: string): { year: number; month: number; day: number } | null {
  if (!iso) return null;
  const parts = iso.split('T')[0].split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return { year: parts[0], month: parts[1] - 1, day: parts[2] };
}

function toIsoDate(year: number, month: number, day: number): string {
  const mm = String(month + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

interface DatePickerFieldProps {
  value: string;
  onChange: (isoDate: string) => void;
  min?: string;
  placeholder?: string;
  ariaLabel: string;
  buttonAriaLabel: string;
}

export const DatePickerField: React.FC<DatePickerFieldProps> = ({
  value,
  onChange,
  min,
  placeholder = 'dd/mm/aaaa',
  ariaLabel,
  buttonAriaLabel,
}) => {
  const todayIso = useMemo(() => getTodayISO(), []);
  const initialRef = parseIsoParts(value) ?? parseIsoParts(min) ?? parseIsoParts(todayIso)!;
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(initialRef.year);
  const [viewMonth, setViewMonth] = useState(initialRef.month);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const openPicker = () => {
    const target = parseIsoParts(value) ?? parseIsoParts(min) ?? parseIsoParts(todayIso)!;
    setViewYear(target.year);
    setViewMonth(target.month);
    setOpen((prev) => !prev);
  };

  const goToPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goToNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const calendarCells = useMemo(() => {
    const firstDayWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number; iso: string } | null> = [];
    for (let i = 0; i < firstDayWeekday; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push({ day, iso: toIsoDate(viewYear, viewMonth, day) });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const canSelectToday = !min || todayIso >= min;

  return (
    <div ref={containerRef} className="relative inline-flex items-center w-full sm:w-36">
      <input
        type="text"
        readOnly
        value={value ? formatDateBR(value) : ''}
        placeholder={placeholder}
        aria-label={ariaLabel}
        onClick={openPicker}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openPicker();
          }
        }}
        className={`w-full pl-3 pr-8 py-2 text-sm bg-white border border-slate-300 rounded-lg hover:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer select-none transition ${
          value ? 'font-medium text-slate-800' : 'text-slate-400'
        }`}
      />
      <button
        type="button"
        onClick={openPicker}
        aria-label={buttonAriaLabel}
        aria-expanded={open}
        className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-emerald-700 hover:text-emerald-900 cursor-pointer transition"
      >
        <Calendar className="w-4 h-4" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={ariaLabel}
          className="absolute left-0 top-full mt-1.5 z-30 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-xl"
        >
          <div className="flex items-center justify-between mb-2.5">
            <button
              type="button"
              onClick={goToPrevMonth}
              aria-label="Mês anterior"
              className="p-1 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-bold text-slate-800">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={goToNextMonth}
              aria-label="Próximo mês"
              className="p-1 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-0.5 mb-1">
            {WEEKDAY_LABELS.map((label, idx) => (
              <div
                key={`${label}-${idx}`}
                className="text-center text-[11px] font-semibold text-slate-400 py-1"
              >
                {label}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5">
            {calendarCells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="h-8" />;
              }
              const isSelected = cell.iso === value;
              const isToday = cell.iso === todayIso;
              const isDisabled = Boolean(min && cell.iso < min);

              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => {
                    onChange(cell.iso);
                    setOpen(false);
                  }}
                  className={`h-8 w-8 mx-auto rounded-lg text-xs transition flex items-center justify-center ${
                    isSelected
                      ? 'bg-emerald-700 text-white font-bold cursor-pointer'
                      : isDisabled
                        ? 'text-slate-300 cursor-not-allowed'
                        : isToday
                          ? 'text-emerald-800 font-semibold ring-1 ring-emerald-500 hover:bg-emerald-50 cursor-pointer'
                          : 'text-slate-700 hover:bg-emerald-50 hover:text-emerald-900 cursor-pointer'
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={!canSelectToday}
              onClick={() => {
                onChange(todayIso);
                setOpen(false);
              }}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 disabled:text-slate-300 disabled:cursor-not-allowed cursor-pointer transition"
            >
              Hoje
            </button>
            {value && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer transition"
              >
                Limpar
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
