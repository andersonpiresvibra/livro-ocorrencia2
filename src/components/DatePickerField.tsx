import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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

function formatBrDateMask(raw: string): string {
  const isoMatch = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function parseValidBrDate(
  masked: string,
  min?: string
): { iso: string; year: number; month: number } | null {
  const digits = masked.replace(/\D/g, '');
  if (digits.length !== 8) return null;

  const day = Number(digits.slice(0, 2));
  const month = Number(digits.slice(2, 4));
  const year = Number(digits.slice(4, 8));

  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const candidate = new Date(year, month - 1, day);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return null;
  }

  const iso = toIsoDate(year, month - 1, day);
  if (min && iso < min) {
    return null;
  }

  return { iso, year, month: month - 1 };
}

interface DatePickerFieldProps {
  value: string;
  onChange: (isoDate: string) => void;
  min?: string;
  placeholder?: string;
  ariaLabel: string;
  buttonAriaLabel: string;
  compact?: boolean;
}

export const DatePickerField: React.FC<DatePickerFieldProps> = ({
  value,
  onChange,
  min,
  placeholder = 'dd/mm/aaaa',
  ariaLabel,
  buttonAriaLabel,
  compact = false,
}) => {
  const todayIso = useMemo(() => getTodayISO(), []);
  const initialRef = parseIsoParts(value) ?? parseIsoParts(min) ?? parseIsoParts(todayIso)!;
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(initialRef.year);
  const [viewMonth, setViewMonth] = useState(initialRef.month);
  const [textValue, setTextValue] = useState(() => (value ? formatDateBR(value) : ''));
  const [invalidText, setInvalidText] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });

  useEffect(() => {
    setTextValue(value ? formatDateBR(value) : '');
    setInvalidText(false);
  }, [value]);

  const updatePosition = useCallback(() => {
    const anchor = containerRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const popoverW = popoverRef.current?.offsetWidth || 256;
    const popoverH = popoverRef.current?.offsetHeight || 320;
    const gap = 6;

    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;

    let top = rect.bottom + gap;
    if (spaceBelow < popoverH + gap && spaceAbove > spaceBelow) {
      top = Math.max(8, rect.top - popoverH - gap);
    } else if (top + popoverH > window.innerHeight - 8) {
      top = Math.max(8, window.innerHeight - popoverH - 8);
    }

    const left = Math.min(Math.max(8, rect.left), window.innerWidth - popoverW - 8);
    setPopoverPos({ top, left });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, viewYear, viewMonth, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        containerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, updatePosition]);

  const togglePicker = () => {
    const target = parseIsoParts(value) ?? parseIsoParts(min) ?? parseIsoParts(todayIso)!;
    setViewYear(target.year);
    setViewMonth(target.month);
    setOpen((prev) => !prev);
  };

  const openPickerOnly = () => {
    const target = parseIsoParts(value) ?? parseIsoParts(min) ?? parseIsoParts(todayIso)!;
    setViewYear(target.year);
    setViewMonth(target.month);
    setOpen(true);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const masked = formatBrDateMask(e.target.value);
    setTextValue(masked);

    const digits = masked.replace(/\D/g, '');
    if (digits.length === 0) {
      setInvalidText(false);
      if (value) onChange('');
      return;
    }

    if (digits.length === 8) {
      const parsed = parseValidBrDate(masked, min);
      if (parsed) {
        setInvalidText(false);
        setViewYear(parsed.year);
        setViewMonth(parsed.month);
        onChange(parsed.iso);
      } else {
        setInvalidText(true);
      }
    } else {
      setInvalidText(false);
    }
  };

  const handleInputBlur = () => {
    const digits = textValue.replace(/\D/g, '');
    if (digits.length === 0) {
      setInvalidText(false);
      if (value) onChange('');
      return;
    }

    const parsed = parseValidBrDate(textValue, min);
    if (!parsed) {
      setTextValue(value ? formatDateBR(value) : '');
      setInvalidText(false);
    }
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
    <div
      ref={containerRef}
      className={`relative inline-flex items-center ${
        compact ? 'w-full' : 'w-full sm:w-36'
      }`}
    >
      <input
        type="text"
        inputMode="numeric"
        maxLength={10}
        value={textValue}
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-invalid={invalidText || undefined}
        onChange={handleInputChange}
        onBlur={handleInputBlur}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            openPickerOnly();
          } else if (e.key === 'Escape' && open) {
            e.preventDefault();
            setOpen(false);
          } else if (e.key === 'Enter' && (open || invalidText)) {
            e.preventDefault();
            if (open) setOpen(false);
          }
        }}
        className={`w-full bg-white border rounded-lg hover:border-emerald-500 focus:outline-none focus:ring-2 transition ${
          compact ? 'pl-2.5 pr-7 py-1.5 text-xs' : 'pl-3 pr-8 py-2 text-sm'
        } ${
          invalidText
            ? 'border-red-400 focus:ring-red-500 text-red-700 font-medium'
            : textValue
              ? 'border-slate-300 focus:ring-emerald-600 font-medium text-slate-800'
              : 'border-slate-300 focus:ring-emerald-600 text-slate-400'
        }`}
      />
      <button
        type="button"
        onClick={togglePicker}
        aria-label={buttonAriaLabel}
        aria-expanded={open}
        className={`absolute top-1/2 -translate-y-1/2 p-0.5 rounded text-emerald-700 hover:text-emerald-900 cursor-pointer transition ${
          compact ? 'right-1.5' : 'right-2'
        }`}
      >
        <Calendar className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={ariaLabel}
            style={{ top: popoverPos.top, left: popoverPos.left }}
            className="fixed z-[60] w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-xl"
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
                    setTextValue(formatDateBR(cell.iso));
                    setInvalidText(false);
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
                setTextValue(formatDateBR(todayIso));
                setInvalidText(false);
                onChange(todayIso);
                setOpen(false);
              }}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 disabled:text-slate-300 disabled:cursor-not-allowed cursor-pointer transition"
            >
              Hoje
            </button>
            {(value || textValue) && (
              <button
                type="button"
                onClick={() => {
                  setTextValue('');
                  setInvalidText(false);
                  onChange('');
                  setOpen(false);
                }}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer transition"
              >
                Limpar
              </button>
            )}
          </div>
          </div>,
          document.body
        )}
    </div>
  );
};
