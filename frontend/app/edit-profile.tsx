import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import axios from 'axios';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

const API_URL = Constants.expoConfig?.extra?.EXPO_PUBLIC_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL || '';

export default function EditProfileScreen() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [medicalIssues, setMedicalIssues] = useState('');
  const [photo, setPhoto] = useState('');
  const [medicalAnalysis, setMedicalAnalysis] = useState<any>(null);
  const [uploadingReport, setUploadingReport] = useState(false);

  useEffect(() => {
    loadUserData();
  }, []);

  const loadUserData = async () => {
    setLoading(true);
    try {
      const userId = await AsyncStorage.getItem('userId');
      if (userId) {
        const response = await axios.get(`${API_URL}/api/users/${userId}`);
        const user = response.data;
        setName(user.name || '');
        setAge(user.age?.toString() || '');
        setHeight(user.height?.toString() || '');
        setWeight(user.weight?.toString() || '');
        setMedicalIssues(user.medical_issues || '');
        setPhoto(user.photo || '');
        setMedicalAnalysis(user.medical_analysis || null);
      }
    } catch (error) {
      console.error('Error loading user:', error);
      Alert.alert('Error', 'Failed to load profile');
    } finally {
      setLoading(false);
    }
  };

  const pickImage = async (useCamera: boolean) => {
    try {
      const result = useCamera
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.5,
            base64: true,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.5,
            base64: true,
          });

      if (!result.canceled && result.assets[0].base64) {
        setPhoto(`data:image/jpeg;base64,${result.assets[0].base64}`);
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to pick image');
    }
  };

  const uriToBase64 = async (uri: string): Promise<string> => {
    const res = await fetch(uri);
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUrl = reader.result as string;
        resolve(dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  const uploadAndAnalyzeMedicalReport = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled || !result.assets || result.assets.length === 0) return;
      const asset = result.assets[0];

      setUploadingReport(true);
      const userId = await AsyncStorage.getItem('userId');
      if (!userId) {
        Alert.alert('Error', 'Please log in again');
        return;
      }

      const b64 = await uriToBase64(asset.uri);
      const isPdf =
        (asset.mimeType || '').toLowerCase().includes('pdf') ||
        (asset.name || '').toLowerCase().endsWith('.pdf');

      let response;
      if (isPdf) {
        response = await axios.post(`${API_URL}/api/analyze-medical-report-pdf`, {
          user_id: userId,
          pdf_base64: b64,
          file_name: asset.name || 'medical_report.pdf',
        });
      } else {
        response = await axios.post(`${API_URL}/api/analyze-medical-report`, {
          user_id: userId,
          report_image: b64,
        });
      }

      setMedicalAnalysis(response.data);
      Alert.alert(
        'Report Analyzed',
        'Your medical report has been analyzed. Regenerate your diet and exercise plans to get personalized warnings.'
      );
    } catch (e: any) {
      Alert.alert(
        'Error',
        e.response?.data?.detail || e.message || 'Failed to analyze medical report'
      );
    } finally {
      setUploadingReport(false);
    }
  };

  const clearMedicalAnalysis = async () => {
    try {
      const userId = await AsyncStorage.getItem('userId');
      if (!userId) return;
      await axios.put(`${API_URL}/api/users/${userId}`, {
        medical_analysis: null,
        medical_report: null,
        medical_report_type: null,
      });
      setMedicalAnalysis(null);
      Alert.alert('Removed', 'Medical report analysis cleared.');
    } catch (e) {
      Alert.alert('Error', 'Failed to clear analysis');
    }
  };

  const handleSave = async () => {
    if (!name || !age || !height || !weight) {
      Alert.alert('Error', 'Please fill in all required fields');
      return;
    }

    setSaving(true);
    try {
      const userId = await AsyncStorage.getItem('userId');
      if (!userId) return;

      const userData: any = {
        name,
        age: parseInt(age),
        height: parseFloat(height),
        weight: parseFloat(weight),
        medical_issues: medicalIssues,
        photo,
      };

      await axios.put(`${API_URL}/api/users/${userId}`, userData);
      
      Alert.alert('Success', 'Profile updated successfully!', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to update profile');
    } finally {
      setSaving(false);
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
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <LinearGradient colors={['#4CAF50', '#45a049']} style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Edit Profile</Text>
      </LinearGradient>

      <ScrollView style={styles.content}>
        <View style={styles.photoSection}>
          {photo ? (
            <Image source={{ uri: photo }} style={styles.photo} />
          ) : (
            <View style={styles.photoPlaceholder}>
              <Ionicons name="person" size={60} color="#999" />
            </View>
          )}
          <TouchableOpacity style={styles.changePhotoButton} onPress={() => pickImage(false)}>
            <Ionicons name="camera" size={20} color="#4CAF50" />
            <Text style={styles.changePhotoText}>Change Photo</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.form}>
          <Text style={styles.label}>Name</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="Full Name"
            placeholderTextColor="#999"
          />

          <Text style={styles.label}>Age</Text>
          <TextInput
            style={styles.input}
            value={age}
            onChangeText={setAge}
            placeholder="Age"
            keyboardType="numeric"
            placeholderTextColor="#999"
          />

          <Text style={styles.label}>Height (cm)</Text>
          <TextInput
            style={styles.input}
            value={height}
            onChangeText={setHeight}
            placeholder="Height in cm"
            keyboardType="decimal-pad"
            placeholderTextColor="#999"
          />

          <Text style={styles.label}>Weight (kg)</Text>
          <TextInput
            style={styles.input}
            value={weight}
            onChangeText={setWeight}
            placeholder="Weight in kg"
            keyboardType="decimal-pad"
            placeholderTextColor="#999"
          />

          <Text style={styles.label}>Medical Issues (Optional)</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={medicalIssues}
            onChangeText={setMedicalIssues}
            placeholder="Any medical conditions or allergies"
            multiline
            numberOfLines={3}
            placeholderTextColor="#999"
          />

          {/* Medical Report Section */}
          <View style={styles.reportSection}>
            <View style={styles.reportHeaderRow}>
              <Ionicons name="document-attach" size={20} color="#4CAF50" />
              <Text style={styles.reportHeaderText}>Medical Report Analysis</Text>
            </View>
            <Text style={styles.reportHelp}>
              Upload a blood test, prescription, or doctor's report (Image or PDF). Our AI will extract health findings and add personalized warnings to your Diet & Exercise plans.
            </Text>

            {medicalAnalysis ? (
              <View style={styles.analysisCard}>
                <View style={styles.analysisHeaderRow}>
                  <Ionicons name="checkmark-circle" size={18} color="#4CAF50" />
                  <Text style={styles.analysisHeaderText}>Report Analyzed</Text>
                </View>
                {!!medicalAnalysis.recommendations && (
                  <Text style={styles.analysisText} numberOfLines={4}>
                    {medicalAnalysis.recommendations}
                  </Text>
                )}
                {Array.isArray(medicalAnalysis.warnings) && medicalAnalysis.warnings.length > 0 && (
                  <View style={{ marginTop: 8 }}>
                    <Text style={styles.analysisSubTitle}>Warnings:</Text>
                    {medicalAnalysis.warnings.slice(0, 4).map((w: string, i: number) => (
                      <Text key={i} style={styles.analysisBullet}>• {w}</Text>
                    ))}
                  </View>
                )}
                <View style={styles.reportActionRow}>
                  <TouchableOpacity
                    style={styles.reportActionBtn}
                    onPress={uploadAndAnalyzeMedicalReport}
                    disabled={uploadingReport}
                  >
                    <Ionicons name="refresh" size={16} color="#4CAF50" />
                    <Text style={styles.reportActionText}>Replace Report</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.reportActionBtn, { borderColor: '#F44336' }]}
                    onPress={clearMedicalAnalysis}
                    disabled={uploadingReport}
                  >
                    <Ionicons name="trash" size={16} color="#F44336" />
                    <Text style={[styles.reportActionText, { color: '#F44336' }]}>
                      Remove
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <TouchableOpacity
                style={styles.uploadReportButton}
                onPress={uploadAndAnalyzeMedicalReport}
                disabled={uploadingReport}
              >
                {uploadingReport ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <>
                    <Ionicons name="cloud-upload" size={20} color="#fff" />
                    <Text style={styles.uploadReportText}>Upload & Analyze Report</Text>
                  </>
                )}
              </TouchableOpacity>
            )}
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
                <Text style={styles.saveButtonText}>Save Changes</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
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
  },
  photoSection: {
    alignItems: 'center',
    paddingVertical: 32,
    backgroundColor: '#fff',
    marginBottom: 16,
  },
  photo: {
    width: 120,
    height: 120,
    borderRadius: 60,
    marginBottom: 16,
  },
  photoPlaceholder: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#e0e0e0',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  changePhotoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#4CAF50',
  },
  changePhotoText: {
    color: '#4CAF50',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 8,
  },
  form: {
    backgroundColor: '#fff',
    padding: 20,
    marginBottom: 100,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
    marginTop: 12,
  },
  input: {
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  saveButton: {
    backgroundColor: '#4CAF50',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
    elevation: 3,
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  reportSection: {
    marginTop: 24,
    padding: 16,
    backgroundColor: '#F1F8E9',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#C8E6C9',
  },
  reportHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  reportHeaderText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#2E7D32',
    marginLeft: 8,
  },
  reportHelp: {
    fontSize: 13,
    color: '#555',
    lineHeight: 19,
    marginBottom: 12,
  },
  uploadReportButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4CAF50',
    paddingVertical: 14,
    borderRadius: 24,
    gap: 8,
  },
  uploadReportText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
    marginLeft: 6,
  },
  analysisCard: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#C8E6C9',
  },
  analysisHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  analysisHeaderText: {
    marginLeft: 6,
    fontSize: 14,
    fontWeight: '700',
    color: '#2E7D32',
  },
  analysisText: {
    fontSize: 13,
    color: '#333',
    lineHeight: 18,
  },
  analysisSubTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#E65100',
    marginBottom: 4,
  },
  analysisBullet: {
    fontSize: 13,
    color: '#444',
    lineHeight: 18,
  },
  reportActionRow: {
    flexDirection: 'row',
    marginTop: 10,
    gap: 10,
  },
  reportActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#4CAF50',
    backgroundColor: '#fff',
  },
  reportActionText: {
    color: '#4CAF50',
    fontSize: 13,
    fontWeight: '600',
    marginLeft: 4,
  },
});
