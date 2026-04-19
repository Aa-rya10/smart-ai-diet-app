import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Modal,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { LineChart } from 'react-native-gifted-charts';
import { useFocusEffect } from 'expo-router';

const API_URL = Constants.expoConfig?.extra?.EXPO_PUBLIC_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL || '';

interface HealthTracking {
  weight_logs: Array<{ date: string; weight: number }>;
  sleep_logs: Array<{ date: string; hours: number }>;
  exercise_logs: Array<{ date: string; completed: boolean; exercise_name: string }>;
}

export default function TrackScreen() {
  const [healthData, setHealthData] = useState<HealthTracking | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [modalType, setModalType] = useState<'weight' | 'sleep'>('weight');
  const [inputValue, setInputValue] = useState('');

  useEffect(() => {
    loadHealthData();
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadHealthData();
    }, [])
  );

  const loadHealthData = async () => {
    setLoading(true);
    try {
      const userId = await AsyncStorage.getItem('userId');
      if (userId) {
        const response = await axios.get(`${API_URL}/api/health-tracking/${userId}`);
        setHealthData(response.data);
      }
    } catch (error) {
      console.error('Error loading health data:', error);
    } finally {
      setLoading(false);
    }
  };

  const openModal = (type: 'weight' | 'sleep') => {
    setModalType(type);
    setInputValue('');
    setModalVisible(true);
  };

  const handleLogData = async () => {
    if (!inputValue) {
      Alert.alert('Error', 'Please enter a value');
      return;
    }

    try {
      const userId = await AsyncStorage.getItem('userId');
      if (!userId) return;

      const today = new Date().toISOString().split('T')[0];

      if (modalType === 'weight') {
        await axios.post(`${API_URL}/api/health-tracking/${userId}/weight`, {
          date: today,
          weight: parseFloat(inputValue),
        });
        Alert.alert('Success', 'Weight logged successfully!');
      } else {
        await axios.post(`${API_URL}/api/health-tracking/${userId}/sleep`, {
          date: today,
          hours: parseFloat(inputValue),
        });
        Alert.alert('Success', 'Sleep logged successfully!');
      }

      setModalVisible(false);
      loadHealthData();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to log data');
    }
  };

  const getWeightChartData = () => {
    if (!healthData?.weight_logs) return [];
    return healthData.weight_logs.slice(-7).map((log, index) => ({
      value: log.weight,
      label: new Date(log.date).getDate().toString(),
      dataPointText: log.weight.toString(),
    }));
  };

  const getSleepChartData = () => {
    if (!healthData?.sleep_logs) return [];
    return healthData.sleep_logs.slice(-7).map((log, index) => ({
      value: log.hours,
      label: new Date(log.date).getDate().toString(),
      dataPointText: log.hours.toString(),
    }));
  };

  const getExerciseStreak = () => {
    if (!healthData?.exercise_logs) return 0;
    let streak = 0;
    const sortedLogs = [...healthData.exercise_logs].sort((a, b) => 
      new Date(b.date).getTime() - new Date(a.date).getTime()
    );
    
    for (const log of sortedLogs) {
      if (log.completed) {
        streak++;
      } else {
        break;
      }
    }
    return streak;
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4CAF50" />
      </View>
    );
  }

  const weightData = getWeightChartData();
  const sleepData = getSleepChartData();
  const exerciseStreak = getExerciseStreak();
  const totalExercises = healthData?.exercise_logs?.length || 0;

  return (
    <ScrollView style={styles.container}>
      <LinearGradient colors={['#4CAF50', '#45a049']} style={styles.header}>
        <Text style={styles.headerTitle}>Health Tracking</Text>
        <Text style={styles.headerSubtitle}>Monitor your progress</Text>
      </LinearGradient>

      <View style={styles.content}>
        {/* Quick Stats */}
        <View style={styles.statsContainer}>
          <View style={styles.statCard}>
            <Ionicons name="flame" size={32} color="#FF5722" />
            <Text style={styles.statValue}>{exerciseStreak}</Text>
            <Text style={styles.statLabel}>Day Streak</Text>
          </View>
          <View style={styles.statCard}>
            <Ionicons name="fitness" size={32} color="#4CAF50" />
            <Text style={styles.statValue}>{totalExercises}</Text>
            <Text style={styles.statLabel}>Total Exercises</Text>
          </View>
        </View>

        {/* Weight Tracking */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Weight Progress</Text>
            <TouchableOpacity
              style={styles.addButton}
              onPress={() => openModal('weight')}
            >
              <Ionicons name="add-circle" size={24} color="#4CAF50" />
            </TouchableOpacity>
          </View>
          {weightData.length > 0 ? (
            <View style={styles.chartContainer}>
              <LineChart
                data={weightData}
                width={300}
                height={200}
                color="#4CAF50"
                thickness={3}
                dataPointsColor="#4CAF50"
                textColor="#333"
                textFontSize={12}
                spacing={40}
                initialSpacing={20}
                noOfSections={4}
                yAxisColor="#ddd"
                xAxisColor="#ddd"
                curved
                showVerticalLines
              />
              <Text style={styles.chartLabel}>Last 7 days (kg)</Text>
            </View>
          ) : (
            <View style={styles.emptyChart}>
              <Text style={styles.emptyChartText}>No weight data yet</Text>
            </View>
          )}
        </View>

        {/* Sleep Tracking */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Sleep Tracking</Text>
            <TouchableOpacity
              style={styles.addButton}
              onPress={() => openModal('sleep')}
            >
              <Ionicons name="add-circle" size={24} color="#4CAF50" />
            </TouchableOpacity>
          </View>
          {sleepData.length > 0 ? (
            <View style={styles.chartContainer}>
              <LineChart
                data={sleepData}
                width={300}
                height={200}
                color="#2196F3"
                thickness={3}
                dataPointsColor="#2196F3"
                textColor="#333"
                textFontSize={12}
                spacing={40}
                initialSpacing={20}
                noOfSections={4}
                yAxisColor="#ddd"
                xAxisColor="#ddd"
                curved
                showVerticalLines
              />
              <Text style={styles.chartLabel}>Last 7 days (hours)</Text>
            </View>
          ) : (
            <View style={styles.emptyChart}>
              <Text style={styles.emptyChartText}>No sleep data yet</Text>
            </View>
          )}
        </View>

        {/* Exercise History */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Recent Exercises</Text>
          {healthData?.exercise_logs && healthData.exercise_logs.length > 0 ? (
            healthData.exercise_logs.slice(-5).reverse().map((log, index) => (
              <View key={index} style={styles.exerciseLogCard}>
                <Ionicons
                  name={log.completed ? 'checkmark-circle' : 'close-circle'}
                  size={24}
                  color={log.completed ? '#4CAF50' : '#F44336'}
                />
                <View style={styles.exerciseLogInfo}>
                  <Text style={styles.exerciseLogName}>{log.exercise_name}</Text>
                  <Text style={styles.exerciseLogDate}>
                    {new Date(log.date).toLocaleDateString()}
                  </Text>
                </View>
              </View>
            ))
          ) : (
            <View style={styles.emptyChart}>
              <Text style={styles.emptyChartText}>No exercise history yet</Text>
            </View>
          )}
        </View>
      </View>

      {/* Log Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>
              Log {modalType === 'weight' ? 'Weight' : 'Sleep'}
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder={modalType === 'weight' ? 'Weight (kg)' : 'Hours of sleep'}
              value={inputValue}
              onChangeText={setInputValue}
              keyboardType="decimal-pad"
              placeholderTextColor="#999"
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.modalButtonCancel]}
                onPress={() => setModalVisible(false)}
              >
                <Text style={styles.modalButtonCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.modalButtonSave]}
                onPress={handleLogData}
              >
                <Text style={styles.modalButtonSaveText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
    paddingBottom: 32,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 16,
    color: '#fff',
    opacity: 0.9,
  },
  content: {
    padding: 24,
  },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  statCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    flex: 0.48,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  statValue: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 8,
  },
  statLabel: {
    fontSize: 13,
    color: '#666',
    marginTop: 4,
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
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  addButton: {
    padding: 4,
  },
  chartContainer: {
    alignItems: 'center',
    paddingVertical: 16,
  },
  chartLabel: {
    fontSize: 12,
    color: '#666',
    marginTop: 8,
  },
  emptyChart: {
    padding: 40,
    alignItems: 'center',
  },
  emptyChartText: {
    color: '#999',
    fontSize: 14,
  },
  exerciseLogCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  exerciseLogInfo: {
    marginLeft: 12,
    flex: 1,
  },
  exerciseLogName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
  },
  exerciseLogDate: {
    fontSize: 13,
    color: '#666',
    marginTop: 2,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    width: '80%',
    maxWidth: 400,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 20,
    textAlign: 'center',
  },
  modalInput: {
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    marginBottom: 20,
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  modalButton: {
    flex: 0.48,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalButtonCancel: {
    backgroundColor: '#f5f5f5',
  },
  modalButtonSave: {
    backgroundColor: '#4CAF50',
  },
  modalButtonCancelText: {
    color: '#666',
    fontSize: 16,
    fontWeight: '600',
  },
  modalButtonSaveText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
