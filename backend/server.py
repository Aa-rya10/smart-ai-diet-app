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
import io
from pypdf import PdfReader


async def _ai_json_with_retry(chat, message, max_retries=2):
    """Send message to AI and parse JSON, retrying on empty/invalid responses."""
    for attempt in range(max_retries + 1):
        try:
            response = await chat.send_message(message)
            response_text = (response or "").strip()
            if response_text.startswith("```json"):
                response_text = response_text[7:]
            elif response_text.startswith("```"):
                response_text = response_text[3:]
            if response_text.endswith("```"):
                response_text = response_text[:-3]
            response_text = response_text.strip()
            if not response_text:
                raise ValueError("Empty response from AI")
            return json.loads(response_text)
        except (json.JSONDecodeError, ValueError):
            if attempt < max_retries:
                continue
            raise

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
feedback_collection = db["feedback"]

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
async def update_user(user_id: str, user_data: dict):
    """Update user profile (accepts partial fields, preserves medical_analysis and other extra fields)"""
    # Never allow overwriting fields that shouldn't be touched via this endpoint
    user_data.pop("_id", None)
    user_data.pop("created_at", None)
    # If password is included as already-hashed value, keep it as-is; otherwise, skip updating password here
    result = await users_collection.update_one(
        {"_id": ObjectId(user_id)},
        {"$set": user_data}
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
        ).with_model("gemini", "gemini-2.5-pro")
        
        # Prepare user data for AI
        dietary_prefs = ", ".join(user.get("dietary_preferences", [])) or "No specific preferences"
        medical_issues = user.get("medical_issues", "None")
        medical_analysis = user.get("medical_analysis")
        medical_context = ""
        if medical_analysis:
            medical_context = f"""

MEDICAL REPORT ANALYSIS (from uploaded report):
- Findings: {json.dumps(medical_analysis.get('findings', {}))}
- Health Concerns: {medical_analysis.get('concerns', [])}
- Dietary Restrictions Detected: {medical_analysis.get('dietary_restrictions', [])}
- Recommendations: {medical_analysis.get('recommendations', '')}

YOU MUST take the above medical report findings into serious account when designing this diet plan. Avoid any foods flagged in dietary restrictions."""
        
        # Create message with image
        user_photo_base64 = user.get("photo", "").split(",")[-1] if "," in user.get("photo", "") else user.get("photo", "")
        
        image_content = ImageContent(image_base64=user_photo_base64)
        
        prompt = f"""ANALYZE the user's photo carefully to assess their body type and composition.

User Information:
Age: {user.get('age')} years
Height: {user.get('height')} cm
Weight: {user.get('weight')} kg
Medical Issues: {medical_issues}
Dietary Preferences: {dietary_prefs}{medical_context}

IMPORTANT: First analyze the photo to determine:
1. Body type (ectomorph/mesomorph/endomorph or lean/athletic/average/heavy)
2. Approximate body composition
3. Areas that may need focus

Based on your VISUAL ANALYSIS of the photo AND the above data (INCLUDING any medical report findings), create a personalized daily diet plan.

Include in your recommendations:
- What you observed from the photo (body type, composition)
- How the diet plan addresses their specific body type
- Calorie and macro targets appropriate for their physique
- Any SPECIFIC WARNINGS based on their medical profile/report (e.g., "avoid high sodium due to elevated BP")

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
    "warnings": ["specific diet warnings based on medical report or medical issues, empty array if none"],
    "recommendations": "Include body type info and how diet supports their goals based on photo analysis"
}}
"""
        
        message = UserMessage(text=prompt, file_contents=[image_content])
        diet_data = await _ai_json_with_retry(chat, message, max_retries=2)
        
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
        ).with_model("gemini", "gemini-2.5-pro")
        
        medical_issues = user.get("medical_issues", "None")
        medical_analysis = user.get("medical_analysis")
        medical_context = ""
        if medical_analysis:
            medical_context = f"""

MEDICAL REPORT ANALYSIS (from uploaded report):
- Findings: {json.dumps(medical_analysis.get('findings', {}))}
- Health Concerns: {medical_analysis.get('concerns', [])}
- Exercise Limitations Detected: {medical_analysis.get('exercise_limitations', [])}
- Recommendations: {medical_analysis.get('recommendations', '')}

YOU MUST take the above medical report findings into serious account. Avoid exercises flagged in exercise limitations and adjust intensity appropriately."""

        prompt = f"""Create a personalized daily exercise routine for:

Age: {user.get('age')} years
Height: {user.get('height')} cm
Weight: {user.get('weight')} kg
Medical Issues: {medical_issues}{medical_context}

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
    "warnings": ["specific exercise warnings based on medical report or health conditions, empty array if none"],
    "recommendations": "..."
}}
"""
        
        message = UserMessage(text=prompt)
        exercise_data = await _ai_json_with_retry(chat, message, max_retries=2)
        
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

@app.post("/api/analyze-medical-report")
async def analyze_medical_report(data: dict):
    """Analyze medical report image/document using AI"""
    user_id = data.get("user_id")
    report_image = data.get("report_image")  # base64 encoded
    
    if not report_image:
        raise HTTPException(status_code=400, detail="report_image required")
    
    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"medical_{user_id}_{datetime.utcnow().timestamp()}",
            system_message="You are a medical professional analyzing health reports. Extract key health metrics and provide health insights."
        ).with_model("gemini", "gemini-2.5-pro")
        
        # Prepare image
        report_base64 = report_image.split(",")[-1] if "," in report_image else report_image
        image_content = ImageContent(image_base64=report_base64)
        
        prompt = """Analyze this medical report/document and extract key health information.

Please identify and extract:
1. Blood test results (cholesterol, blood sugar, hemoglobin, etc.)
2. Blood pressure readings
3. Any abnormal findings or health concerns
4. Medications mentioned
5. Doctor's recommendations or notes
6. Any dietary restrictions mentioned

Provide your analysis in JSON format:
{
    "findings": {
        "cholesterol": "value and unit (if found)",
        "blood_sugar": "value and unit (if found)",
        "blood_pressure": "value (if found)",
        "hemoglobin": "value and unit (if found)",
        "other_metrics": "any other important findings"
    },
    "concerns": ["list of health concerns or abnormal findings"],
    "warnings": ["list of specific dietary or exercise warnings"],
    "recommendations": "overall health recommendations based on the report",
    "dietary_restrictions": ["specific foods to avoid based on findings"],
    "exercise_limitations": ["any exercise restrictions or cautions"]
}

If the image is not a medical report, return an error message."""

        message = UserMessage(text=prompt, file_contents=[image_content])
        response = await chat.send_message(message)
        
        # Parse response
        response_text = response.strip()
        if response_text.startswith("```json"):
            response_text = response_text[7:]
        if response_text.endswith("```"):
            response_text = response_text[:-3]
        response_text = response_text.strip()
        
        analysis_data = json.loads(response_text)
        
        # Store medical report analysis in user document
        if user_id:
            await users_collection.update_one(
                {"_id": ObjectId(user_id)},
                {
                    "$set": {
                        "medical_report": report_image,
                        "medical_analysis": analysis_data,
                        "report_analyzed_at": datetime.utcnow()
                    }
                }
            )
        
        return analysis_data
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error analyzing medical report: {str(e)}")


@app.post("/api/analyze-medical-report-pdf")
async def analyze_medical_report_pdf(data: dict):
    """Analyze medical report PDF document using AI (extracts text from PDF and analyzes)"""
    user_id = data.get("user_id")
    pdf_base64 = data.get("pdf_base64")
    file_name = data.get("file_name", "medical_report.pdf")

    if not pdf_base64:
        raise HTTPException(status_code=400, detail="pdf_base64 required")

    try:
        # Decode PDF and extract text
        pdf_bytes = base64.b64decode(pdf_base64.split(",")[-1] if "," in pdf_base64 else pdf_base64)
        pdf_stream = io.BytesIO(pdf_bytes)
        reader = PdfReader(pdf_stream)
        extracted_text = ""
        for page in reader.pages:
            page_text = page.extract_text() or ""
            extracted_text += page_text + "\n"

        extracted_text = extracted_text.strip()
        if not extracted_text:
            raise HTTPException(status_code=400, detail="Could not extract any text from this PDF. Please upload an image instead.")

        # Truncate to keep prompt reasonable
        if len(extracted_text) > 8000:
            extracted_text = extracted_text[:8000] + "\n...(truncated)"

        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"medical_pdf_{user_id}_{datetime.utcnow().timestamp()}",
            system_message="You are a medical professional analyzing health reports. Extract key health metrics and provide health insights."
        ).with_model("gemini", "gemini-2.5-pro")

        prompt = f"""Analyze this medical report document and extract key health information.

DOCUMENT TEXT (from PDF: {file_name}):
---
{extracted_text}
---

Please identify and extract:
1. Blood test results (cholesterol, blood sugar, hemoglobin, etc.)
2. Blood pressure readings
3. Any abnormal findings or health concerns
4. Medications mentioned
5. Doctor's recommendations or notes
6. Any dietary restrictions mentioned

Provide your analysis in JSON format:
{{
    "findings": {{
        "cholesterol": "value and unit (if found)",
        "blood_sugar": "value and unit (if found)",
        "blood_pressure": "value (if found)",
        "hemoglobin": "value and unit (if found)",
        "other_metrics": "any other important findings"
    }},
    "concerns": ["list of health concerns or abnormal findings"],
    "warnings": ["list of specific dietary or exercise warnings"],
    "recommendations": "overall health recommendations based on the report",
    "dietary_restrictions": ["specific foods to avoid based on findings"],
    "exercise_limitations": ["any exercise restrictions or cautions"]
}}

If the document is not a medical report, return fields explaining that."""

        message = UserMessage(text=prompt)
        response = await chat.send_message(message)

        # Parse response
        response_text = response.strip()
        if response_text.startswith("```json"):
            response_text = response_text[7:]
        if response_text.endswith("```"):
            response_text = response_text[:-3]
        response_text = response_text.strip()

        analysis_data = json.loads(response_text)

        # Store analysis in user document
        if user_id:
            await users_collection.update_one(
                {"_id": ObjectId(user_id)},
                {
                    "$set": {
                        "medical_report_type": "pdf",
                        "medical_report_filename": file_name,
                        "medical_analysis": analysis_data,
                        "report_analyzed_at": datetime.utcnow()
                    }
                }
            )

        return analysis_data

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error analyzing PDF report: {str(e)}")


@app.post("/api/ai-coach-chat")
async def ai_coach_chat(data: dict):
    """AI Coach chat endpoint - conversational health/diet/exercise coach"""
    user_id = data.get("user_id")
    user_message = data.get("message", "").strip()
    history = data.get("history", [])  # optional chat history list of {role, content}

    if not user_message:
        raise HTTPException(status_code=400, detail="message required")

    try:
        # Build user context from profile + medical analysis
        context_snippets = []
        if user_id:
            user = await users_collection.find_one({"_id": ObjectId(user_id)})
            if user:
                context_snippets.append(
                    f"User: {user.get('name')}, Age: {user.get('age')}, "
                    f"Height: {user.get('height')}cm, Weight: {user.get('weight')}kg, "
                    f"Medical Issues: {user.get('medical_issues') or 'None'}, "
                    f"Dietary Preferences: {', '.join(user.get('dietary_preferences', [])) or 'None'}"
                )
                med_analysis = user.get("medical_analysis")
                if med_analysis:
                    context_snippets.append(
                        f"Medical Report Warnings: {med_analysis.get('warnings', [])}, "
                        f"Dietary Restrictions: {med_analysis.get('dietary_restrictions', [])}, "
                        f"Exercise Limitations: {med_analysis.get('exercise_limitations', [])}"
                    )

        system_msg = (
            "You are an AI health coach specializing in nutrition, fitness, and wellness. "
            "Be friendly, motivating, and give practical, safe advice tailored to the user's profile. "
            "If the user has medical concerns, always prioritize their safety and suggest consulting a doctor when needed. "
            "Keep answers concise (under 150 words unless the question requires more detail). "
            "Use emojis sparingly to keep the tone warm.\n\n"
            "USER CONTEXT:\n" + "\n".join(context_snippets)
        )

        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"coach_{user_id}_{datetime.utcnow().timestamp()}",
            system_message=system_msg
        ).with_model("gemini", "gemini-2.5-pro")

        # Build the conversation by concatenating history into the prompt
        convo_text = ""
        for turn in history[-8:]:  # keep last 8 turns
            role = turn.get("role", "user")
            content = turn.get("content", "")
            convo_text += f"{role.upper()}: {content}\n"
        convo_text += f"USER: {user_message}\nASSISTANT:"

        message = UserMessage(text=convo_text)
        response = await chat.send_message(message)

        return {"reply": response.strip()}

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error in AI coach chat: {str(e)}")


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
        ).with_model("gemini", "gemini-2.5-pro")
        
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


# ============================
# FEEDBACK / REVIEWS ENDPOINTS
# ============================

@app.post("/api/feedback")
async def create_feedback(data: dict):
    """Submit user feedback / rating for the app.

    Body: { user_id?: str, name?: str, rating: int (1-5), comment: str }
    """
    rating = data.get("rating")
    comment = (data.get("comment") or "").strip()
    name = (data.get("name") or "").strip()
    user_id = data.get("user_id")

    if rating is None or not isinstance(rating, int) or not (1 <= rating <= 5):
        raise HTTPException(status_code=400, detail="rating must be an integer 1..5")
    if not comment:
        raise HTTPException(status_code=400, detail="comment is required")

    # If we have user_id but no name, fetch the user's name
    user_photo = None
    if user_id and not name:
        try:
            user = await users_collection.find_one({"_id": ObjectId(user_id)})
            if user:
                name = user.get("name", "User")
                user_photo = user.get("photo")
        except Exception:
            name = "User"

    if not name:
        name = "Anonymous"

    doc = {
        "user_id": user_id,
        "name": name,
        "user_photo": user_photo,
        "rating": rating,
        "comment": comment,
        "created_at": datetime.utcnow(),
    }
    result = await feedback_collection.insert_one(doc)
    doc["_id"] = str(result.inserted_id)
    doc["created_at"] = doc["created_at"].isoformat()
    return doc


@app.get("/api/feedback")
async def list_feedback(limit: int = 50):
    """Return all public feedback, newest first."""
    cursor = feedback_collection.find({}).sort("created_at", -1).limit(limit)
    items = []
    async for doc in cursor:
        doc["_id"] = str(doc["_id"])
        if isinstance(doc.get("created_at"), datetime):
            doc["created_at"] = doc["created_at"].isoformat()
        items.append(doc)

    # Aggregate stats
    count = await feedback_collection.count_documents({})
    avg = 0.0
    if count > 0:
        pipeline = [{"$group": {"_id": None, "avg": {"$avg": "$rating"}}}]
        async for r in feedback_collection.aggregate(pipeline):
            avg = round(r["avg"], 2)

    return {"items": items, "total": count, "average_rating": avg}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)
