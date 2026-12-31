import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { agendaFor, agendaSummary } from '../domain/agenda';
import { addDays, dayOf } from '../domain/dates';
import type { ShopData } from '../domain/types';

const CHANNEL = 'daily';
const HOUR = 9;
const DAYS_AHEAD = 14;
export const remindersSupported = true;

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export async function askReminderPermission(): Promise<boolean> {
  if (Platform.OS === 'android')
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Günlük iş özeti', importance: Notifications.AndroidImportance.DEFAULT });
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Bildirim metni kurulduğu anda sabitlenir; bu yüzden kayıtlar değiştikçe hepsi yeniden kurulur. */
export async function syncReminders(data: ShopData): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!data.settings.reminders) return;
  const now = new Date();
  const today = dayOf(now);
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, HOUR);
    if (at <= now) continue;
    const day = addDays(today, i);
    // O sabahın gözünden bakılır: bugün teslim edilenler o gün geciken sayılabilir.
    const body = agendaSummary(agendaFor(data, day, day));
    if (!body) continue;
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Bugünkü işler', body },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
    });
  }
}
