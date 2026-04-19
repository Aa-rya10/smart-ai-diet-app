import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Linking,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';

const API_URL = Constants.expoConfig?.extra?.EXPO_PUBLIC_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL || '';

interface Exercise {
  name: string;
  duration_minutes: number;
  description: string;
  video_url?: string;
  video_search_query?: string;
  calories_burned: number;
  difficulty?: string;
}

interface ExercisePlanData {
  exercises: Exercise[];
  total_duration_minutes: number;
  total_calories_burned: number;
  warnings?: string[];
  recommendations?: string;
}

export default function ExerciseScreen() {
  const [exercisePlan, setExercisePlan] = useState<ExercisePlanData | null>(null);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [completedExercises, setCompletedExercises] = useState<Set<number>>(new Set());
  const [activeTimer, setActiveTimer] = useState<number | null>(null);
  const [timeRemaining, setTimeRemaining] = useState<number>(0);
  const [timerInterval, setTimerInterval] = useState<NodeJS.Timeout | null>(null);

  useEffect(() => {
    loadExercisePlan();
  }, []);

  // Auto-refresh when Exercise tab becomes focused.
  useFocusEffect(
    useCallback(() => {
      loadExercisePlan();
    }, [])
  );

  const loadExercisePlan = async () => {
    setLoading(true);
    try {
      const userId = await AsyncStorage.getItem('userId');
      if (userId) {
        const response = await axios.get(`${API_URL}/api/exercise-plan/${userId}`);
        setExercisePlan(response.data.plan_data);
      }
    } catch (error: any) {
      if (error.response?.status !== 404) {
        console.error('Error loading exercise plan:', error);
      }
    } finally {
      setLoading(false);
    }
  };

  const generateExercisePlan = async () => {
    setGenerating(true);
    try {
      const userId = await AsyncStorage.getItem('userId');
      if (userId) {
        const response = await axios.post(`${API_URL}/api/exercise-plan/${userId}`);
        setExercisePlan(response.data.plan);
        setCompletedExercises(new Set());
        Alert.alert('Success', 'Your personalized exercise plan has been generated!');
      }
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to generate exercise plan');
    } finally {
      setGenerating(false);
    }
  };

  const toggleExerciseComplete = async (index: number) => {
    const newCompleted = new Set(completedExercises);
    if (newCompleted.has(index)) {
      newCompleted.delete(index);
    } else {
      newCompleted.add(index);
      
      // Log exercise completion
      try {
        const userId = await AsyncStorage.getItem('userId');
        if (userId && exercisePlan) {
          await axios.post(`${API_URL}/api/health-tracking/${userId}/exercise`, {
            date: new Date().toISOString().split('T')[0],
            completed: true,
            exercise_name: exercisePlan.exercises[index].name,
          });
        }
      } catch (error) {
        console.error('Error logging exercise:', error);
      }
    }
    setCompletedExercises(newCompleted);
  };

  const startTimer = (index: number, durationMinutes: number) => {
    // Clear any existing timer
    if (timerInterval) {
      clearInterval(timerInterval);
    }
    
    // Set new timer
    setActiveTimer(index);
    setTimeRemaining(durationMinutes * 60); // Convert to seconds
    
    const interval = setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          setActiveTimer(null);
          Alert.alert('Time\'s Up!', 'Exercise completed! Great job! 💪');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    
    setTimerInterval(interval);
  };

  const pauseTimer = () => {
    if (timerInterval) {
      clearInterval(timerInterval);
      setTimerInterval(null);
    }
  };

  const stopTimer = () => {
    if (timerInterval) {
      clearInterval(timerInterval);
    }
    setActiveTimer(null);
    setTimeRemaining(0);
    setTimerInterval(null);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const openVideo = (exercise: Exercise) => {
    if (exercise.video_url) {
      Linking.openURL(exercise.video_url);
    }
  };

  const getDifficultyColor = (difficulty?: string) => {
    switch (difficulty?.toLowerCase()) {
      case 'beginner':
        return '#4CAF50';
      case 'intermediate':
        return '#FF9800';
      case 'advanced':
        return '#F44336';
      default:
        return '#999';
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4CAF50" />
      </View>
    );
  }

  if (!exercisePlan) {
    return (
      <View style={styles.emptyContainer}>
        <LinearGradient colors={['#4CAF50', '#45a049']} style={styles.emptyHeader}>
          <Text style={styles.headerTitle}>Exercise Plan</Text>
        </LinearGradient>
        <View style={styles.emptyContent}>
          <Ionicons name="barbell-outline" size={80} color="#ccc" />
          <Text style={styles.emptyTitle}>No Exercise Plan Yet</Text>
          <Text style={styles.emptyText}>
            Generate your personalized AI-powered exercise routine with video guides.
          </Text>
          <TouchableOpacity
            style={styles.generateButton}
            onPress={generateExercisePlan}
            disabled={generating}
          >
            {generating ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="sparkles" size={20} color="#fff" />
                <Text style={styles.generateButtonText}>Generate Exercise Plan</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <LinearGradient colors={['#4CAF50', '#45a049']} style={styles.header}>
        <Text style={styles.headerTitle}>Your Exercise Plan</Text>
        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{exercisePlan.total_duration_minutes}</Text>
            <Text style={styles.statLabel}>Minutes</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{exercisePlan.total_calories_burned}</Text>
            <Text style={styles.statLabel}>Calories</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{completedExercises.size}/{exercisePlan.exercises.length}</Text>
            <Text style={styles.statLabel}>Completed</Text>
          </View>
        </View>
      </LinearGradient>

      <View style={styles.content}>
        {exercisePlan.warnings && exercisePlan.warnings.length > 0 && (
          <View style={styles.warningsCard}>
            <View style={styles.warningsHeader}>
              <Ionicons name="warning" size={22} color="#E65100" />
              <Text style={styles.warningsTitle}>Exercise Warnings (from your report)</Text>
            </View>
            {exercisePlan.warnings.map((w, i) => (
              <View key={i} style={styles.warningRow}>
                <Text style={styles.warningBullet}>•</Text>
                <Text style={styles.warningText}>{w}</Text>
              </View>
            ))}
          </View>
        )}

        {exercisePlan.exercises.map((exercise, index) => (
          <View key={index} style={styles.exerciseCard}>
            <TouchableOpacity
              style={styles.checkboxContainer}
              onPress={() => toggleExerciseComplete(index)}
            >
              <View
                style={[
                  styles.checkbox,
                  completedExercises.has(index) && styles.checkboxChecked,
                ]}
              >
                {completedExercises.has(index) && (
                  <Ionicons name="checkmark" size={20} color="#fff" />
                )}
              </View>
            </TouchableOpacity>
            <View style={styles.exerciseContent}>
              <View style={styles.exerciseHeader}>
                <Text style={styles.exerciseName}>{exercise.name}</Text>
                {exercise.difficulty && (
                  <View
                    style={[
                      styles.difficultyBadge,
                      { backgroundColor: getDifficultyColor(exercise.difficulty) },
                    ]}
                  >
                    <Text style={styles.difficultyText}>
                      {exercise.difficulty}
                    </Text>
                  </View>
                )}
              </View>
              <Text style={styles.exerciseDescription}>{exercise.description}</Text>
              <View style={styles.exerciseStats}>
                <View style={styles.exerciseStat}>
                  <Ionicons name="time" size={16} color="#666" />
                  <Text style={styles.exerciseStatText}>
                    {exercise.duration_minutes} min
                  </Text>
                </View>
                <View style={styles.exerciseStat}>
                  <Ionicons name="flame" size={16} color="#FF5722" />
                  <Text style={styles.exerciseStatText}>
                    {exercise.calories_burned} cal
                  </Text>
                </View>
              </View>
              
              {/* Timer Section */}
              {activeTimer === index ? (
                <View style={styles.timerSection}>
                  <Text style={styles.timerText}>{formatTime(timeRemaining)}</Text>
                  <View style={styles.timerButtons}>
                    {timerInterval ? (
                      <TouchableOpacity style={styles.timerButton} onPress={pauseTimer}>
                        <Ionicons name="pause" size={20} color="#fff" />
                        <Text style={styles.timerButtonText}>Pause</Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity 
                        style={styles.timerButton} 
                        onPress={() => startTimer(index, exercise.duration_minutes)}
                      >
                        <Ionicons name="play" size={20} color="#fff" />
                        <Text style={styles.timerButtonText}>Resume</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity style={[styles.timerButton, styles.stopButton]} onPress={stopTimer}>
                      <Ionicons name="stop" size={20} color="#fff" />
                      <Text style={styles.timerButtonText}>Stop</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <TouchableOpacity
                  style={styles.startTimerButton}
                  onPress={() => startTimer(index, exercise.duration_minutes)}
                >
                  <Ionicons name="timer" size={24} color="#fff" />
                  <Text style={styles.startTimerText}>Start {exercise.duration_minutes} Min Timer</Text>
                </TouchableOpacity>
              )}
              
              {exercise.video_url && (
                <TouchableOpacity
                  style={styles.playButton}
                  onPress={() => openVideo(exercise)}
                >
                  <View style={styles.playIconContainer}>
                    <Ionicons name="play" size={24} color="#fff" />
                  </View>
                  <Text style={styles.playButtonText}>Watch Video Tutorial</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        ))}

        {exercisePlan.recommendations && (
          <View style={styles.recommendationsCard}>
            <Text style={styles.recommendationsTitle}>Recommendations</Text>
            <Text style={styles.recommendationsText}>{exercisePlan.recommendations}</Text>
          </View>
        )}

        <TouchableOpacity
          style={styles.regenerateButton}
          onPress={generateExercisePlan}
          disabled={generating}
        >
          {generating ? (
            <ActivityIndicator color="#4CAF50" />
          ) : (
            <>
              <Ionicons name="refresh" size={20} color="#4CAF50" />
              <Text style={styles.regenerateButtonText}>Regenerate Plan</Text>
            </>
          )}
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
  emptyContainer: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  emptyHeader: {
    padding: 24,
    paddingTop: 60,
    paddingBottom: 24,
  },
  emptyContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 24,
    marginBottom: 12,
  },
  emptyText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginBottom: 32,
    lineHeight: 24,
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
    marginBottom: 16,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  statBox: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    flex: 0.3,
  },
  statValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
  },
  statLabel: {
    fontSize: 12,
    color: '#fff',
    opacity: 0.9,
    marginTop: 4,
  },
  content: {
    padding: 24,
  },
  exerciseCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    flexDirection: 'row',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  checkboxContainer: {
    marginRight: 12,
  },
  checkbox: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#4CAF50',
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxChecked: {
    backgroundColor: '#4CAF50',
  },
  exerciseContent: {
    flex: 1,
  },
  exerciseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  exerciseName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    flex: 1,
  },
  difficultyBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  difficultyText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: 'bold',
    textTransform: 'uppercase',
  },
  exerciseDescription: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
    marginBottom: 12,
  },
  exerciseStats: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  exerciseStat: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 16,
  },
  exerciseStatText: {
    fontSize: 13,
    color: '#666',
    marginLeft: 4,
  },
  playButton: {
    backgroundColor: '#FF5722',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 30,
    marginTop: 16,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  playIconContainer: {
    backgroundColor: 'rgba(255,255,255,0.3)',
    borderRadius: 20,
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  playButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  startTimerButton: {
    backgroundColor: '#2196F3',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 30,
    marginTop: 12,
    marginBottom: 8,
  },
  startTimerText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  timerSection: {
    backgroundColor: '#E3F2FD',
    borderRadius: 12,
    padding: 16,
    marginTop: 12,
    marginBottom: 8,
    alignItems: 'center',
  },
  timerText: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#2196F3',
    marginBottom: 12,
  },
  timerButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  timerButton: {
    backgroundColor: '#2196F3',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
  stopButton: {
    backgroundColor: '#F44336',
  },
  timerButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 6,
  },
  videoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F5E9',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  videoButtonText: {
    color: '#4CAF50',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 6,
  },
  recommendationsCard: {
    backgroundColor: '#E8F5E9',
    borderRadius: 12,
    padding: 16,
    marginTop: 8,
    marginBottom: 16,
  },
  warningsCard: {
    backgroundColor: '#FFF3E0',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderLeftWidth: 4,
    borderLeftColor: '#E65100',
  },
  warningsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  warningsTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#E65100',
    marginLeft: 10,
    flex: 1,
  },
  warningRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  warningBullet: {
    color: '#E65100',
    fontWeight: 'bold',
    fontSize: 16,
    marginRight: 8,
    lineHeight: 20,
  },
  warningText: {
    fontSize: 14,
    color: '#333',
    lineHeight: 20,
    flex: 1,
  },
  recommendationsTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#4CAF50',
    marginBottom: 8,
  },
  recommendationsText: {
    fontSize: 14,
    color: '#333',
    lineHeight: 20,
  },
  generateButton: {
    backgroundColor: '#4CAF50',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
  },
  generateButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  regenerateButton: {
    backgroundColor: '#fff',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#4CAF50',
    marginBottom: 24,
  },
  regenerateButtonText: {
    color: '#4CAF50',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 8,
  },
});
