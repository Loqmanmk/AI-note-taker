import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { t } from "@/i18n";
import { ensureNotificationPermission } from "./notifications";

const KEY = "focusnotes.studyReminder.v1";
const CHANNEL_ID = "study-reminder";
export const REMINDER_HOUR = 19;

/** Whether the daily review reminder is on (it lives on this phone only). */
export async function isReminderOn(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  return Boolean(await AsyncStorage.getItem(KEY).catch(() => null));
}

/** Schedules a local notification every day at 19:00. Returns false if notifications are refused. */
export async function turnReminderOn(): Promise<boolean> {
  if (Platform.OS === "web" || !(await ensureNotificationPermission())) return false;
  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: t().study.reminderChannel,
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    await turnReminderOff();
    const id = await Notifications.scheduleNotificationAsync({
      content: { title: t().study.reminderTitle, body: t().study.reminderBody, data: { open: "review" } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: REMINDER_HOUR, minute: 0, channelId: CHANNEL_ID },
    });
    await AsyncStorage.setItem(KEY, id);
    return true;
  } catch {
    return false;
  }
}

export async function turnReminderOff(): Promise<void> {
  const id = await AsyncStorage.getItem(KEY).catch(() => null);
  if (id) await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
  await AsyncStorage.removeItem(KEY).catch(() => {});
}
