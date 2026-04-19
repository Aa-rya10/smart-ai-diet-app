import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';

const API_URL = Constants.expoConfig?.extra?.EXPO_PUBLIC_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL || '';

interface MealInfo {
  name: string;
  calories: number;
  protein?: number;
  carbs?: number;
  description: string;
}

interface DietPlanData {
  body_analysis?: string;
  breakfast: MealInfo;
  lunch: MealInfo;
  dinner: MealInfo;
  snacks?: MealInfo[];
  total_calories: number;
  warnings?: string[];
  recommendations?: string;
}

export default function DietScreen() {
  const [dietPlan, setDietPlan] = useState<DietPlanData | null>(null);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    loadDietPlan();
  }, []);

  // Auto-refresh when Diet tab becomes focused (e.g., after Customize Diet).
  useFocusEffect(
    useCallback(() => {
      loadDietPlan();
    }, [])
  );

  const loadDietPlan = async () => {
    setLoading(true);
    try {
      const userId = await AsyncStorage.getItem('userId');
      if (userId) {
        const response = await axios.get(`${API_URL}/api/diet-plan/${userId}`);
        setDietPlan(response.data.plan_data);
      }
    } catch (error: any) {
      if (error.response?.status !== 404) {
        console.error('Error loading diet plan:', error);
      }
    } finally {
      setLoading(false);
    }
  };

  const generateDietPlan = async () => {
    setGenerating(true);
    try {
      const userId = await AsyncStorage.getItem('userId');
      if (userId) {
        const response = await axios.post(`${API_URL}/api/diet-plan/${userId}`);
        setDietPlan(response.data.plan);
        Alert.alert('Success', 'Your personalized diet plan has been generated!');
      }
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to generate diet plan');
    } finally {
      setGenerating(false);
    }
  };

  const renderMeal = (title: string, meal: MealInfo, icon: string) => (
    <View style={styles.mealCard}>
      <View style={styles.mealHeader}>
        <Ionicons name={icon as any} size={28} color="#4CAF50" />
        <Text style={styles.mealTitle}>{title}</Text>
      </View>
      <Text style={styles.mealName}>{meal.name}</Text>
      <Text style={styles.mealDescription}>{meal.description}</Text>
      <View style={styles.nutritionRow}>
        <View style={styles.nutritionItem}>
          <Text style={styles.nutritionValue}>{meal.calories}</Text>
          <Text style={styles.nutritionLabel}>Calories</Text>
        </View>
        {meal.protein !== undefined && (
          <View style={styles.nutritionItem}>
            <Text style={styles.nutritionValue}>{meal.protein}g</Text>
            <Text style={styles.nutritionLabel}>Protein</Text>
          </View>
        )}
        {meal.carbs !== undefined && (
          <View style={styles.nutritionItem}>
            <Text style={styles.nutritionValue}>{meal.carbs}g</Text>
            <Text style={styles.nutritionLabel}>Carbs</Text>
          </View>
        )}
      </View>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4CAF50" />
      </View>
    );
  }

  if (!dietPlan) {
    return (
      <View style={styles.emptyContainer}>
        <LinearGradient colors={['#4CAF50', '#45a049']} style={styles.emptyHeader}>
          <Text style={styles.headerTitle}>Diet Plan</Text>
        </LinearGradient>
        <View style={styles.emptyContent}>
          <Ionicons name="restaurant-outline" size={80} color="#ccc" />
          <Text style={styles.emptyTitle}>No Diet Plan Yet</Text>
          <Text style={styles.emptyText}>
            Generate your personalized AI-powered diet plan based on your profile and goals.
          </Text>
          <TouchableOpacity
            style={styles.generateButton}
            onPress={generateDietPlan}
            disabled={generating}
          >
            {generating ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="sparkles" size={20} color="#fff" />
                <Text style={styles.generateButtonText}>Generate Diet Plan</Text>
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
        <Text style={styles.headerTitle}>Your Diet Plan</Text>
        <View style={styles.totalCalories}>
          <Text style={styles.totalCaloriesValue}>{dietPlan.total_calories}</Text>
          <Text style={styles.totalCaloriesLabel}>Total Daily Calories</Text>
        </View>
      </LinearGradient>

      <View style={styles.content}>
        {dietPlan.body_analysis && (
          <View style={styles.bodyAnalysisCard}>
            <View style={styles.bodyAnalysisHeader}>
              <Ionicons name="body" size={24} color="#2196F3" />
              <Text style={styles.bodyAnalysisTitle}>Body Type Analysis</Text>
            </View>
            <Text style={styles.bodyAnalysisText}>{dietPlan.body_analysis}</Text>
          </View>
        )}

        {dietPlan.warnings && dietPlan.warnings.length > 0 && (
          <View style={styles.warningsCard}>
            <View style={styles.warningsHeader}>
              <Ionicons name="warning" size={22} color="#E65100" />
              <Text style={styles.warningsTitle}>Health Warnings (from your report)</Text>
            </View>
            {dietPlan.warnings.map((w, i) => (
              <View key={i} style={styles.warningRow}>
                <Text style={styles.warningBullet}>•</Text>
                <Text style={styles.warningText}>{w}</Text>
              </View>
            ))}
          </View>
        )}
        
        {renderMeal('Breakfast', dietPlan.breakfast, 'sunny')}
        {renderMeal('Lunch', dietPlan.lunch, 'restaurant')}
        {renderMeal('Dinner', dietPlan.dinner, 'moon')}

        {dietPlan.snacks && dietPlan.snacks.length > 0 && (
          <View style={styles.snacksSection}>
            <Text style={styles.sectionTitle}>Healthy Snacks</Text>
            {dietPlan.snacks.map((snack, index) => (
              <View key={index} style={styles.snackCard}>
                <Ionicons name="nutrition" size={24} color="#4CAF50" />
                <View style={styles.snackInfo}>
                  <Text style={styles.snackName}>{snack.name}</Text>
                  <Text style={styles.snackDescription}>{snack.description}</Text>
                  <Text style={styles.snackCalories}>{snack.calories} cal</Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {dietPlan.recommendations && (
          <View style={styles.recommendationsCard}>
            <Text style={styles.recommendationsTitle}>Recommendations</Text>
            <Text style={styles.recommendationsText}>{dietPlan.recommendations}</Text>
          </View>
        )}

        <TouchableOpacity
          style={styles.customizeButton}
          onPress={() => router.push('/customize-diet')}
        >
          <Ionicons name="create" size={20} color="#fff" />
          <Text style={styles.customizeButtonText}>Customize Diet Plan</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.regenerateButton}
          onPress={generateDietPlan}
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
  totalCalories: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  totalCaloriesValue: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#fff',
  },
  totalCaloriesLabel: {
    fontSize: 14,
    color: '#fff',
    opacity: 0.9,
    marginTop: 4,
  },
  content: {
    padding: 24,
  },
  bodyAnalysisCard: {
    backgroundColor: '#E3F2FD',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderLeftWidth: 4,
    borderLeftColor: '#2196F3',
  },
  bodyAnalysisHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  bodyAnalysisTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2196F3',
    marginLeft: 12,
  },
  bodyAnalysisText: {
    fontSize: 15,
    color: '#333',
    lineHeight: 22,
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
  mealCard: {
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
  mealHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  mealTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginLeft: 12,
  },
  mealName: {
    fontSize: 20,
    fontWeight: '600',
    color: '#4CAF50',
    marginBottom: 8,
  },
  mealDescription: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
    marginBottom: 16,
  },
  nutritionRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
    paddingTop: 12,
  },
  nutritionItem: {
    alignItems: 'center',
  },
  nutritionValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  nutritionLabel: {
    fontSize: 12,
    color: '#999',
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 16,
  },
  snacksSection: {
    marginTop: 8,
  },
  snackCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 1,
  },
  snackInfo: {
    flex: 1,
    marginLeft: 12,
  },
  snackName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  snackDescription: {
    fontSize: 13,
    color: '#666',
    marginBottom: 4,
  },
  snackCalories: {
    fontSize: 13,
    color: '#4CAF50',
    fontWeight: '500',
  },
  recommendationsCard: {
    backgroundColor: '#E8F5E9',
    borderRadius: 12,
    padding: 16,
    marginTop: 8,
    marginBottom: 16,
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
  customizeButton: {
    backgroundColor: '#2196F3',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    elevation: 3,
  },
  customizeButtonText: {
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
