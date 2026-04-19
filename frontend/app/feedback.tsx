import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const API_URL =
  Constants.expoConfig?.extra?.EXPO_PUBLIC_BACKEND_URL ||
  process.env.EXPO_PUBLIC_BACKEND_URL ||
  '';

interface Feedback {
  _id: string;
  name: string;
  rating: number;
  comment: string;
  created_at: string;
  user_photo?: string | null;
}

export default function FeedbackScreen() {
  const insets = useSafeAreaInsets();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<Feedback[]>([]);
  const [total, setTotal] = useState(0);
  const [avgRating, setAvgRating] = useState(0);

  const loadFeedback = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/feedback`);
      setItems(response.data.items || []);
      setTotal(response.data.total || 0);
      setAvgRating(response.data.average_rating || 0);
    } catch (e) {
      // Non-fatal - just show empty state
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadFeedback();
    }, [])
  );

  const handleSubmit = async () => {
    if (rating === 0) {
      Alert.alert('Rating required', 'Please select a star rating.');
      return;
    }
    if (!comment.trim()) {
      Alert.alert('Comment required', 'Please write a short review.');
      return;
    }
    setSubmitting(true);
    try {
      const userId = await AsyncStorage.getItem('userId');
      await axios.post(`${API_URL}/api/feedback`, {
        user_id: userId,
        rating,
        comment: comment.trim(),
      });
      Alert.alert('Thank you!', 'Your feedback has been submitted.');
      setRating(0);
      setComment('');
      await loadFeedback();
    } catch (e: any) {
      Alert.alert('Error', e.response?.data?.detail || 'Failed to submit feedback');
    } finally {
      setSubmitting(false);
    }
  };

  const renderStars = (value: number, onPress?: (v: number) => void, size = 22) => (
    <View style={{ flexDirection: 'row' }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <TouchableOpacity
          key={n}
          disabled={!onPress}
          onPress={() => onPress && onPress(n)}
          hitSlop={onPress ? { top: 8, bottom: 8, left: 4, right: 4 } : undefined}
        >
          <Ionicons
            name={n <= value ? 'star' : 'star-outline'}
            size={size}
            color={n <= value ? '#FFB300' : '#bbb'}
            style={{ marginRight: 4 }}
          />
        </TouchableOpacity>
      ))}
    </View>
  );

  const formatDate = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return '';
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: '#f5f5f5' }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <LinearGradient colors={['#4CAF50', '#45a049']} style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Feedback & Reviews</Text>
        <View style={{ width: 40 }} />
      </LinearGradient>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadFeedback();
            }}
          />
        }
      >
        {/* Summary */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryLeft}>
            <Text style={styles.avgRating}>{avgRating ? avgRating.toFixed(1) : '—'}</Text>
            {renderStars(Math.round(avgRating), undefined, 16)}
            <Text style={styles.summarySub}>
              {total} {total === 1 ? 'review' : 'reviews'}
            </Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryRight}>
            <Ionicons name="people" size={28} color="#4CAF50" />
            <Text style={styles.summaryRightText}>
              Community reviews from real users
            </Text>
          </View>
        </View>

        {/* Submit form */}
        <View style={styles.formCard}>
          <Text style={styles.formTitle}>Share your experience</Text>
          <Text style={styles.formSubtitle}>Your feedback helps others</Text>

          <View style={styles.ratingRow}>
            <Text style={styles.label}>Your rating:</Text>
            {renderStars(rating, setRating, 28)}
          </View>

          <TextInput
            style={styles.textArea}
            placeholder="Write your review… (e.g., 'The AI diet plan is amazing!')"
            placeholderTextColor="#999"
            value={comment}
            onChangeText={setComment}
            multiline
            numberOfLines={4}
            maxLength={500}
          />
          <Text style={styles.charCount}>{comment.length}/500</Text>

          <TouchableOpacity
            style={[styles.submitBtn, (submitting || !rating || !comment.trim()) && styles.submitBtnDisabled]}
            onPress={handleSubmit}
            disabled={submitting || !rating || !comment.trim()}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="send" size={18} color="#fff" />
                <Text style={styles.submitBtnText}>Submit Feedback</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* Feedback list */}
        <Text style={styles.sectionTitle}>What others are saying</Text>
        {loading ? (
          <ActivityIndicator color="#4CAF50" style={{ marginTop: 20 }} />
        ) : items.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="chatbubbles-outline" size={48} color="#bbb" />
            <Text style={styles.emptyText}>No reviews yet. Be the first!</Text>
          </View>
        ) : (
          items.map((fb) => (
            <View key={fb._id} style={styles.feedbackCard}>
              <View style={styles.feedbackHeader}>
                <View style={styles.avatarCircle}>
                  <Text style={styles.avatarLetter}>
                    {(fb.name?.charAt(0) || 'U').toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={styles.feedbackName}>{fb.name}</Text>
                  <Text style={styles.feedbackDate}>{formatDate(fb.created_at)}</Text>
                </View>
                {renderStars(fb.rating, undefined, 14)}
              </View>
              <Text style={styles.feedbackComment}>{fb.comment}</Text>
            </View>
          ))
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingBottom: 14,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  summaryCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    marginBottom: 16,
  },
  summaryLeft: { flex: 1, alignItems: 'center' },
  avgRating: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#333',
  },
  summarySub: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
  },
  summaryDivider: {
    width: 1,
    height: 60,
    backgroundColor: '#eee',
    marginHorizontal: 12,
  },
  summaryRight: { flex: 1, alignItems: 'center' },
  summaryRightText: {
    fontSize: 12,
    color: '#666',
    marginTop: 6,
    textAlign: 'center',
  },
  formCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 18,
    marginBottom: 22,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
  },
  formTitle: { fontSize: 17, fontWeight: 'bold', color: '#333' },
  formSubtitle: { fontSize: 13, color: '#666', marginTop: 2, marginBottom: 14 },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  label: {
    fontSize: 14,
    color: '#333',
    marginRight: 12,
    fontWeight: '500',
  },
  textArea: {
    backgroundColor: '#f5f5f5',
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
    color: '#222',
    minHeight: 90,
    textAlignVertical: 'top',
  },
  charCount: {
    fontSize: 11,
    color: '#999',
    textAlign: 'right',
    marginTop: 4,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4CAF50',
    paddingVertical: 12,
    borderRadius: 24,
    marginTop: 12,
    gap: 6,
  },
  submitBtnDisabled: { backgroundColor: '#A5D6A7' },
  submitBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 15,
    marginLeft: 6,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 10,
  },
  emptyCard: {
    alignItems: 'center',
    padding: 28,
  },
  emptyText: {
    color: '#999',
    marginTop: 10,
    fontSize: 14,
  },
  feedbackCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 2,
  },
  feedbackHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  avatarCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#4CAF50',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarLetter: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  feedbackName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
  feedbackDate: {
    fontSize: 11,
    color: '#999',
    marginTop: 1,
  },
  feedbackComment: {
    fontSize: 14,
    color: '#444',
    lineHeight: 20,
  },
});
