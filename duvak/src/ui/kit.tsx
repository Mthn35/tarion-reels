import { useHeaderHeight } from '@react-navigation/elements';
import { useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextProps, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { STATUS_LABEL, type DayStatus } from '../domain/availability';
import { addMonths, fullDay, monthGrid, monthLabel, monthOf, today, WEEKDAYS_SHORT } from '../domain/dates';
import { moneyInput, parseMoney } from '../domain/money';
import type { DayKey, Kurus } from '../domain/types';
import { tapFeedback } from '../platform/haptics';
import { closeConfirm, useFeedback } from './feedback';
import { Calendar, ChevronLeft, ChevronRight, Minus, Plus, Search, X, type LucideIcon } from './icons';
import { FONT, statusColor, useTheme, type Weight } from './theme';

export const PAGE = 720;
export const GAP = 16;

export function T({ s = 16, w = 400, c, center, style, ...rest }: TextProps & { s?: number; w?: Weight; c?: string; center?: boolean }) {
  const t = useTheme();
  return (
    <Text
      maxFontSizeMultiplier={1.4}
      {...rest}
      style={[{ fontFamily: FONT[w], fontSize: s, lineHeight: Math.round(s * (s > 20 ? 1.2 : 1.4)), color: c ?? t.ink }, center && { textAlign: 'center' }, style]}
    />
  );
}

/** Formlar ve ayrıntı sayfaları: ortalanmış sütun, altta sabit eylem çubuğu. */
export function Page({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const header = useHeaderHeight();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.bg }} behavior="padding" keyboardVerticalOffset={header} enabled={Platform.OS !== 'web'}>
      <ScrollView
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[css.page, { gap: 22, paddingTop: 18, paddingBottom: footer ? 24 : insets.bottom + 32 }]}
      >
        {children}
      </ScrollView>
      {footer && (
        <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line, backgroundColor: t.bg, paddingBottom: Math.max(insets.bottom, 12), paddingTop: 12 }}>
          <View style={css.page}>{footer}</View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

export function Section({ title, action, children, gap = 10 }: { title?: string; action?: ReactNode; children: ReactNode; gap?: number }) {
  return (
    <View style={{ gap }}>
      {title && (
        <View style={[css.row, { justifyContent: 'space-between', minHeight: 28 }]}>
          <T s={18} w={600} accessibilityRole="header">{title}</T>
          {action}
        </View>
      )}
      {children}
    </View>
  );
}

type ButtonKind = 'primary' | 'soft' | 'plain' | 'danger';
export function Button({ title, onPress, kind = 'primary', icon: Icon, disabled, small, style }: {
  title: string; onPress: () => void; kind?: ButtonKind; icon?: LucideIcon; disabled?: boolean; small?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const [bg, fg] = { primary: [t.primary, t.onPrimary], soft: [t.primarySoft, t.primary], plain: ['transparent', t.primary], danger: [t.dangerSoft, t.danger] }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={small ? 6 : 0}
      onPress={() => { tapFeedback(); onPress(); }}
      style={({ pressed }) => [css.button, { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.75 : 1 }, small && { minHeight: 38, paddingHorizontal: 14 }, kind === 'plain' && { paddingHorizontal: 6 }, style]}
    >
      {Icon && <Icon size={small ? 17 : 19} color={fg} />}
      <T s={small ? 15 : 16} w={600} c={fg} center numberOfLines={2} style={{ flexShrink: 1 }}>{title}</T>
    </Pressable>
  );
}

export function IconButton({ icon: Icon, label, onPress, color, size = 22 }: { icon: LucideIcon; label: string; onPress: () => void; color?: string; size?: number }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} style={({ pressed }) => [css.icon, { opacity: pressed ? 0.5 : 1 }]}>
      <Icon size={size} color={color ?? t.ink} />
    </Pressable>
  );
}

export function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      onPress={() => { tapFeedback(); onPress(); }}
      hitSlop={{ top: 4, bottom: 4 }}
      style={[css.chip, { backgroundColor: on ? t.primary : t.surface }]}
    >
      <T s={15} w={on ? 600 : 500} c={on ? t.onPrimary : t.ink}>{label}</T>
    </Pressable>
  );
}
export const Wrap = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>;
export function ChipScroll({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -GAP }} contentContainerStyle={{ gap: 8, paddingHorizontal: GAP }} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

export function Segmented<K extends string>({ value, options, onChange }: { value: K; options: readonly (readonly [K, string])[]; onChange: (k: K) => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: t.surface, borderRadius: 12, padding: 3 }}>
      {options.map(([k, label]) => (
        <Pressable
          key={k}
          accessibilityRole="button"
          accessibilityState={{ selected: k === value }}
          onPress={() => { tapFeedback(); onChange(k); }}
          style={[css.segment, k === value && { backgroundColor: t.dark ? t.line : t.bg, boxShadow: '0 1px 3px rgba(34,19,42,0.14)' }]}
        >
          <T s={15} w={k === value ? 600 : 500} c={k === value ? t.ink : t.sub} center numberOfLines={1}>{label}</T>
        </Pressable>
      ))}
    </View>
  );
}

const Label = ({ children }: { children: string }) => {
  const t = useTheme();
  return <T s={14} w={500} c={t.sub}>{children}</T>;
};

export function Field({ label, error, suffix, style, ...input }: TextInputProps & { label: string; error?: string | null; suffix?: string }) {
  const t = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <View style={[{ gap: 5 }, style as StyleProp<ViewStyle>]}>
      <Label>{label}</Label>
      <View style={[css.input, { backgroundColor: t.surface, borderColor: error ? t.danger : focus ? t.primary : t.surface }]}>
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={t.sub}
          maxFontSizeMultiplier={1.4}
          {...input}
          onFocus={(e) => { setFocus(true); input.onFocus?.(e); }}
          onBlur={(e) => { setFocus(false); input.onBlur?.(e); }}
          style={[{ flex: 1, fontFamily: FONT[500], fontSize: 16, color: t.ink, paddingVertical: 12, minWidth: 0 }, input.multiline && { minHeight: 84, textAlignVertical: 'top' }, WEB_INPUT]}
        />
        {suffix && <T s={15} c={t.sub}>{suffix}</T>}
      </View>
      {error && <T s={14} c={t.danger}>{error}</T>}
    </View>
  );
}
export function SearchField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const t = useTheme();
  return (
    <View style={[css.input, { backgroundColor: t.surface, borderColor: t.surface, paddingRight: 4 }]}>
      <Search size={18} color={t.sub} />
      <TextInput
        accessibilityLabel={label}
        placeholder={label}
        placeholderTextColor={t.sub}
        value={value}
        onChangeText={onChange}
        autoCorrect={false}
        maxFontSizeMultiplier={1.4}
        returnKeyType="search"
        style={[{ flex: 1, fontFamily: FONT[500], fontSize: 16, color: t.ink, minHeight: 46, minWidth: 0 }, WEB_INPUT]}
      />
      {!!value && <IconButton icon={X} label="Aramayı temizle" size={18} color={t.sub} onPress={() => onChange('')} />}
    </View>
  );
}
const WEB_INPUT = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

/** Yazılan tutar okunamıyorsa null bildirir; form bu durumda kaydetmez. */
export function MoneyField({ label, value, onChange, style }: { label: string; value: Kurus | null; onChange: (v: Kurus | null) => void; style?: StyleProp<ViewStyle> }) {
  const [text, setText] = useState(moneyInput(value ?? 0));
  const [last, setLast] = useState(value);
  // Değer dışarıdan değişirse (ör. hazır hizmet seçildi) kutu da değişir.
  if (value !== last) {
    setLast(value);
    if (value !== null && parseMoney(text) !== value) setText(moneyInput(value));
  }
  return (
    <Field
      label={label}
      value={text}
      keyboardType="decimal-pad"
      placeholder="0"
      suffix="₺"
      style={style as TextInputProps['style']}
      error={value === null ? 'Tutarı 12.500 ya da 12500,50 gibi yazın' : null}
      onChangeText={(v) => { const n = parseMoney(v); setText(v); setLast(n); onChange(n); }}
      onBlur={() => value !== null && setText(moneyInput(value))}
    />
  );
}

export function Stepper({ label, value, onChange, min = 0, max = 99, suffix = '' }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number; suffix?: string }) {
  const t = useTheme();
  const step = (n: number) => { tapFeedback(); onChange(Math.min(max, Math.max(min, value + n))); };
  return (
    <View style={[css.row, { justifyContent: 'space-between', gap: 12, minHeight: 48 }]}>
      <T style={{ flex: 1 }}>{label}</T>
      <View style={[css.row, { backgroundColor: t.surface, borderRadius: 12 }]}>
        <IconButton icon={Minus} label={`${label} azalt`} onPress={() => step(-1)} color={value <= min ? t.sub : t.primary} size={18} />
        <T w={600} center style={{ minWidth: 54, fontVariant: ['tabular-nums'] }}>{value}{suffix}</T>
        <IconButton icon={Plus} label={`${label} artır`} onPress={() => step(1)} color={value >= max ? t.sub : t.primary} size={18} />
      </View>
    </View>
  );
}

export function ListRow({ left, title, sub, right, onPress, last }: { left?: ReactNode; title: string; sub?: string; right?: ReactNode; onPress?: () => void; last?: boolean }) {
  const t = useTheme();
  const box: ViewStyle = { ...ROW, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: t.line };
  const body = (
    <>
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T w={600} numberOfLines={1}>{title}</T>
        {!!sub && <T s={14} c={t.sub} numberOfLines={2}>{sub}</T>}
      </View>
      {right}
    </>
  );
  // Devre dışı Pressable web'de içindeki düğmeleri de kapatır; tıklanmayan satır düz View olmalı.
  if (!onPress) return <View style={box}>{body}</View>;
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [box, { opacity: pressed ? 0.6 : 1 }]}>{body}</Pressable>;
}
const ROW: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 10 };

export function StatusTag({ status, label }: { status: DayStatus; label?: string }) {
  const t = useTheme();
  return <Tag color={statusColor(t, status)} label={label ?? STATUS_LABEL[status]} />;
}
export function Tag({ color, label }: { color: string; label: string }) {
  return (
    <View style={[css.row, { gap: 6 }]}>
      <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: color }} />
      <T s={14} w={500}>{label}</T>
    </View>
  );
}

export function Notice({ tone, children }: { tone: 'warn' | 'danger' | 'good'; children: ReactNode }) {
  const t = useTheme();
  const bg = { warn: t.warnSoft, danger: t.dangerSoft, good: t.goodSoft }[tone];
  return <View style={{ backgroundColor: bg, borderRadius: 12, padding: 14, gap: 10 }}>{children}</View>;
}

export function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 36, paddingHorizontal: 20, gap: 8 }}>
      <T s={18} w={600} center>{title}</T>
      <T c={t.sub} center>{body}</T>
      {action && <View style={{ marginTop: 10 }}>{action}</View>}
    </View>
  );
}

export function Sheet({ open, title, onClose, children, scroll = true }: { open: boolean; title: string; onClose: () => void; children: ReactNode; scroll?: boolean }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior="padding" enabled={Platform.OS !== 'web'} style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center' }}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: t.scrim }]} onPress={onClose} accessibilityLabel="Kapat" />
        <View style={[css.sheet, { backgroundColor: t.bg }, !scroll && { height: '85%' }]}>
          <View style={[css.row, { justifyContent: 'space-between', paddingLeft: GAP, paddingRight: 6, paddingTop: 8 }]}>
            <T s={19} w={600} accessibilityRole="header" style={{ flex: 1 }}>{title}</T>
            <IconButton icon={X} label="Kapat" onPress={onClose} />
          </View>
          {scroll ? (
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: GAP, paddingTop: 8, paddingBottom: insets.bottom + 20, gap: 14 }}>{children}</ScrollView>
          ) : (
            <View style={{ flex: 1, paddingHorizontal: GAP, paddingTop: 8 }}>{children}</View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function MonthCalendar({ month, onMonth, selected, onPick, min, mark, dayLabel }: {
  month: string; onMonth: (m: string) => void; selected?: DayKey; onPick?: (d: DayKey) => void; min?: DayKey;
  /** Günün durum rengi ve harfi. */
  mark?: (d: DayKey) => { color: string; solid: boolean } | null;
  dayLabel?: (d: DayKey) => string;
}) {
  const t = useTheme();
  const now = today();
  return (
    <View style={{ gap: 6 }}>
      <View style={[css.row, { justifyContent: 'space-between' }]}>
        <IconButton icon={ChevronLeft} label="Önceki ay" onPress={() => onMonth(addMonths(month, -1))} />
        <T w={600}>{monthLabel(month)}</T>
        <IconButton icon={ChevronRight} label="Sonraki ay" onPress={() => onMonth(addMonths(month, 1))} />
      </View>
      <View style={{ flexDirection: 'row' }}>
        {WEEKDAYS_SHORT.map((d) => <T key={d} s={13} c={t.sub} center style={{ flex: 1 }}>{d}</T>)}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {monthGrid(month).map((d) => {
          if (monthOf(d) !== month) return <View key={d} style={css.day} />;
          const m = mark?.(d);
          const on = d === selected;
          const off = !!min && d < min;
          const bg = on ? t.primary : m ? (m.solid ? m.color : `${m.color}33`) : 'transparent';
          const fg = on ? t.onPrimary : m?.solid ? '#FFFFFF' : off ? t.sub : t.ink;
          return (
            <Pressable
              key={d}
              disabled={!onPick || off}
              onPress={() => { tapFeedback(); onPick?.(d); }}
              accessibilityRole={onPick ? 'button' : undefined}
              accessibilityLabel={`${fullDay(d)}${dayLabel ? `, ${dayLabel(d)}` : ''}`}
              accessibilityState={{ selected: on, disabled: off }}
              style={css.day}
            >
              <View style={{ flex: 1, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, borderWidth: d === now ? 1.5 : 0, borderColor: t.primary, opacity: off ? 0.45 : 1 }}>
                <T s={15} w={on || d === now ? 700 : 500} c={fg} style={{ fontVariant: ['tabular-nums'] }}>{+d.slice(8)}</T>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function DayField({ label, value, onChange, min, style }: { label: string; value: DayKey; onChange: (d: DayKey) => void; min?: DayKey; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(monthOf(value));
  return (
    <View style={[{ gap: 5 }, style]}>
      <Label>{label}</Label>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${fullDay(value)}`}
        onPress={() => { setMonth(monthOf(value)); setOpen(true); }}
        style={[css.input, { backgroundColor: t.surface, borderColor: t.surface, minHeight: 50 }]}
      >
        <T w={500} numberOfLines={1} style={{ flex: 1 }}>{fullDay(value)}</T>
        <Calendar size={18} color={t.sub} />
      </Pressable>
      <Sheet open={open} title={label} onClose={() => setOpen(false)}>
        <MonthCalendar month={month} onMonth={setMonth} selected={value} min={min} onPick={(d) => { onChange(d); setOpen(false); }} />
      </Sheet>
    </View>
  );
}

/** Uygulama kökünde bir kez durur: onay penceresi ve kısa bildirim. */
export function FeedbackHost() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { toast, confirm } = useFeedback();
  return (
    <>
      <Modal visible={!!confirm} transparent animationType="fade" onRequestClose={closeConfirm} statusBarTranslucent navigationBarTranslucent>
        <View style={{ flex: 1, backgroundColor: t.scrim, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          {confirm && (
            <View accessibilityViewIsModal style={{ backgroundColor: t.bg, borderRadius: 18, padding: 20, gap: 8, width: '100%', maxWidth: 400 }}>
              <T s={18} w={600}>{confirm.title}</T>
              {confirm.body && <T c={t.sub}>{confirm.body}</T>}
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                <Button title="Vazgeç" kind="soft" onPress={closeConfirm} style={{ flex: 1 }} />
                <Button title={confirm.action} kind={confirm.danger ? 'danger' : 'primary'} style={{ flex: 1 }} onPress={() => { closeConfirm(); confirm.onYes(); }} />
              </View>
            </View>
          )}
        </View>
      </Modal>
      {toast && (
        <View pointerEvents="none" style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 92, alignItems: 'center' }}>
          <View accessibilityLiveRegion="polite" style={{ backgroundColor: t.ink, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 18, maxWidth: 440 }}>
            <T s={15} w={500} c={t.bg} center>{toast}</T>
          </View>
        </View>
      )}
    </>
  );
}

export const css = StyleSheet.create({
  page: { width: '100%', maxWidth: PAGE, alignSelf: 'center', paddingHorizontal: GAP },
  row: { flexDirection: 'row', alignItems: 'center' },
  button: { minHeight: 50, borderRadius: 13, paddingHorizontal: 18, paddingVertical: 8, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  chip: { minHeight: 38, borderRadius: 19, paddingHorizontal: 15, justifyContent: 'center' },
  segment: { flex: 1, minHeight: 40, borderRadius: 10, justifyContent: 'center', paddingHorizontal: 6 },
  input: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, borderWidth: 1.5, paddingHorizontal: 14 },
  sheet: { width: '100%', maxWidth: PAGE, maxHeight: '88%', borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden' },
  day: { width: `${100 / 7}%`, height: 46, padding: 2 },
});
