import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import Constants from 'expo-constants';

const API_URL = Constants.expoConfig?.extra?.EXPO_PUBLIC_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL || '';

// Configure how notifications should be handled when app is in foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export async function registerForPushNotifications() {
  let token;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#4CAF50',
    });
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') {
    console.log('Failed to get push token for push notification!');
    return null;
  }

  token = (await Notifications.getExpoPushTokenAsync()).data;
  console.log('Push token:', token);

  // Register token with backend
  try {
    const userId = await AsyncStorage.getItem('userId');
    if (userId && token) {
      await axios.post(`${API_URL}/api/notifications/register`, {
        user_id: userId,
        token: token,
      });
    }
  } catch (error) {
    console.error('Error registering notification token:', error);
  }

  return token;
}

export async function scheduleReminderNotifications(reminders: any[]) {
  // Cancel all existing notifications
  await Notifications.cancelAllScheduledNotificationsAsync();

  for (const reminder of reminders) {
    if (!reminder.enabled) continue;

    const [hours, minutes] = reminder.time.split(':').map(Number);

    const trigger = {
      hour: hours,
      minute: minutes,
      repeats: true,
    };

    const notificationContent = {
      title: getReminderTitle(reminder.type),
      body: getReminderBody(reminder.type),
      sound: true,
      priority: Notifications.AndroidNotificationPriority.HIGH,
      data: { type: reminder.type },
    };

    try {
      await Notifications.scheduleNotificationAsync({
        content: notificationContent,
        trigger,
      });
      console.log(`Scheduled ${reminder.type} notification at ${reminder.time}`);
    } catch (error) {
      console.error(`Error scheduling ${reminder.type} notification:`, error);
    }
  }
}

function getReminderTitle(type: string): string {
  switch (type) {
    case 'breakfast':
      return '🌅 Breakfast Time!';
    case 'lunch':
      return '🍽️ Lunch Time!';
    case 'dinner':
      return '🌙 Dinner Time!';
    case 'water':
      return '💧 Stay Hydrated!';
    case 'sleep':
      return '😴 Time to Sleep';
    default:
      return 'Reminder';
  }
}

function getReminderBody(type: string): string {
  switch (type) {
    case 'breakfast':
      return "It's time for a healthy breakfast to start your day!";
    case 'lunch':
      return 'Take a break and enjoy a nutritious lunch!';
    case 'dinner':
      return 'Time for a healthy dinner. Check your meal plan!';
    case 'water':
      return 'Remember to drink water and stay hydrated!';
    case 'sleep':
      return 'Wind down and get a good night\'s rest for better health!';
    default:
      return 'Health reminder from Smart Diet App';
  }
}

export async function sendImmediateNotification(title: string, body: string) {
  await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      sound: true,
    },
    trigger: null, // Send immediately
  });
}
