import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

const API_URL = Constants.expoConfig?.extra?.EXPO_PUBLIC_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL || '';

interface MealInfo {
  name: string;
  calories: number;
  protein?: number;
  carbs?: number;
  description: string;
}

export default function CustomizeDietScreen() {
  const params = useLocalSearchParams();
  const planId = params.planId as string;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showTips, setShowTips] = useState(true);
  const [breakfast, setBreakfast] = useState<MealInfo>({
    name: '',
    calories: 0,
    protein: 0,
    carbs: 0,
    description: '',
  });
  const [lunch, setLunch] = useState<MealInfo>({
    name: '',
    calories: 0,
    protein: 0,
    carbs: 0,
    description: '',
  });
  const [dinner, setDinner] = useState<MealInfo>({
    name: '',
    calories: 0,
    protein: 0,
    carbs: 0,
    description: '',
  });
  const [recommendations, setRecommendations] = useState('');

  useEffect(() => {
    loadDietPlan();
  }, []);

  const loadDietPlan = async () => {
    setLoading(true);
    try {
      const userId = await AsyncStorage.getItem('userId');
      if (userId) {
        const response = await axios.get(`${API_URL}/api/diet-plan/${userId}`);
        const plan = response.data.plan_data;
        
        setBreakfast(plan.breakfast || {});
        setLunch(plan.lunch || {});
        setDinner(plan.dinner || {});
        setRecommendations(plan.recommendations || '');
      }
    } catch (error) {
      console.error('Error loading diet plan:', error);
      Alert.alert('Error', 'Failed to load diet plan');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const userId = await AsyncStorage.getItem('userId');
      if (!userId) return;

      const totalCalories = breakfast.calories + lunch.calories + dinner.calories;

      const customPlan = {
        breakfast,
        lunch,
        dinner,
        total_calories: totalCalories,
        recommendations,
      };

      // Get the plan ID from current diet plan
      const currentPlan = await axios.get(`${API_URL}/api/diet-plan/${userId}`);
      const planId = currentPlan.data._id;

      await axios.put(`${API_URL}/api/diet-plan/${planId}`, customPlan);
      
      Alert.alert('Success', 'Your custom diet plan has been saved!', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to save diet plan');
    } finally {
      setSaving(false);
    }
  };

  const updateMeal = (meal: 'breakfast' | 'lunch' | 'dinner', field: keyof MealInfo, value: any) => {
    const setter = meal === 'breakfast' ? setBreakfast : meal === 'lunch' ? setLunch : setDinner;
    const current = meal === 'breakfast' ? breakfast : meal === 'lunch' ? lunch : dinner;
    
    setter({ ...current, [field]: value });
  };

  const aiLookupNutrition = async (mealType: 'breakfast' | 'lunch' | 'dinner') => {
    const currentMeal = mealType === 'breakfast' ? breakfast : mealType === 'lunch' ? lunch : dinner;
    
    if (!currentMeal.name || currentMeal.name.trim() === '') {
      Alert.alert('Error', 'Please enter a dish name first');
      return;
    }

    setLoading(true);
    try {
      const userId = await AsyncStorage.getItem('userId');
      
      // Call AI to get nutrition info
      const response = await axios.post(`${API_URL}/api/nutrition-lookup`, {
        user_id: userId,
        dish_name: currentMeal.name,
      });

      const nutritionData = response.data;
      
      // Update the meal with AI data
      const setter = mealType === 'breakfast' ? setBreakfast : mealType === 'lunch' ? setLunch : setDinner;
      setter({
        name: currentMeal.name,
        description: nutritionData.description || nutritionData.recipe || '',
        calories: nutritionData.calories || 0,
        protein: nutritionData.protein || 0,
        carbs: nutritionData.carbs || 0,
      });

      Alert.alert('Success', `Nutrition info for "${currentMeal.name}" has been added!`);
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to lookup nutrition info');
    } finally {
      setLoading(false);
    }
  };

  const renderMealEditor = (title: string, meal: MealInfo, mealType: 'breakfast' | 'lunch' | 'dinner', icon: string) => (
    <View style={styles.mealCard}>
      <View style={styles.mealHeader}>
        <Ionicons name={icon as any} size={24} color="#4CAF50" />
        <Text style={styles.mealTitle}>{title}</Text>
      </View>
      
      <View style={styles.nameInputContainer}>
        <TextInput
          style={[styles.input, styles.nameInput]}
          placeholder="Meal Name (e.g., Oatmeal with berries)"
          value={meal.name}
          onChangeText={(value) => updateMeal(mealType, 'name', value)}
          placeholderTextColor="#999"
        />
        <TouchableOpacity
          style={styles.aiLookupButton}
          onPress={() => aiLookupNutrition(mealType)}
        >
          <Ionicons name="sparkles" size={18} color="#fff" />
          <Text style={styles.aiLookupText}>Get Info</Text>
        </TouchableOpacity>
      </View>
      
      <TextInput
        style={[styles.input, styles.textArea]}
        placeholder="Description (e.g., Whole grain oats topped with fresh blueberries and honey)"
        value={meal.description}
        onChangeText={(value) => updateMeal(mealType, 'description', value)}
        multiline
        numberOfLines={3}
        placeholderTextColor="#999"
      />
      
      <View style={styles.nutritionInputs}>
        <View style={styles.nutritionInput}>
          <Text style={styles.nutritionLabel}>Calories</Text>
          <TextInput
            style={styles.smallInput}
            placeholder="350"
            value={meal.calories?.toString()}
            onChangeText={(value) => updateMeal(mealType, 'calories', parseInt(value) || 0)}
            keyboardType="numeric"
            placeholderTextColor="#999"
          />
        </View>
        <View style={styles.nutritionInput}>
          <Text style={styles.nutritionLabel}>Protein (g)</Text>
          <TextInput
            style={styles.smallInput}
            placeholder="15"
            value={meal.protein?.toString()}
            onChangeText={(value) => updateMeal(mealType, 'protein', parseInt(value) || 0)}
            keyboardType="numeric"
            placeholderTextColor="#999"
          />
        </View>
        <View style={styles.nutritionInput}>
          <Text style={styles.nutritionLabel}>Carbs (g)</Text>
          <TextInput
            style={styles.smallInput}
            placeholder="45"
            value={meal.carbs?.toString()}
            onChangeText={(value) => updateMeal(mealType, 'carbs', parseInt(value) || 0)}
            keyboardType="numeric"
            placeholderTextColor="#999"
          />
        </View>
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

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <LinearGradient colors={['#4CAF50', '#45a049']} style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Customize Diet Plan</Text>
      </LinearGradient>

      <ScrollView style={styles.content}>
        {/* Helpful Tips */}
        {showTips && (
          <View style={styles.tipsCard}>
            <View style={styles.tipsHeader}>
              <Ionicons name="bulb" size={24} color="#FF9800" />
              <Text style={styles.tipsTitle}>Nutrition Guide</Text>
              <TouchableOpacity onPress={() => setShowTips(false)}>
                <Ionicons name="close" size={20} color="#999" />
              </TouchableOpacity>
            </View>
            <Text style={styles.tipsText}>
              <Text style={styles.tipsBold}>Daily Recommendations:{'\n'}</Text>
              • Calories: 1,500-2,500 (varies by activity){'\n'}
              • Protein: 50-150g (muscle building){'\n'}
              • Carbs: 200-300g (energy){'\n\n'}
              <Text style={styles.tipsBold}>Don't know what to enter?{'\n'}</Text>
              Use the AI-generated values as a starting point, or tap "Regenerate Plan" on the Diet tab for new suggestions!
            </Text>
          </View>
        )}

        {renderMealEditor('Breakfast', breakfast, 'breakfast', 'sunny')}
        {renderMealEditor('Lunch', lunch, 'lunch', 'restaurant')}
        {renderMealEditor('Dinner', dinner, 'dinner', 'moon')}

        <View style={styles.recommendationsCard}>
          <Text style={styles.sectionTitle}>Notes & Recommendations</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            placeholder="Add your personal notes or recommendations..."
            value={recommendations}
            onChangeText={setRecommendations}
            multiline
            numberOfLines={4}
            placeholderTextColor="#999"
          />
        </View>

        <View style={styles.totalCalories}>
          <Text style={styles.totalCaloriesLabel}>Total Daily Calories</Text>
          <Text style={styles.totalCaloriesValue}>
            {breakfast.calories + lunch.calories + dinner.calories}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.saveButton}
          onPress={handleSave}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Ionicons name="checkmark-circle" size={20} color="#fff" />
              <Text style={styles.saveButtonText}>Save Custom Plan</Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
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
    paddingTop: 50,
    paddingBottom: 20,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: {
    marginRight: 16,
    padding: 4,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
  },
  content: {
    flex: 1,
    padding: 20,
  },
  tipsCard: {
    backgroundColor: '#FFF8E1',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#FFD54F',
  },
  tipsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  tipsTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#F57C00',
    flex: 1,
    marginLeft: 8,
  },
  tipsText: {
    fontSize: 13,
    color: '#666',
    lineHeight: 20,
  },
  tipsBold: {
    fontWeight: 'bold',
    color: '#333',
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
    marginBottom: 16,
  },
  mealTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginLeft: 12,
  },
  nameInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  nameInput: {
    flex: 1,
    marginBottom: 0,
    marginRight: 8,
  },
  aiLookupButton: {
    backgroundColor: '#9C27B0',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 10,
  },
  aiLookupText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: 'bold',
    marginLeft: 4,
  },
  input: {
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  nutritionInputs: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  nutritionInput: {
    flex: 0.32,
  },
  nutritionLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 6,
    fontWeight: '500',
  },
  smallInput: {
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    padding: 10,
    fontSize: 15,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    textAlign: 'center',
  },
  recommendationsCard: {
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
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 12,
  },
  totalCalories: {
    backgroundColor: '#E8F5E9',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    alignItems: 'center',
  },
  totalCaloriesLabel: {
    fontSize: 14,
    color: '#666',
    marginBottom: 8,
  },
  totalCaloriesValue: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#4CAF50',
  },
  saveButton: {
    backgroundColor: '#4CAF50',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 32,
    elevation: 3,
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 8,
  },
});
