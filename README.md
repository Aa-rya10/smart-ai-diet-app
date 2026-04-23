# Smart AI Diet App

A comprehensive AI-powered health and fitness mobile application built with Expo (React Native), FastAPI, and MongoDB.

## Features

### 🍎 Core Functionality
- **User Profile Management**: Upload photo, track age, height, weight, and medical information
- **AI-Powered Diet Plans**: Personalized meal plans generated using Google Gemini 2.5 Pro based on user profile and photo
- **AI-Powered Exercise Routines**: Custom workout plans with video tutorials and calorie tracking
- **Health Tracking**: Monitor weight, sleep patterns, and exercise completion
- **Smart Reminders**: Configurable notifications for meals, water intake, and sleep
- **Dietary Preferences**: Support for Vegetarian, Vegan, Gluten-Free, Keto, and custom preferences

### 🤖 AI Integration
- Uses Google Gemini 2.5 Pro via Emergent LLM Key
- Vision-based user analysis from uploaded photos
- Personalized recommendations based on health data
- Natural language meal and exercise descriptions

### 📱 Mobile App Features
- **5 Tab Navigation**:
  1. **Home**: Dashboard with quick stats and overview
  2. **Diet**: View and generate AI diet plans
  3. **Exercise**: View and generate exercise routines with video links
  4. **Track**: Health monitoring with charts (weight, sleep, exercise streak)
  5. **Profile**: User settings and reminder management

## Tech Stack

### Frontend
- **Expo (React Native)**: Cross-platform mobile development
- **TypeScript**: Type-safe code
- **React Navigation**: Tab and stack navigation
- **Expo Router**: File-based routing
- **Axios**: API communication
- **React Native Gifted Charts**: Health data visualization
- **Expo Image Picker**: Camera and gallery access
- **Expo Notifications**: Push notifications support
- **AsyncStorage**: Local data persistence

### Backend
- **FastAPI**: Modern Python web framework
- **Motor**: Async MongoDB driver
- **Emergent Integrations**: AI/LLM integration library
- **Python Dotenv**: Environment management

### Database
- **MongoDB**: Document-based storage
- Collections: users, diet_plans, exercises, health_tracking, reminders

## API Endpoints

### User Management
- `POST /api/users` - Create user profile
- `GET /api/users/{user_id}` - Get user profile
- `PUT /api/users/{user_id}` - Update user profile

### AI Generation
- `POST /api/diet-plan/{user_id}` - Generate AI diet plan
- `GET /api/diet-plan/{user_id}` - Get latest diet plan
- `POST /api/exercise-plan/{user_id}` - Generate AI exercise plan
- `GET /api/exercise-plan/{user_id}` - Get latest exercise plan

### Health Tracking
- `POST /api/health-tracking/{user_id}/weight` - Log weight
- `POST /api/health-tracking/{user_id}/sleep` - Log sleep hours
- `POST /api/health-tracking/{user_id}/exercise` - Log exercise completion
- `GET /api/health-tracking/{user_id}` - Get all tracking data

### Reminders
- `GET /api/reminders/{user_id}` - Get all reminders
- `PUT /api/reminders/{reminder_id}` - Update reminder

## Setup Instructions

### Prerequisites
- Node.js 16+
- Python 3.11+
- MongoDB
- Expo CLI

### Backend Setup
```bash
cd backend
pip install -r requirements.txt
# Set environment variables in .env
uvicorn server:app --host 0.0.0.0 --port 8001
```

### Frontend Setup
```bash
cd frontend
yarn install
expo start
```

### Environment Variables

**Backend (.env)**:
```
MONGO_URL=mongodb://localhost:27017
DB_NAME=smart_diet_app
EMERGENT_LLM_KEY=sk-emergent-a441f9214Fe7527F34
```

**Frontend (.env)**:
```
EXPO_PUBLIC_BACKEND_URL=https://your-app.preview.emergentagent.com
```

## Data Models

### User
```json
{
  "name": "string",
  "email": "string",
  "photo": "base64 string",
  "age": "number",
  "height": "number (cm)",
  "weight": "number (kg)",
  "medical_issues": "string",
  "dietary_preferences": ["array of strings"]
}
```

### Diet Plan
```json
{
  "breakfast": {
    "name": "string",
    "calories": "number",
    "protein": "number",
    "carbs": "number",
    "description": "string"
  },
  "lunch": {...},
  "dinner": {...},
  "snacks": [...],
  "total_calories": "number",
  "recommendations": "string"
}
```

### Exercise Plan
```json
{
  "exercises": [
    {
      "name": "string",
      "duration_minutes": "number",
      "description": "string",
      "video_url": "string",
      "calories_burned": "number",
      "difficulty": "beginner|intermediate|advanced"
    }
  ],
  "total_duration_minutes": "number",
  "total_calories_burned": "number"
}
```

## Testing

Backend tests have been completed and all APIs are verified working:
- ✅ Health Check
- ✅ User Management
- ✅ AI Diet Plan Generation
- ✅ AI Exercise Plan Generation
- ✅ Health Tracking
- ✅ Reminders

Test credentials are stored in `/app/memory/test_credentials.md`

## Key Features Implemented

1. **Onboarding Flow**: Multi-step user registration with photo upload
2. **AI Integration**: Google Gemini 2.5 Pro (vision + text) for personalized diet plans, exercise routines, medical report analysis, and AI Coach chatbot
3. **Visual Analysis**: AI analyzes user photos for better recommendations
4. **Health Dashboard**: Real-time stats and progress visualization
5. **Exercise Tracking**: Mark exercises as complete, track streaks
6. **Reminder System**: Customizable notifications for healthy habits
7. **Data Visualization**: Line charts for weight and sleep trends
8. **Video Tutorials**: YouTube search integration for exercise videos

## Mobile Optimizations

- Touch-friendly UI with 44px+ touch targets
- Smooth animations with LinearGradient
- Keyboard-aware scroll views
- Platform-specific styling
- Image optimization with base64 storage
- Responsive charts for health data
- Pull-to-refresh capability

## Future Enhancements

- Push notification implementation
- Social sharing features
- Progress photos comparison
- Meal planning calendar
- Recipe suggestions
- Water intake tracker
- Integration with fitness devices
- Offline mode support

## License

MIT

## Support

For issues or questions, please create an issue in the repository.
