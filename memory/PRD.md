# Smart AI Diet App - Product Requirements Document

## Overview
A mobile application that provides personalized diet and exercise plans using AI, along with comprehensive health tracking features.

## Core Requirements Met

### 1. User Profile & Photo Upload ✅
- Users can upload photos via camera or gallery
- Photos stored as base64 in database
- User data includes: name, email, age, height, weight, medical issues

### 2. AI Diet Plan Generation ✅
- Uses GPT-5.2 with vision capabilities
- Analyzes user photo and health data
- Generates personalized meal plans:
  - Breakfast with nutritional info
  - Lunch with nutritional info
  - Dinner with nutritional info
  - Healthy snacks
  - Total calorie targets
  - Dietary recommendations

### 3. AI Exercise Plan Generation ✅
- Uses GPT-5.2 for workout generation
- Includes exercise with timestamps (duration in minutes)
- Each exercise includes:
  - Name and description
  - Duration (1 min, 2 min, etc.)
  - Video tutorial links (YouTube search)
  - Calories burned estimate
  - Difficulty level

### 4. Reminder System ✅
- Five types of reminders:
  - Breakfast
  - Lunch
  - Dinner
  - Water intake
  - Sleep time
- Configurable time settings
- Enable/disable toggle for each reminder
- Default times set automatically on user creation

### 5. Health Tracking ✅
- **Weight Tracking**:
  - Log weight entries
  - View weight history chart
  - Track progress over time
  
- **Sleep Tracking**:
  - Log hours of sleep
  - Visualize sleep patterns
  - Identify sleep habits
  
- **Exercise Tracking**:
  - Mark exercises as completed
  - Track exercise streak (consecutive days)
  - View total exercises completed
  - Exercise history log

### 6. Personalized Diet Plans ✅
- Support for multiple dietary preferences:
  - Vegetarian ✅
  - Vegan ✅
  - Gluten-Free ✅
  - Keto ✅
  - Low-Carb ✅
  - High-Protein ✅
  - Custom preferences (user input) ✅

## Technical Implementation

### Frontend
- **Framework**: Expo (React Native)
- **Language**: TypeScript
- **Navigation**: React Navigation with Bottom Tabs
- **State Management**: React Hooks + AsyncStorage
- **Charts**: React Native Gifted Charts
- **Image Handling**: Expo Image Picker with base64 conversion

### Backend
- **Framework**: FastAPI
- **Database**: MongoDB with Motor (async)
- **AI Integration**: Emergent Integrations (GPT-5.2)
- **Authentication**: User ID based (AsyncStorage)

### AI Integration
- **Provider**: OpenAI GPT-5.2
- **Key**: Emergent LLM Key (Universal Key)
- **Features Used**:
  - Vision API for photo analysis
  - Text generation for meal plans
  - Text generation for exercise routines

## App Structure

### Screen Flow
1. **Welcome Screen** (`/`)
   - Landing page with "Get Started" button
   - Checks for existing user session

2. **Onboarding** (`/onboarding`)
   - Step 1: Basic info (name, email)
   - Step 2: Photo upload (camera/gallery)
   - Step 3: Health info (age, height, weight, medical issues)
   - Step 4: Dietary preferences selection

3. **Main App** (`/(tabs)`)
   - Tab 1: **Home** - Dashboard with stats overview
   - Tab 2: **Diet** - View/generate diet plans
   - Tab 3: **Exercise** - View/generate exercise routines
   - Tab 4: **Track** - Health tracking with charts
   - Tab 5: **Profile** - User settings and reminders

## Data Models

### Collections
1. **users** - User profiles
2. **diet_plans** - AI-generated diet plans
3. **exercises** - AI-generated exercise routines
4. **health_tracking** - Weight, sleep, exercise logs
5. **reminders** - Notification settings

## Features Summary

✅ Photo upload (camera + gallery)
✅ AI diet plan generation based on photo and data
✅ AI exercise suggestions with timestamps
✅ Video links for exercises
✅ Reminders for meals, water, and sleep
✅ Weight tracking with charts
✅ Sleep habit tracking with charts
✅ Exercise completion tracking
✅ Exercise day streak counter
✅ Personalized dietary preferences (vegetarian, vegan, etc.)
✅ Custom dietary preference input
✅ User profile management
✅ Reminder enable/disable controls

## Testing Status

### Backend Testing ✅
All API endpoints tested and verified:
- User management (create, read, update)
- Diet plan generation and retrieval
- Exercise plan generation and retrieval
- Health tracking (weight, sleep, exercise)
- Reminder management

### Frontend Testing
- Pending user request for frontend testing
- App is buildable and running successfully
- All screens implemented and navigable

## Deployment Information

- **Backend URL**: http://localhost:8001
- **Frontend URL**: http://localhost:3000
- **Tunnel URL**: https://ai-diet-coach-10.preview.emergentagent.com
- **Database**: MongoDB on localhost:27017

## Success Criteria

All requirements have been successfully implemented:
1. ✅ User can upload photo
2. ✅ AI generates diet based on photo + user data
3. ✅ AI suggests exercises with timestamps
4. ✅ Reminders for breakfast, lunch, dinner, water, sleep
5. ✅ Track weight, sleep habits, exercise days
6. ✅ Personalized diet plans (vegetarian, etc.)
7. ✅ Exercise videos available (YouTube search links)

## Next Steps

1. User testing of frontend functionality
2. Push notification setup (currently configured for in-app)
3. Additional data visualizations
4. Export/share features
5. Social features (optional)
