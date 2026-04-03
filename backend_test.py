#!/usr/bin/env python3
"""
Smart Diet App Backend API Testing
Tests all backend endpoints with realistic data
"""

import requests
import json
import base64
from datetime import datetime
import sys

# API Configuration
API_BASE_URL = "https://ai-diet-coach-10.preview.emergentagent.com/api"

# Test data
TEST_USER_DATA = {
    "name": "Sarah Johnson",
    "email": "sarah.johnson@example.com", 
    "photo": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "age": 28,
    "height": 175.0,
    "weight": 70.0,
    "medical_issues": "None",
    "dietary_preferences": ["Vegetarian", "Gluten-Free"]
}

class APITester:
    def __init__(self):
        self.user_id = None
        self.reminder_id = None
        self.session = requests.Session()
        self.session.headers.update({
            'Content-Type': 'application/json',
            'Accept': 'application/json'
        })
        
    def log(self, message, level="INFO"):
        print(f"[{level}] {message}")
        
    def test_health_check(self):
        """Test health check endpoint"""
        self.log("Testing health check endpoint...")
        try:
            response = self.session.get(f"{API_BASE_URL}/health")
            if response.status_code == 200:
                data = response.json()
                self.log(f"✅ Health check passed: {data}")
                return True
            else:
                self.log(f"❌ Health check failed: {response.status_code} - {response.text}", "ERROR")
                return False
        except Exception as e:
            self.log(f"❌ Health check error: {str(e)}", "ERROR")
            return False
    
    def test_create_user(self):
        """Test user creation"""
        self.log("Testing user creation...")
        try:
            response = self.session.post(f"{API_BASE_URL}/users", json=TEST_USER_DATA)
            if response.status_code == 200:
                data = response.json()
                self.user_id = data.get("id")
                self.log(f"✅ User created successfully: {data}")
                
                # Save credentials for future tests
                with open("/app/memory/test_credentials.md", "a") as f:
                    f.write(f"\n## Smart Diet App Test User\n")
                    f.write(f"- User ID: {self.user_id}\n")
                    f.write(f"- Email: {TEST_USER_DATA['email']}\n")
                    f.write(f"- Name: {TEST_USER_DATA['name']}\n")
                    f.write(f"- Created: {datetime.now().isoformat()}\n")
                
                return True
            else:
                self.log(f"❌ User creation failed: {response.status_code} - {response.text}", "ERROR")
                return False
        except Exception as e:
            self.log(f"❌ User creation error: {str(e)}", "ERROR")
            return False
    
    def test_get_user(self):
        """Test getting user profile"""
        if not self.user_id:
            self.log("❌ No user ID available for testing", "ERROR")
            return False
            
        self.log("Testing get user profile...")
        try:
            response = self.session.get(f"{API_BASE_URL}/users/{self.user_id}")
            if response.status_code == 200:
                data = response.json()
                self.log(f"✅ User profile retrieved: {data.get('name')} - {data.get('email')}")
                return True
            else:
                self.log(f"❌ Get user failed: {response.status_code} - {response.text}", "ERROR")
                return False
        except Exception as e:
            self.log(f"❌ Get user error: {str(e)}", "ERROR")
            return False
    
    def test_generate_diet_plan(self):
        """Test AI diet plan generation"""
        if not self.user_id:
            self.log("❌ No user ID available for testing", "ERROR")
            return False
            
        self.log("Testing diet plan generation...")
        try:
            response = self.session.post(f"{API_BASE_URL}/diet-plan/{self.user_id}")
            if response.status_code == 200:
                data = response.json()
                self.log(f"✅ Diet plan generated successfully: Plan ID {data.get('id')}")
                plan_data = data.get('plan', {})
                if 'breakfast' in plan_data and 'lunch' in plan_data:
                    self.log(f"   - Breakfast: {plan_data['breakfast'].get('name', 'N/A')}")
                    self.log(f"   - Total calories: {plan_data.get('total_calories', 'N/A')}")
                return True
            else:
                self.log(f"❌ Diet plan generation failed: {response.status_code} - {response.text}", "ERROR")
                return False
        except Exception as e:
            self.log(f"❌ Diet plan generation error: {str(e)}", "ERROR")
            return False
    
    def test_get_diet_plan(self):
        """Test retrieving diet plan"""
        if not self.user_id:
            self.log("❌ No user ID available for testing", "ERROR")
            return False
            
        self.log("Testing get diet plan...")
        try:
            response = self.session.get(f"{API_BASE_URL}/diet-plan/{self.user_id}")
            if response.status_code == 200:
                data = response.json()
                self.log(f"✅ Diet plan retrieved successfully")
                plan_data = data.get('plan_data', {})
                if plan_data:
                    self.log(f"   - Plan contains: {list(plan_data.keys())}")
                return True
            else:
                self.log(f"❌ Get diet plan failed: {response.status_code} - {response.text}", "ERROR")
                return False
        except Exception as e:
            self.log(f"❌ Get diet plan error: {str(e)}", "ERROR")
            return False
    
    def test_generate_exercise_plan(self):
        """Test AI exercise plan generation"""
        if not self.user_id:
            self.log("❌ No user ID available for testing", "ERROR")
            return False
            
        self.log("Testing exercise plan generation...")
        try:
            response = self.session.post(f"{API_BASE_URL}/exercise-plan/{self.user_id}")
            if response.status_code == 200:
                data = response.json()
                self.log(f"✅ Exercise plan generated successfully: Plan ID {data.get('id')}")
                plan_data = data.get('plan', {})
                exercises = plan_data.get('exercises', [])
                if exercises:
                    self.log(f"   - Number of exercises: {len(exercises)}")
                    self.log(f"   - First exercise: {exercises[0].get('name', 'N/A')}")
                return True
            else:
                self.log(f"❌ Exercise plan generation failed: {response.status_code} - {response.text}", "ERROR")
                return False
        except Exception as e:
            self.log(f"❌ Exercise plan generation error: {str(e)}", "ERROR")
            return False
    
    def test_get_exercise_plan(self):
        """Test retrieving exercise plan"""
        if not self.user_id:
            self.log("❌ No user ID available for testing", "ERROR")
            return False
            
        self.log("Testing get exercise plan...")
        try:
            response = self.session.get(f"{API_BASE_URL}/exercise-plan/{self.user_id}")
            if response.status_code == 200:
                data = response.json()
                self.log(f"✅ Exercise plan retrieved successfully")
                plan_data = data.get('plan_data', {})
                if plan_data:
                    self.log(f"   - Plan contains: {list(plan_data.keys())}")
                return True
            else:
                self.log(f"❌ Get exercise plan failed: {response.status_code} - {response.text}", "ERROR")
                return False
        except Exception as e:
            self.log(f"❌ Get exercise plan error: {str(e)}", "ERROR")
            return False
    
    def test_health_tracking(self):
        """Test health tracking endpoints"""
        if not self.user_id:
            self.log("❌ No user ID available for testing", "ERROR")
            return False
            
        self.log("Testing health tracking...")
        success_count = 0
        
        # Test weight logging
        try:
            weight_data = {"date": datetime.now().isoformat(), "weight": 69.5}
            response = self.session.post(f"{API_BASE_URL}/health-tracking/{self.user_id}/weight", json=weight_data)
            if response.status_code == 200:
                self.log("✅ Weight logging successful")
                success_count += 1
            else:
                self.log(f"❌ Weight logging failed: {response.status_code} - {response.text}", "ERROR")
        except Exception as e:
            self.log(f"❌ Weight logging error: {str(e)}", "ERROR")
        
        # Test sleep logging
        try:
            sleep_data = {"date": datetime.now().isoformat(), "hours": 7.5}
            response = self.session.post(f"{API_BASE_URL}/health-tracking/{self.user_id}/sleep", json=sleep_data)
            if response.status_code == 200:
                self.log("✅ Sleep logging successful")
                success_count += 1
            else:
                self.log(f"❌ Sleep logging failed: {response.status_code} - {response.text}", "ERROR")
        except Exception as e:
            self.log(f"❌ Sleep logging error: {str(e)}", "ERROR")
        
        # Test exercise logging
        try:
            exercise_data = {"date": datetime.now().isoformat(), "completed": True, "exercise_name": "Morning Yoga"}
            response = self.session.post(f"{API_BASE_URL}/health-tracking/{self.user_id}/exercise", json=exercise_data)
            if response.status_code == 200:
                self.log("✅ Exercise logging successful")
                success_count += 1
            else:
                self.log(f"❌ Exercise logging failed: {response.status_code} - {response.text}", "ERROR")
        except Exception as e:
            self.log(f"❌ Exercise logging error: {str(e)}", "ERROR")
        
        # Test getting all tracking data
        try:
            response = self.session.get(f"{API_BASE_URL}/health-tracking/{self.user_id}")
            if response.status_code == 200:
                data = response.json()
                self.log("✅ Health tracking data retrieval successful")
                self.log(f"   - Weight logs: {len(data.get('weight_logs', []))}")
                self.log(f"   - Sleep logs: {len(data.get('sleep_logs', []))}")
                self.log(f"   - Exercise logs: {len(data.get('exercise_logs', []))}")
                success_count += 1
            else:
                self.log(f"❌ Get health tracking failed: {response.status_code} - {response.text}", "ERROR")
        except Exception as e:
            self.log(f"❌ Get health tracking error: {str(e)}", "ERROR")
        
        return success_count == 4
    
    def test_reminders(self):
        """Test reminders endpoints"""
        if not self.user_id:
            self.log("❌ No user ID available for testing", "ERROR")
            return False
            
        self.log("Testing reminders...")
        
        # Test getting reminders
        try:
            response = self.session.get(f"{API_BASE_URL}/reminders/{self.user_id}")
            if response.status_code == 200:
                data = response.json()
                self.log(f"✅ Reminders retrieved successfully: {len(data)} reminders")
                if data:
                    self.reminder_id = data[0].get("_id")
                    self.log(f"   - First reminder: {data[0].get('type')} at {data[0].get('time')}")
                    
                    # Test updating a reminder
                    if self.reminder_id:
                        update_data = {"type": "breakfast", "time": "08:30", "enabled": True}
                        update_response = self.session.put(f"{API_BASE_URL}/reminders/{self.reminder_id}", json=update_data)
                        if update_response.status_code == 200:
                            self.log("✅ Reminder update successful")
                            return True
                        else:
                            self.log(f"❌ Reminder update failed: {update_response.status_code} - {update_response.text}", "ERROR")
                            return False
                return True
            else:
                self.log(f"❌ Get reminders failed: {response.status_code} - {response.text}", "ERROR")
                return False
        except Exception as e:
            self.log(f"❌ Reminders error: {str(e)}", "ERROR")
            return False
    
    def run_all_tests(self):
        """Run all API tests"""
        self.log("=" * 60)
        self.log("SMART DIET APP BACKEND API TESTING")
        self.log("=" * 60)
        
        tests = [
            ("Health Check", self.test_health_check),
            ("Create User", self.test_create_user),
            ("Get User", self.test_get_user),
            ("Generate Diet Plan", self.test_generate_diet_plan),
            ("Get Diet Plan", self.test_get_diet_plan),
            ("Generate Exercise Plan", self.test_generate_exercise_plan),
            ("Get Exercise Plan", self.test_get_exercise_plan),
            ("Health Tracking", self.test_health_tracking),
            ("Reminders", self.test_reminders),
        ]
        
        results = {}
        for test_name, test_func in tests:
            self.log(f"\n--- {test_name} ---")
            try:
                results[test_name] = test_func()
            except Exception as e:
                self.log(f"❌ {test_name} failed with exception: {str(e)}", "ERROR")
                results[test_name] = False
        
        # Summary
        self.log("\n" + "=" * 60)
        self.log("TEST SUMMARY")
        self.log("=" * 60)
        
        passed = sum(1 for result in results.values() if result)
        total = len(results)
        
        for test_name, result in results.items():
            status = "✅ PASS" if result else "❌ FAIL"
            self.log(f"{test_name}: {status}")
        
        self.log(f"\nOverall: {passed}/{total} tests passed")
        
        if self.user_id:
            self.log(f"Test user ID: {self.user_id}")
        
        return results

if __name__ == "__main__":
    tester = APITester()
    results = tester.run_all_tests()
    
    # Exit with error code if any tests failed
    if not all(results.values()):
        sys.exit(1)