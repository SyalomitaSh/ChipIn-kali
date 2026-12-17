import { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  FontFamilies,
  Radius,
  ThemeColors,
} from '@/constants/theme';

const WEEKDAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function padTwo(value: number): string {
  return value < 10 ? `0${value}` : `${value}`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${padTwo(now.getMonth() + 1)}-${padTwo(now.getDate())}`;
}

export function parseIsoDate(isoDate: string): {
  year: number;
  month: number;
  day: number;
} | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const check = new Date(year, month, day);

  if (
    check.getFullYear() !== year ||
    check.getMonth() !== month ||
    check.getDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

export function formatDisplayDate(isoDate: string): string {
  const parsed = parseIsoDate(isoDate);
  if (!parsed) return isoDate;
  return `${parsed.day} ${SHORT_MONTH_NAMES[parsed.month]} ${parsed.year}`;
}

type DatePickerModalProps = {
  visible: boolean;
  title: string;
  value: string | null;
  minDate?: string | null;
  maxDate?: string | null;
  onSelect: (isoDate: string) => void;
  onClear?: () => void;
  onClose: () => void;
};

export default function DatePickerModal({
  visible,
  title,
  value,
  minDate,
  maxDate,
  onSelect,
  onClear,
  onClose,
}: DatePickerModalProps) {
  const insets = useSafeAreaInsets();
  const todayIso = useMemo(() => getTodayIsoDate(), []);

  const initialAnchor = useMemo(() => {
    const target = value || minDate || todayIso;
    const parsed = parseIsoDate(target);
    if (parsed) {
      return { year: parsed.year, month: parsed.month };
    }
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  }, [value, minDate, todayIso]);

  const [viewYear, setViewYear] = useState(initialAnchor.year);
  const [viewMonth, setViewMonth] = useState(initialAnchor.month);

  useEffect(() => {
    if (visible) {
      setViewYear(initialAnchor.year);
      setViewMonth(initialAnchor.month);
    }
  }, [visible, initialAnchor.year, initialAnchor.month]);

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ key: string; day: number | null; iso: string | null }> = [];

    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push({ key: `empty-start-${i}`, day: null, iso: null });
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = `${viewYear}-${padTwo(viewMonth + 1)}-${padTwo(day)}`;
      cells.push({ key: iso, day, iso });
    }

    while (cells.length % 7 !== 0) {
      cells.push({
        key: `empty-end-${cells.length}`,
        day: null,
        iso: null,
      });
    }

    return cells;
  }, [viewYear, viewMonth]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((prev) => prev - 1);
    } else {
      setViewMonth((prev) => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((prev) => prev + 1);
    } else {
      setViewMonth((prev) => prev + 1);
    }
  };

  const isDateDisabled = (iso: string) => {
    if (minDate && iso < minDate) return true;
    if (maxDate && iso > maxDate) return true;
    return false;
  };

  const isTodaySelectable = !isDateDisabled(todayIso);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />

        <View
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom, 16) + 8 },
          ]}
        >
          {/* Header */}
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{title}</Text>

            <Pressable
              onPress={onClose}
              style={styles.closeButton}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Close date picker"
            >
              <Ionicons
                name="close"
                size={20}
                color={ThemeColors.textSecondary}
              />
            </Pressable>
          </View>

          {/* Month Selector */}
          <View style={styles.monthBar}>
            <Pressable
              onPress={handlePrevMonth}
              style={({ pressed }) => [
                styles.navButton,
                pressed && styles.navButtonPressed,
              ]}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Previous month"
            >
              <Ionicons
                name="chevron-back"
                size={18}
                color={ThemeColors.textPrimary}
              />
            </Pressable>

            <Text style={styles.monthLabel}>
              {MONTH_NAMES[viewMonth]} {viewYear}
            </Text>

            <Pressable
              onPress={handleNextMonth}
              style={({ pressed }) => [
                styles.navButton,
                pressed && styles.navButtonPressed,
              ]}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Next month"
            >
              <Ionicons
                name="chevron-forward"
                size={18}
                color={ThemeColors.textPrimary}
              />
            </Pressable>
          </View>

          {/* Weekday Headers */}
          <View style={styles.weekRow}>
            {WEEKDAY_LABELS.map((label) => (
              <View key={label} style={styles.weekCell}>
                <Text style={styles.weekLabel}>{label}</Text>
              </View>
            ))}
          </View>

          {/* Days Grid */}
          <View style={styles.daysGrid}>
            {calendarCells.map((cell) => {
              if (!cell.day || !cell.iso) {
                return <View key={cell.key} style={styles.dayCell} />;
              }

              const disabled = isDateDisabled(cell.iso);
              const selected = value === cell.iso;
              const isToday = todayIso === cell.iso;

              return (
                <View key={cell.key} style={styles.dayCell}>
                  <Pressable
                    disabled={disabled}
                    onPress={() => {
                      onSelect(cell.iso!);
                      onClose();
                    }}
                    style={({ pressed }) => [
                      styles.dayButton,
                      isToday && !selected && styles.todayButton,
                      selected && styles.selectedDayButton,
                      pressed && !disabled && !selected && styles.dayButtonPressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        isToday && !selected && styles.todayText,
                        selected && styles.selectedDayText,
                        disabled && styles.disabledDayText,
                      ]}
                    >
                      {cell.day}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>

          {/* Footer Actions */}
          <View style={styles.footer}>
            {onClear && value ? (
              <Pressable
                onPress={() => {
                  onClear();
                  onClose();
                }}
                style={styles.footerTextButton}
                hitSlop={8}
              >
                <Text style={styles.clearText}>Clear date</Text>
              </Pressable>
            ) : (
              <View />
            )}

            {isTodaySelectable && (
              <Pressable
                onPress={() => {
                  onSelect(todayIso);
                  onClose();
                }}
                style={styles.todayChip}
              >
                <Text style={styles.todayChipText}>Select Today</Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(23, 45, 66, 0.45)',
  },
  sheet: {
    backgroundColor: ThemeColors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 18,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sheetTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 16,
    color: ThemeColors.textPrimary,
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: ThemeColors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  navButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: ThemeColors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navButtonPressed: {
    opacity: 0.7,
  },
  monthLabel: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 15,
    color: ThemeColors.textPrimary,
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekCell: {
    width: '14.2857%',
    alignItems: 'center',
    paddingVertical: 4,
  },
  weekLabel: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 12,
    color: ThemeColors.textMuted,
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.2857%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 3,
  },
  dayButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayButtonPressed: {
    backgroundColor: ThemeColors.primarySoft,
  },
  todayButton: {
    borderWidth: 1.5,
    borderColor: ThemeColors.accentTeal,
  },
  selectedDayButton: {
    backgroundColor: ThemeColors.primary,
  },
  dayText: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    color: ThemeColors.textPrimary,
  },
  todayText: {
    color: ThemeColors.accentTeal,
    fontFamily: FontFamilies.semiBold,
  },
  selectedDayText: {
    color: ThemeColors.textOnPrimary,
    fontFamily: FontFamilies.semiBold,
  },
  disabledDayText: {
    color: '#C7D3DC',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: ThemeColors.divider,
  },
  footerTextButton: {
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  clearText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
    color: ThemeColors.danger,
  },
  todayChip: {
    backgroundColor: ThemeColors.primarySoft,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.pill,
  },
  todayChipText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 12,
    color: ThemeColors.primary,
  },
});
