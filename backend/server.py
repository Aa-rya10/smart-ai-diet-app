from fastapi import FastAPI, HTTPException, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime, time
from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorClient
import os
from dotenv import load_dotenv
from emergentintegrations.llm.chat import LlmChat, UserMessage, ImageContent
import base64
import json
import bcrypt

# Load environment variables
load_dotenv()

app = FastAPI()

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# MongoDB setup
MONGO_URL = os.getenv("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.getenv("DB_NAME", "smart_diet_app")
EMERGENT_LLM_KEY = os.getenv("EMERGENT_LLM_KEY", "")

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

# Collections
users_collection = db["users"]
diet_plans_collection = db["diet_plans"]
exercises_collection = db["exercises"]
health_tracking_collection = db["health_tracking"]
reminders_collection = db["reminders"]

# Helper function to convert ObjectId to string
def serialize_doc(doc):
    if doc and "_id" in doc:
        doc["_id"] = str(doc["_id"])
    return doc

# Pydantic models
class UserProfile(BaseModel):
    name: str
    email: str
    password: str  # Added password field
    photo: str  # base64 encoded
    age: int
    height: float  # in cm
    weight: float  # in kg
    medical_issues: Optional[str] = ""
    dietary_preferences: List[str] = []

class LoginRequest(BaseModel):
    email: str
    password: str

class WeightLog(BaseModel):
    date: str
    weight: float

class SleepLog(BaseModel):
    date: str
    hours: float

class ExerciseLog(BaseModel):
    date: str
    completed: bool
    exercise_name: str

class ReminderModel(BaseModel):
    type: str  # breakfast, lunch, dinner, water, sleep
    time: str  # HH:MM format
    enabled: bool

# API Endpoints

@app.get("/api/health")
async def health_check():
    return {"status": "healthy", "service": "Smart Diet App API"}

@app.post("/api/users")
async def create_user(user: UserProfile):
    """Create a new user profile"""
    # Check if user already exists
    existing_user = await users_collection.find_one({"email": user.email})
    if existing_user:
        raise HTTPException(status_code=400, detail="User already exists")
    
    # Hash the password
    hashed_password = bcrypt.hashpw(user.password.encode('utf-8'), bcrypt.gensalt())
    
    user_dict = user.dict()
    user_dict["password"] = hashed_password.decode('utf-8')  # Store hashed password
    user_dict["created_at"] = datetime.utcnow()
    
    result = await users_collection.insert_one(user_dict)
    
    # Create default reminders
    default_reminders = [
        {"user_id": str(result.inserted_id), "type": "breakfast", "time": "08:00", "enabled": True},
        {"user_id": str(result.inserted_id), "type": "lunch", "time": "13:00", "enabled": True},
        {"user_id": str(result.inserted_id), "type": "dinner", "time": "19:00", "enabled": True},
        {"user_id": str(result.inserted_id), "type": "water", "time": "10:00", "enabled": True},
        {"user_id": str(result.inserted_id), "type": "sleep", "time": "22:00", "enabled": True},
    ]
    await reminders_collection.insert_many(default_reminders)
    
    # Initialize health tracking
    health_tracking = {
        "user_id": str(result.inserted_id),
        "weight_logs": [{"date": datetime.utcnow().isoformat(), "weight": user.weight}],
        "sleep_logs": [],
        "exercise_logs": []
    }
    await health_tracking_collection.insert_one(health_tracking)
    
    return {"id": str(result.inserted_id), "message": "User created successfully"}

@app.post("/api/login")
async def login(credentials: LoginRequest):
    """Login user with email and password"""
    user = await users_collection.find_one({"email": credentials.email})
    
    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or password")
    
    # Verify password
    if not bcrypt.checkpw(credentials.password.encode('utf-8'), user["password"].encode('utf-8')):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    
    return {
        "id": str(user["_id"]),
        "name": user["name"],
        "email": user["email"],
        "message": "Login successful"
    }

@app.get("/api/users/{user_id}")
async def get_user(user_id: str):
    """Get user profile"""
    user = await users_collection.find_one({"_id": ObjectId(user_id)})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return serialize_doc(user)

@app.put("/api/users/{user_id}")
async def update_user(user_id: str, user: UserProfile):
    """Update user profile"""
    user_dict = user.dict()
    result = await users_collection.update_one(
        {"_id": ObjectId(user_id)},
        {"$set": user_dict}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    return {"message": "User updated successfully"}

@app.post("/api/diet-plan/{user_id}")
async def generate_diet_plan(user_id: str):
    """Generate AI-powered diet plan based on user profile and photo"""
    user = await users_collection.find_one({"_id": ObjectId(user_id)})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    try:
        # Create AI chat instance
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"diet_{user_id}_{datetime.utcnow().timestamp()}",
            system_message="You are a professional nutritionist and diet expert. Generate personalized diet plans based on user data."
        ).with_model("openai", "gpt-5.2")
        
        # Prepare user data for AI
        dietary_prefs = ", ".join(user.get("dietary_preferences", [])) or "No specific preferences"
        medical_issues = user.get("medical_issues", "None")
        
        # Create message with image
        user_photo_base64 = user.get("photo", "").split(",")[-1] if "," in user.get("photo", "") else user.get("photo", "")
        
        image_content = ImageContent(image_base64=user_photo_base64)
        
        prompt = f"""ANALYZE the user's photo carefully to assess their body type and composition.

User Information:
Age: {user.get('age')} years
Height: {user.get('height')} cm
Weight: {user.get('weight')} kg
Medical Issues: {medical_issues}
Dietary Preferences: {dietary_prefs}

IMPORTANT: First analyze the photo to determine:
1. Body type (ectomorph/mesomorph/endomorph or lean/athletic/average/heavy)
2. Approximate body composition
3. Areas that may need focus

Based on your VISUAL ANALYSIS of the photo AND the above data, create a personalized daily diet plan.

Include in your recommendations:
- What you observed from the photo (body type, composition)
- How the diet plan addresses their specific body type
- Calorie and macro targets appropriate for their physique

Provide a complete daily meal plan with:
1. Breakfast (with calories and nutritional info)
2. Lunch (with calories and nutritional info)
3. Dinner (with calories and nutritional info)
4. 2 Healthy snacks
5. Total daily calorie target

Format the response as JSON with this structure:
{{
    "body_analysis": "Brief analysis of body type from photo (2-3 sentences)",
    "breakfast": {{"name": "...", "calories": 0, "protein": 0, "carbs": 0, "description": "..."}},
    "lunch": {{"name": "...", "calories": 0, "protein": 0, "carbs": 0, "description": "..."}},
    "dinner": {{"name": "...", "calories": 0, "protein": 0, "carbs": 0, "description": "..."}},
    "snacks": [{{"name": "...", "calories": 0, "description": "..."}}],
    "total_calories": 0,
    "recommendations": "Include body type info and how diet supports their goals based on photo analysis"
}}
"""
        
        message = UserMessage(text=prompt, file_contents=[image_content])
        response = await chat.send_message(message)
        
        # Parse AI response
        response_text = response.strip()
        if response_text.startswith("```json"):
            response_text = response_text[7:]
        if response_text.endswith("```"):
            response_text = response_text[:-3]
        response_text = response_text.strip()
        
        diet_data = json.loads(response_text)
        
        # Save to database
        diet_plan = {
            "user_id": user_id,
            "plan_data": diet_data,
            "created_at": datetime.utcnow()
        }
        result = await diet_plans_collection.insert_one(diet_plan)
        
        return {
            "id": str(result.inserted_id),
            "plan": diet_data
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error generating diet plan: {str(e)}")

@app.get("/api/diet-plan/{user_id}")
async def get_diet_plan(user_id: str):
    """Get the latest diet plan for user"""
    plan = await diet_plans_collection.find_one(
        {"user_id": user_id},
        sort=[("created_at", -1)]
    )
    if not plan:
        raise HTTPException(status_code=404, detail="No diet plan found")
    return serialize_doc(plan)

@app.put("/api/diet-plan/{plan_id}")
async def update_diet_plan(plan_id: str, plan_data: dict):
    """Update/customize diet plan"""
    result = await diet_plans_collection.update_one(
        {"_id": ObjectId(plan_id)},
        {"$set": {"plan_data": plan_data}}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Diet plan not found")
    return {"message": "Diet plan updated successfully"}

@app.post("/api/exercise-plan/{user_id}")
async def generate_exercise_plan(user_id: str):
    """Generate AI-powered exercise plan"""
    user = await users_collection.find_one({"_id": ObjectId(user_id)})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"exercise_{user_id}_{datetime.utcnow().timestamp()}",
            system_message="You are a professional fitness trainer. Generate personalized exercise routines."
        ).with_model("openai", "gpt-5.2")
        
        medical_issues = user.get("medical_issues", "None")
        
        prompt = f"""Create a personalized daily exercise routine for:

Age: {user.get('age')} years
Height: {user.get('height')} cm
Weight: {user.get('weight')} kg
Medical Issues: {medical_issues}

Provide 5-7 exercises with:
- Exercise name
- Duration (in minutes)
- Description of how to perform
- YouTube search query for video demonstration
- Calories burned (approximate)

Format as JSON:
{{
    "exercises": [
        {{
            "name": "...",
            "duration_minutes": 0,
            "description": "...",
            "video_search_query": "...",
            "calories_burned": 0,
            "difficulty": "beginner/intermediate/advanced"
        }}
    ],
    "total_duration_minutes": 0,
    "total_calories_burned": 0,
    "recommendations": "..."
}}
"""
        
        message = UserMessage(text=prompt)
        response = await chat.send_message(message)
        
        # Parse response
        response_text = response.strip()
        if response_text.startswith("```json"):
            response_text = response_text[7:]
        if response_text.endswith("```"):
            response_text = response_text[:-3]
        response_text = response_text.strip()
        
        exercise_data = json.loads(response_text)
        
        # Add video URLs (using YouTube search)
        for exercise in exercise_data.get("exercises", []):
            search_query = exercise.get("video_search_query", exercise.get("name", ""))
            exercise["video_url"] = f"https://www.youtube.com/results?search_query={search_query.replace(' ', '+')}"
        
        # Save to database
        exercise_plan = {
            "user_id": user_id,
            "plan_data": exercise_data,
            "created_at": datetime.utcnow()
        }
        result = await exercises_collection.insert_one(exercise_plan)
        
        return {
            "id": str(result.inserted_id),
            "plan": exercise_data
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error generating exercise plan: {str(e)}")

@app.get("/api/exercise-plan/{user_id}")
async def get_exercise_plan(user_id: str):
    """Get the latest exercise plan for user"""
    plan = await exercises_collection.find_one(
        {"user_id": user_id},
        sort=[("created_at", -1)]
    )
    if not plan:
        raise HTTPException(status_code=404, detail="No exercise plan found")
    return serialize_doc(plan)

@app.post("/api/health-tracking/{user_id}/weight")
async def log_weight(user_id: str, log: WeightLog):
    """Log weight entry"""
    result = await health_tracking_collection.update_one(
        {"user_id": user_id},
        {"$push": {"weight_logs": log.dict()}}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    return {"message": "Weight logged successfully"}

@app.post("/api/health-tracking/{user_id}/sleep")
async def log_sleep(user_id: str, log: SleepLog):
    """Log sleep entry"""
    result = await health_tracking_collection.update_one(
        {"user_id": user_id},
        {"$push": {"sleep_logs": log.dict()}}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    return {"message": "Sleep logged successfully"}

@app.post("/api/health-tracking/{user_id}/exercise")
async def log_exercise(user_id: str, log: ExerciseLog):
    """Log exercise completion"""
    result = await health_tracking_collection.update_one(
        {"user_id": user_id},
        {"$push": {"exercise_logs": log.dict()}}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    return {"message": "Exercise logged successfully"}

@app.get("/api/health-tracking/{user_id}")
async def get_health_tracking(user_id: str):
    """Get all health tracking data"""
    tracking = await health_tracking_collection.find_one({"user_id": user_id})
    if not tracking:
        raise HTTPException(status_code=404, detail="No tracking data found")
    return serialize_doc(tracking)

@app.get("/api/reminders/{user_id}")
async def get_reminders(user_id: str):
    """Get all reminders for user"""
    reminders = await reminders_collection.find({"user_id": user_id}).to_list(100)
    return [serialize_doc(r) for r in reminders]

@app.put("/api/reminders/{reminder_id}")
async def update_reminder(reminder_id: str, reminder: ReminderModel):
    """Update a reminder"""
    result = await reminders_collection.update_one(
        {"_id": ObjectId(reminder_id)},
        {"$set": reminder.dict()}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Reminder not found")
    return {"message": "Reminder updated successfully"}

@app.post("/api/notifications/register")
async def register_notification_token(data: dict):
    """Register device push notification token"""
    user_id = data.get("user_id")
    token = data.get("token")
    
    if not user_id or not token:
        raise HTTPException(status_code=400, detail="user_id and token required")
    
    # Store token with user
    await users_collection.update_one(
        {"_id": ObjectId(user_id)},
        {"$set": {"notification_token": token}}
    )
    return {"message": "Token registered successfully"}

@app.post("/api/nutrition-lookup")
async def nutrition_lookup(data: dict):
    """Get nutrition information for any dish using AI"""
    dish_name = data.get("dish_name")
    user_id = data.get("user_id")
    
    if not dish_name:
        raise HTTPException(status_code=400, detail="dish_name required")
    
    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"nutrition_{user_id}_{datetime.utcnow().timestamp()}",
            system_message="You are a nutrition expert. Provide accurate nutritional information for dishes."
        ).with_model("openai", "gpt-5.2")
        
        prompt = f"""Provide nutritional information for the dish: "{dish_name}"

Please provide:
1. A brief description or recipe (2-3 sentences)
2. Approximate calories per serving
3. Protein in grams
4. Carbohydrates in grams

Format as JSON:
{{
    "description": "Brief description/recipe",
    "calories": 0,
    "protein": 0,
    "carbs": 0
}}"""
        
        message = UserMessage(text=prompt)
        response = await chat.send_message(message)
        
        # Parse response
        response_text = response.strip()
        if response_text.startswith("```json"):
            response_text = response_text[7:]
        if response_text.endswith("```"):
            response_text = response_text[:-3]
        response_text = response_text.strip()
        
        nutrition_data = json.loads(response_text)
        return nutrition_data
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error looking up nutrition: {str(e)}")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)
