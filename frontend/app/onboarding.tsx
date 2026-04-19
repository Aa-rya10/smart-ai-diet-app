import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Image,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';

const API_URL = Constants.expoConfig?.extra?.EXPO_PUBLIC_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL || '';

const DIETARY_OPTIONS = [
  'Vegetarian',
  'Vegan',
  'Gluten-Free',
  'Keto',
  'Low-Carb',
  'High-Protein',
];

export default function Onboarding() {
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [age, setAge] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [medicalIssues, setMedicalIssues] = useState('');
  const [customPreference, setCustomPreference] = useState('');
  const [selectedPreferences, setSelectedPreferences] = useState<string[]>([]);
  const [photo, setPhoto] = useState('');
  const [loading, setLoading] = useState(false);
  // Medical Report state
  const [medicalReportBase64, setMedicalReportBase64] = useState('');
  const [medicalReportType, setMedicalReportType] = useState<'image' | 'pdf' | ''>('');
  const [medicalReportName, setMedicalReportName] = useState('');
  const [analyzingReport, setAnalyzingReport] = useState(false);
  const [medicalAnalysis, setMedicalAnalysis] = useState<any>(null);

  const requestPermissions = async () => {
    const { status: cameraStatus } = await ImagePicker.requestCameraPermissionsAsync();
    const { status: mediaStatus } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    
    if (cameraStatus !== 'granted' || mediaStatus !== 'granted') {
      Alert.alert('Permission Required', 'Please grant camera and photo library permissions.');
      return false;
    }
    return true;
  };

  const pickImage = async (useCamera: boolean) => {
    const hasPermission = await requestPermissions();
    if (!hasPermission) return;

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

  const togglePreference = (pref: string) => {
    if (selectedPreferences.includes(pref)) {
      setSelectedPreferences(selectedPreferences.filter((p) => p !== pref));
    } else {
      setSelectedPreferences([...selectedPreferences, pref]);
    }
  };

  // Helper to convert any file URI (web/native) to base64 via fetch + FileReader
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

  const pickMedicalReportImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.7,
        base64: true,
      });
      if (!result.canceled && result.assets[0].base64) {
        setMedicalReportBase64(result.assets[0].base64);
        setMedicalReportType('image');
        setMedicalReportName(result.assets[0].fileName || 'medical_report.jpg');
        setMedicalAnalysis(null);
      }
    } catch (e) {
      Alert.alert('Error', 'Failed to select image');
    }
  };

  const pickMedicalReportDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled || !result.assets || result.assets.length === 0) return;
      const asset = result.assets[0];
      const b64 = await uriToBase64(asset.uri);
      const isPdf = (asset.mimeType || '').toLowerCase().includes('pdf') ||
        (asset.name || '').toLowerCase().endsWith('.pdf');
      setMedicalReportBase64(b64);
      setMedicalReportType(isPdf ? 'pdf' : 'image');
      setMedicalReportName(asset.name || (isPdf ? 'medical_report.pdf' : 'medical_report'));
      setMedicalAnalysis(null);
    } catch (e: any) {
      Alert.alert('Error', 'Failed to pick document: ' + (e.message || ''));
    }
  };

  const clearMedicalReport = () => {
    setMedicalReportBase64('');
    setMedicalReportType('');
    setMedicalReportName('');
    setMedicalAnalysis(null);
  };

  const handleNext = () => {
    if (step === 1 && (!name || !email || !password)) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }
    if (step === 1 && password.length < 6) {
      Alert.alert('Error', 'Password must be at least 6 characters');
      return;
    }
    if (step === 2 && !photo) {
      Alert.alert('Error', 'Please upload a photo');
      return;
    }
    if (step === 3 && (!age || !height || !weight)) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }
    if (step < 5) {
      setStep(step + 1);
    } else {
      handleSubmit();
    }
  };

  const handleSubmit = async () => {
    setLoading(true);
    try {
      const preferences = [...selectedPreferences];
      if (customPreference) {
        preferences.push(customPreference);
      }

      const userData = {
        name,
        email,
        password,
        photo,
        age: parseInt(age),
        height: parseFloat(height),
        weight: parseFloat(weight),
        medical_issues: medicalIssues,
        dietary_preferences: preferences,
      };

      const response = await axios.post(`${API_URL}/api/users`, userData);

      if (response.data.id) {
        const userId = response.data.id;
        await AsyncStorage.setItem('userId', userId);

        // If a medical report was provided, analyze it before entering the app
        if (medicalReportBase64 && medicalReportType) {
          try {
            setAnalyzingReport(true);
            if (medicalReportType === 'pdf') {
              await axios.post(`${API_URL}/api/analyze-medical-report-pdf`, {
                user_id: userId,
                pdf_base64: medicalReportBase64,
                file_name: medicalReportName,
              });
            } else {
              await axios.post(`${API_URL}/api/analyze-medical-report`, {
                user_id: userId,
                report_image: medicalReportBase64,
              });
            }
          } catch (err) {
            // Non-fatal: still proceed to the app
            console.warn('Medical report analysis failed at signup:', err);
          } finally {
            setAnalyzingReport(false);
          }
        }

        Alert.alert('Success', 'Profile created successfully!', [
          { text: 'OK', onPress: () => router.replace('/(tabs)') },
        ]);
      }
    } catch (error: any) {
      if (error.response?.data?.detail === 'User already exists') {
        // Automatically try to log in with the provided credentials
        try {
          const loginRes = await axios.post(`${API_URL}/api/login`, { email, password });
          if (loginRes.data?.id) {
            await AsyncStorage.setItem('userId', loginRes.data.id);
            Alert.alert('Welcome back!', 'You already have an account — logged in successfully.', [
              { text: 'OK', onPress: () => router.replace('/(tabs)') },
            ]);
            return;
          }
        } catch {
          // login failed → wrong password for existing account
        }
        Alert.alert(
          'Account Exists',
          'An account with this email already exists. Please use a different email or go to the Login screen.',
          [
            { text: 'OK' },
            { text: 'Go to Login', onPress: () => router.replace('/login') },
          ]
        );
      } else {
        Alert.alert('Error', error.response?.data?.detail || 'Failed to create profile');
      }
    } finally {
      setLoading(false);
      setAnalyzingReport(false);
    }
  };

  const renderStep = () => {
    switch (step) {
      case 1:
        return (
          <View style={styles.stepContainer}>
            <Text style={styles.stepTitle}>Basic Information</Text>
            <TextInput
              style={styles.input}
              placeholder="Full Name"
              value={name}
              onChangeText={setName}
              placeholderTextColor="#999"
            />
            <TextInput
              style={styles.input}
              placeholder="Email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholderTextColor="#999"
            />
            <TextInput
              style={styles.input}
              placeholder="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholderTextColor="#999"
            />
          </View>
        );
      case 2:
        return (
          <View style={styles.stepContainer}>
            <Text style={styles.stepTitle}>Upload Your Photo</Text>
            {photo ? (
              <Image source={{ uri: photo }} style={styles.photoPreview} />
            ) : (
              <View style={styles.photoPlaceholder}>
                <Text style={styles.photoPlaceholderText}>No photo selected</Text>
              </View>
            )}
            <TouchableOpacity style={styles.photoButton} onPress={() => pickImage(true)}>
              <Text style={styles.photoButtonText}>Take Photo</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.photoButton} onPress={() => pickImage(false)}>
              <Text style={styles.photoButtonText}>Choose from Gallery</Text>
            </TouchableOpacity>
          </View>
        );
      case 3:
        return (
          <View style={styles.stepContainer}>
            <Text style={styles.stepTitle}>Health Information</Text>
            <TextInput
              style={styles.input}
              placeholder="Age"
              value={age}
              onChangeText={setAge}
              keyboardType="numeric"
              placeholderTextColor="#999"
            />
            <TextInput
              style={styles.input}
              placeholder="Height (cm)"
              value={height}
              onChangeText={setHeight}
              keyboardType="decimal-pad"
              placeholderTextColor="#999"
            />
            <TextInput
              style={styles.input}
              placeholder="Weight (kg)"
              value={weight}
              onChangeText={setWeight}
              keyboardType="decimal-pad"
              placeholderTextColor="#999"
            />
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Medical Issues (optional)"
              value={medicalIssues}
              onChangeText={setMedicalIssues}
              multiline
              numberOfLines={3}
              placeholderTextColor="#999"
            />
          </View>
        );
      case 4:
        return (
          <View style={styles.stepContainer}>
            <Text style={styles.stepTitle}>Dietary Preferences</Text>
            <View style={styles.preferencesContainer}>
              {DIETARY_OPTIONS.map((pref) => (
                <TouchableOpacity
                  key={pref}
                  style={[
                    styles.preferenceChip,
                    selectedPreferences.includes(pref) && styles.preferenceChipSelected,
                  ]}
                  onPress={() => togglePreference(pref)}
                >
                  <Text
                    style={[
                      styles.preferenceChipText,
                      selectedPreferences.includes(pref) && styles.preferenceChipTextSelected,
                    ]}
                  >
                    {pref}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.input}
              placeholder="Other preferences (optional)"
              value={customPreference}
              onChangeText={setCustomPreference}
              placeholderTextColor="#999"
            />
          </View>
        );
      case 5:
        return (
          <View style={styles.stepContainer}>
            <Text style={styles.stepTitle}>Medical Report (Optional)</Text>
            <Text style={styles.stepSubtitle}>
              Upload a medical report (blood test, prescription, etc.) as an image or PDF.
              Our AI will analyze it and add safety warnings to your diet & exercise plans.
            </Text>

            {medicalReportBase64 ? (
              <View style={styles.reportSelectedCard}>
                <Ionicons
                  name={medicalReportType === 'pdf' ? 'document-text' : 'image'}
                  size={40}
                  color="#4CAF50"
                />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.reportFileName} numberOfLines={1}>
                    {medicalReportName}
                  </Text>
                  <Text style={styles.reportFileType}>
                    {medicalReportType === 'pdf' ? 'PDF Document' : 'Image'} ready for analysis
                  </Text>
                </View>
                <TouchableOpacity onPress={clearMedicalReport}>
                  <Ionicons name="close-circle" size={24} color="#F44336" />
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <TouchableOpacity style={styles.photoButton} onPress={pickMedicalReportImage}>
                  <View style={styles.reportBtnRow}>
                    <Ionicons name="image" size={20} color="#4CAF50" />
                    <Text style={styles.photoButtonText}>  Pick an Image</Text>
                  </View>
                </TouchableOpacity>
                <TouchableOpacity style={styles.photoButton} onPress={pickMedicalReportDocument}>
                  <View style={styles.reportBtnRow}>
                    <Ionicons name="document-text" size={20} color="#4CAF50" />
                    <Text style={styles.photoButtonText}>  Pick a PDF / Document</Text>
                  </View>
                </TouchableOpacity>
              </>
            )}

            <Text style={styles.skipHint}>
              💡 You can skip this step and upload later from your Profile.
            </Text>
          </View>
        );
      default:
        return null;
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <Text style={styles.title}>Create Your Profile</Text>
          <Text style={styles.stepIndicator}>
            Step {step} of 5
          </Text>
        </View>
        {renderStep()}
        <View style={styles.buttonContainer}>
          {step > 1 && (
            <TouchableOpacity
              style={[styles.button, styles.buttonSecondary]}
              onPress={() => setStep(step - 1)}
            >
              <Text style={styles.buttonSecondaryText}>Back</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[styles.button, styles.buttonPrimary, { flex: step === 1 ? 1 : 0.48 }]}
            onPress={handleNext}
            disabled={loading || analyzingReport}
          >
            {loading || analyzingReport ? (
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <ActivityIndicator color="#fff" />
                {analyzingReport && (
                  <Text style={[styles.buttonText, { marginLeft: 8 }]}>Analyzing…</Text>
                )}
              </View>
            ) : (
              <Text style={styles.buttonText}>
                {step === 5
                  ? (medicalReportBase64 ? 'Finish & Analyze' : 'Skip & Finish')
                  : 'Next'}
              </Text>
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
  scrollContent: {
    padding: 24,
  },
  header: {
    marginBottom: 32,
    marginTop: 48,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  stepIndicator: {
    fontSize: 16,
    color: '#666',
  },
  stepContainer: {
    marginBottom: 32,
  },
  stepTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
    marginBottom: 24,
  },
  input: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  photoPlaceholder: {
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: '#e0e0e0',
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    marginBottom: 24,
  },
  photoPlaceholderText: {
    color: '#999',
    fontSize: 14,
  },
  photoPreview: {
    width: 200,
    height: 200,
    borderRadius: 100,
    alignSelf: 'center',
    marginBottom: 24,
  },
  photoButton: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#4CAF50',
  },
  photoButtonText: {
    color: '#4CAF50',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  preferencesContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 16,
  },
  preferenceChip: {
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    marginRight: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  preferenceChipSelected: {
    backgroundColor: '#4CAF50',
    borderColor: '#4CAF50',
  },
  preferenceChipText: {
    color: '#333',
    fontSize: 14,
    fontWeight: '500',
  },
  preferenceChipTextSelected: {
    color: '#fff',
  },
  buttonContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
  },
  button: {
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
  },
  buttonPrimary: {
    backgroundColor: '#4CAF50',
    flex: 0.48,
  },
  buttonSecondary: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#4CAF50',
    flex: 0.48,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  buttonSecondaryText: {
    color: '#4CAF50',
    fontSize: 16,
    fontWeight: '600',
  },
  stepSubtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 20,
    lineHeight: 20,
  },
  reportSelectedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#4CAF50',
    marginBottom: 16,
  },
  reportFileName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
  },
  reportFileType: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  reportBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipHint: {
    fontSize: 13,
    color: '#888',
    marginTop: 12,
    textAlign: 'center',
  },
});
