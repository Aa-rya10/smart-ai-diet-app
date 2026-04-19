import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  Switch,
  ActivityIndicator,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';

const API_URL = Constants.expoConfig?.extra?.EXPO_PUBLIC_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL || '';

interface Reminder {
  _id: string;
  type: string;
  time: string;
  enabled: boolean;
}

export default function ProfileScreen() {
  const [user, setUser] = useState<any>(null);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadUserData();
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadUserData();
    }, [])
  );

  const loadUserData = async () => {
    setLoading(true);
    try {
      const userId = await AsyncStorage.getItem('userId');
      if (userId) {
        const userResponse = await axios.get(`${API_URL}/api/users/${userId}`);
        const userData = userResponse.data;

        // Sync profile weight with most-recent logged weight (same as dashboard)
        try {
          const healthResponse = await axios.get(`${API_URL}/api/health-tracking/${userId}`);
          const weightLogs = healthResponse.data?.weight_logs || [];
          if (weightLogs.length > 0) {
            userData.weight = weightLogs[weightLogs.length - 1].weight;
          }
        } catch {}

        setUser(userData);

        const remindersResponse = await axios.get(`${API_URL}/api/reminders/${userId}`);
        setReminders(remindersResponse.data);
      }
    } catch (error) {
      console.error('Error loading user data:', error);
    } finally {
      setLoading(false);
    }
  };

  const toggleReminder = async (reminder: Reminder) => {
    try {
      await axios.put(`${API_URL}/api/reminders/${reminder._id}`, {
        type: reminder.type,
        time: reminder.time,
        enabled: !reminder.enabled,
      });
      
      const updatedReminders = reminders.map(r => 
        r._id === reminder._id ? { ...r, enabled: !r.enabled } : r
      );
      setReminders(updatedReminders);
      
      // Note: Push notifications only work in standalone builds, not Expo Go
      Alert.alert('Reminder Updated', 'Your reminder settings have been saved. Push notifications require a standalone app build.');
    } catch (error) {
      Alert.alert('Error', 'Failed to update reminder');
    }
  };

  const editReminderTime = (reminder: Reminder) => {
    Alert.prompt(
      'Edit Reminder Time',
      `Enter new time for ${getReminderLabel(reminder.type)} (Format: HH:MM, e.g., 08:30)`,
      async (newTime) => {
        if (newTime && /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/.test(newTime)) {
          try {
            await axios.put(`${API_URL}/api/reminders/${reminder._id}`, {
              type: reminder.type,
              time: newTime,
              enabled: reminder.enabled,
            });
            
            const updatedReminders = reminders.map(r =>
              r._id === reminder._id ? { ...r, time: newTime } : r
            );
            setReminders(updatedReminders);
            Alert.alert('Success', 'Reminder time updated!');
          } catch (error) {
            Alert.alert('Error', 'Failed to update reminder time');
          }
        } else {
          Alert.alert('Invalid Time', 'Please enter time in HH:MM format (e.g., 08:30)');
        }
      },
      'plain-text',
      reminder.time
    );
  };

  const handleLogout = async () => {
    // Use window.confirm for web browsers (works better than Alert.alert)
    if (Platform.OS === 'web') {
      if (window.confirm('Are you sure you want to logout?')) {
        try {
          // Clear all AsyncStorage
          await AsyncStorage.clear();
          // Force complete page reload to reset all state
          window.location.replace('/');
        } catch (error) {
          console.error('Logout error:', error);
          // Fallback: just reload anyway
          window.location.replace('/');
        }
      }
    } else {
      Alert.alert(
        'Logout',
        'Are you sure you want to logout?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Logout',
            style: 'destructive',
            onPress: async () => {
              try {
                await AsyncStorage.clear();
              } catch {}
              // Clear in-memory state first so tabs don't flash stale data
              setUser(null);
              setReminders([]);
              // Navigate back to the welcome screen
              router.replace('/');
            },
          },
        ]
      );
    }
  };

  const getReminderIcon = (type: string) => {
    switch (type) {
      case 'breakfast':
        return 'sunny';
      case 'lunch':
        return 'restaurant';
      case 'dinner':
        return 'moon';
      case 'water':
        return 'water';
      case 'sleep':
        return 'bed';
      default:
        return 'notifications';
    }
  };

  const getReminderLabel = (type: string) => {
    return type.charAt(0).toUpperCase() + type.slice(1);
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4CAF50" />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <LinearGradient colors={['#4CAF50', '#45a049']} style={styles.header}>
        <View style={styles.profileSection}>
          {user?.photo && (
            <Image source={{ uri: user.photo }} style={styles.avatar} />
          )}
          <Text style={styles.userName}>{user?.name || 'User'}</Text>
          <Text style={styles.userEmail}>{user?.email}</Text>
          <TouchableOpacity
            style={styles.editButton}
            onPress={() => router.push('/edit-profile')}
          >
            <Ionicons name="create" size={16} color="#4CAF50" />
            <Text style={styles.editButtonText}>Edit Profile</Text>
          </TouchableOpacity>
        </View>
      </LinearGradient>

      <View style={styles.content}>
        {/* Health Info */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Health Information</Text>
          <View style={styles.infoRow}>
            <Ionicons name="calendar" size={20} color="#666" />
            <Text style={styles.infoLabel}>Age:</Text>
            <Text style={styles.infoValue}>{user?.age} years</Text>
          </View>
          <View style={styles.infoRow}>
            <Ionicons name="resize" size={20} color="#666" />
            <Text style={styles.infoLabel}>Height:</Text>
            <Text style={styles.infoValue}>{user?.height} cm</Text>
          </View>
          <View style={styles.infoRow}>
            <Ionicons name="scale" size={20} color="#666" />
            <Text style={styles.infoLabel}>Weight:</Text>
            <Text style={styles.infoValue}>{user?.weight} kg</Text>
          </View>
          {user?.medical_issues && (
            <View style={styles.infoRow}>
              <Ionicons name="medkit" size={20} color="#666" />
              <Text style={styles.infoLabel}>Medical:</Text>
              <Text style={styles.infoValue}>{user.medical_issues}</Text>
            </View>
          )}
        </View>

        {/* Dietary Preferences */}
        {user?.dietary_preferences && user.dietary_preferences.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Dietary Preferences</Text>
            <View style={styles.preferencesContainer}>
              {user.dietary_preferences.map((pref: string, index: number) => (
                <View key={index} style={styles.preferenceChip}>
                  <Text style={styles.preferenceText}>{pref}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Reminders */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Reminders</Text>
          {reminders.map((reminder) => (
            <View key={reminder._id} style={styles.reminderRow}>
              <Ionicons
                name={getReminderIcon(reminder.type) as any}
                size={24}
                color="#4CAF50"
              />
              <TouchableOpacity 
                style={styles.reminderInfo}
                onPress={() => editReminderTime(reminder)}
              >
                <Text style={styles.reminderLabel}>
                  {getReminderLabel(reminder.type)}
                </Text>
                <View style={styles.timeContainer}>
                  <Text style={styles.reminderTime}>{reminder.time}</Text>
                  <Ionicons name="create-outline" size={14} color="#999" style={styles.editIcon} />
                </View>
              </TouchableOpacity>
              <Switch
                value={reminder.enabled}
                onValueChange={() => toggleReminder(reminder)}
                trackColor={{ false: '#ccc', true: '#4CAF50' }}
                thumbColor="#fff"
              />
            </View>
          ))}
        </View>

        {/* Feedback button */}
        <TouchableOpacity
          style={styles.feedbackButton}
          onPress={() => router.push('/feedback')}
        >
          <Ionicons name="star" size={20} color="#FFB300" />
          <Text style={styles.feedbackButtonText}>Feedback & Reviews</Text>
          <Ionicons name="chevron-forward" size={20} color="#999" style={{ marginLeft: 'auto' }} />
        </TouchableOpacity>

        {/* Logout Button */}
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Ionicons name="log-out" size={20} color="#F44336" />
          <Text style={styles.logoutButtonText}>Logout</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
  },
  header: {
    padding: 24,
    paddingTop: 60,
    paddingBottom: 40,
  },
  profileSection: {
    alignItems: 'center',
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    marginBottom: 16,
    borderWidth: 4,
    borderColor: '#fff',
  },
  userName: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 4,
  },
  userEmail: {
    fontSize: 14,
    color: '#fff',
    opacity: 0.9,
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
    marginTop: 16,
  },
  editButtonText: {
    color: '#4CAF50',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 6,
  },
  content: {
    padding: 24,
  },
  section: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 16,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  infoLabel: {
    fontSize: 15,
    color: '#666',
    marginLeft: 12,
    flex: 1,
  },
  infoValue: {
    fontSize: 15,
    color: '#333',
    fontWeight: '500',
  },
  preferencesContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  preferenceChip: {
    backgroundColor: '#E8F5E9',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 8,
    marginBottom: 8,
  },
  preferenceText: {
    color: '#4CAF50',
    fontSize: 14,
    fontWeight: '500',
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  reminderInfo: {
    flex: 1,
    marginLeft: 12,
  },
  reminderLabel: {
    fontSize: 16,
    fontWeight: '500',
    color: '#333',
  },
  reminderTime: {
    fontSize: 13,
    color: '#666',
    marginTop: 2,
  },
  timeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  editIcon: {
    marginLeft: 6,
  },
  logoutButton: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#F44336',
    marginTop: 8,
  },
  logoutButtonText: {
    color: '#F44336',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  feedbackButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 2,
  },
  feedbackButtonText: {
    color: '#333',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 10,
  },
});
