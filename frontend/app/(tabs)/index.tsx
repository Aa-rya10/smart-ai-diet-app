import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Image,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';

const API_URL = Constants.expoConfig?.extra?.EXPO_PUBLIC_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL || '';

export default function HomeScreen() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [dietPlan, setDietPlan] = useState<any>(null);
  const [exercisePlan, setExercisePlan] = useState<any>(null);
  const [currentWeight, setCurrentWeight] = useState<number>(0);
  const [bmi, setBmi] = useState<number>(0);
  const [bmiCategory, setBmiCategory] = useState<string>('');

  useEffect(() => {
    loadUserData();
  }, []);

  // Re-load whenever the Home tab becomes focused, so changes from Track
  // or Customize Diet reflect automatically without a manual reload.
  useFocusEffect(
    useCallback(() => {
      loadUserData();
    }, [])
  );

  const calculateBMI = (weight: number, heightCm: number) => {
    const heightM = heightCm / 100;
    const calculatedBMI = weight / (heightM * heightM);
    return calculatedBMI;
  };

  const getBMICategory = (bmi: number) => {
    if (bmi < 18.5) return 'Underweight';
    if (bmi < 25) return 'Normal';
    if (bmi < 30) return 'Overweight';
    return 'Obese';
  };

  const getBMIColor = (bmi: number) => {
    if (bmi < 18.5) return '#FF9800';
    if (bmi < 25) return '#4CAF50';
    if (bmi < 30) return '#FF9800';
    return '#F44336';
  };

  const loadUserData = async () => {
    try {
      const userId = await AsyncStorage.getItem('userId');
      if (userId) {
        const userResponse = await axios.get(`${API_URL}/api/users/${userId}`);
        setUser(userResponse.data);

        // Get latest weight from health tracking
        try {
          const healthResponse = await axios.get(`${API_URL}/api/health-tracking/${userId}`);
          const weightLogs = healthResponse.data.weight_logs;
          if (weightLogs && weightLogs.length > 0) {
            // Get most recent weight
            const latestWeight = weightLogs[weightLogs.length - 1].weight;
            setCurrentWeight(latestWeight);
            
            // Calculate BMI
            const calculatedBMI = calculateBMI(latestWeight, userResponse.data.height);
            setBmi(calculatedBMI);
            setBmiCategory(getBMICategory(calculatedBMI));
          } else {
            // Use initial weight if no tracking yet
            setCurrentWeight(userResponse.data.weight);
            const calculatedBMI = calculateBMI(userResponse.data.weight, userResponse.data.height);
            setBmi(calculatedBMI);
            setBmiCategory(getBMICategory(calculatedBMI));
          }
        } catch (error) {
          // Use initial weight on error
          setCurrentWeight(userResponse.data.weight);
          const calculatedBMI = calculateBMI(userResponse.data.weight, userResponse.data.height);
          setBmi(calculatedBMI);
          setBmiCategory(getBMICategory(calculatedBMI));
        }

        // Try to load existing plans
        try {
          const dietResponse = await axios.get(`${API_URL}/api/diet-plan/${userId}`);
          setDietPlan(dietResponse.data);
        } catch (error) {
          // No diet plan yet
        }

        try {
          const exerciseResponse = await axios.get(`${API_URL}/api/exercise-plan/${userId}`);
          setExercisePlan(exerciseResponse.data);
        } catch (error) {
          // No exercise plan yet
        }
      }
    } catch (error) {
      console.error('Error loading user data:', error);
    } finally {
      setLoading(false);
    }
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
      <LinearGradient
        colors={['#4CAF50', '#45a049']}
        style={styles.header}
      >
        <View style={styles.headerContent}>
          {user?.photo && (
            <Image source={{ uri: user.photo }} style={styles.avatar} />
          )}
          <View style={styles.headerText}>
            <Text style={styles.greeting}>Hello,</Text>
            <Text style={styles.userName}>{user?.name || 'User'}</Text>
          </View>
        </View>
      </LinearGradient>

      <View style={styles.content}>
        <Text style={styles.sectionTitle}>Quick Stats</Text>
        <View style={styles.statsContainer}>
          <View style={styles.statCard}>
            <Ionicons name="scale" size={32} color="#4CAF50" />
            <Text style={styles.statValue}>{currentWeight || user?.weight} kg</Text>
            <Text style={styles.statLabel}>Current Weight</Text>
          </View>
          <View style={styles.statCard}>
            <Ionicons name="resize" size={32} color="#4CAF50" />
            <Text style={styles.statValue}>{user?.height} cm</Text>
            <Text style={styles.statLabel}>Height</Text>
          </View>
          <View style={styles.statCard}>
            <Ionicons name="calendar" size={32} color="#4CAF50" />
            <Text style={styles.statValue}>{user?.age}</Text>
            <Text style={styles.statLabel}>Age</Text>
          </View>
        </View>

        {/* BMI Card */}
        {bmi > 0 && (
          <View style={[styles.bmiCard, { borderLeftColor: getBMIColor(bmi) }]}>
            <View style={styles.bmiHeader}>
              <Ionicons name="fitness" size={28} color={getBMIColor(bmi)} />
              <Text style={styles.bmiTitle}>Body Mass Index (BMI)</Text>
            </View>
            <View style={styles.bmiContent}>
              <Text style={[styles.bmiValue, { color: getBMIColor(bmi) }]}>
                {bmi.toFixed(1)}
              </Text>
              <View style={[styles.bmiCategoryBadge, { backgroundColor: getBMIColor(bmi) }]}>
                <Text style={styles.bmiCategoryText}>{bmiCategory}</Text>
              </View>
            </View>
            <Text style={styles.bmiDescription}>
              {bmiCategory === 'Normal' 
                ? '✓ You have a healthy BMI. Keep it up!'
                : bmiCategory === 'Underweight'
                ? 'Consider gaining weight through a balanced diet.'
                : bmiCategory === 'Overweight'
                ? 'Focus on gradual weight loss through diet and exercise.'
                : 'Consult a healthcare professional for guidance.'}
            </Text>
          </View>
        )}

        <Text style={styles.sectionTitle}>Your Plans</Text>
        <View style={styles.plansContainer}>
          <View style={styles.planCard}>
            <Ionicons name="restaurant" size={40} color="#4CAF50" />
            <Text style={styles.planTitle}>Diet Plan</Text>
            <Text style={styles.planStatus}>
              {dietPlan ? 'Active' : 'Not Generated'}
            </Text>
          </View>
          <View style={styles.planCard}>
            <Ionicons name="barbell" size={40} color="#4CAF50" />
            <Text style={styles.planTitle}>Exercise Plan</Text>
            <Text style={styles.planStatus}>
              {exercisePlan ? 'Active' : 'Not Generated'}
            </Text>
          </View>
        </View>

        {user?.dietary_preferences && user.dietary_preferences.length > 0 && (
          <View>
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

        {user?.medical_issues && (
          <View>
            <Text style={styles.sectionTitle}>Medical Notes</Text>
            <View style={styles.medicalCard}>
              <Text style={styles.medicalText}>{user.medical_issues}</Text>
            </View>
          </View>
        )}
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
    paddingBottom: 32,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 70,
    height: 70,
    borderRadius: 35,
    marginRight: 16,
    borderWidth: 3,
    borderColor: '#fff',
  },
  headerText: {
    flex: 1,
  },
  greeting: {
    color: '#fff',
    fontSize: 16,
    opacity: 0.9,
  },
  userName: {
    color: '#fff',
    fontSize: 28,
    fontWeight: 'bold',
  },
  content: {
    padding: 24,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 16,
    marginTop: 8,
  },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  statCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    flex: 0.31,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  statValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 8,
  },
  statLabel: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
    textAlign: 'center',
  },
  bmiCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    borderLeftWidth: 6,
  },
  bmiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  bmiTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginLeft: 12,
  },
  bmiContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  bmiValue: {
    fontSize: 48,
    fontWeight: 'bold',
  },
  bmiCategoryBadge: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  bmiCategoryText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  bmiDescription: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
    marginTop: 8,
  },
  plansContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  planCard: {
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
  planTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginTop: 12,
  },
  planStatus: {
    fontSize: 14,
    color: '#666',
    marginTop: 4,
  },
  preferencesContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 24,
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
  medicalCard: {
    backgroundColor: '#FFF3E0',
    padding: 16,
    borderRadius: 12,
    marginBottom: 24,
  },
  medicalText: {
    color: '#F57C00',
    fontSize: 14,
    lineHeight: 20,
  },
});
