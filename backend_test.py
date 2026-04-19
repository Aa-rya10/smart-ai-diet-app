"""
Backend API tests for Smart Diet App.
Focuses on tasks in test_result.md current_focus:
- AI Diet Plan Generation (gemini-2.5-pro with medical context + warnings)
- AI Exercise Plan Generation (gemini-2.5-pro with medical context + warnings)
- Medical Report Analysis (image + PDF)
- AI Coach Chat
- User Update Endpoint (flexible dict; preserves medical_analysis)
"""
import base64
import io
import sys
import time
from pathlib import Path

import requests
from PIL import Image, ImageDraw
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas

# Load backend URL from frontend/.env (Expo app uses EXPO_PUBLIC_BACKEND_URL)
FRONTEND_ENV = Path("/app/frontend/.env")
BACKEND_URL = None
for line in FRONTEND_ENV.read_text().splitlines():
    if line.startswith("EXPO_PUBLIC_BACKEND_URL="):
        BACKEND_URL = line.split("=", 1)[1].strip().strip('"')
        break
    if line.startswith("REACT_APP_BACKEND_URL="):
        BACKEND_URL = line.split("=", 1)[1].strip().strip('"')
        break

if not BACKEND_URL:
    print("ERROR: backend URL not found")
    sys.exit(1)

API = BACKEND_URL.rstrip("/") + "/api"
print(f"Using backend URL: {API}")

results = []  # list of (name, passed, detail)


def record(name, passed, detail=""):
    status = "PASS" if passed else "FAIL"
    print(f"[{status}] {name}: {detail}")
    results.append((name, passed, detail))


def make_photo_base64():
    img = Image.new("RGB", (300, 400), color=(220, 200, 180))
    d = ImageDraw.Draw(img)
    d.ellipse((110, 40, 190, 120), fill=(230, 200, 170))
    d.rectangle((100, 120, 200, 300), fill=(80, 120, 180))
    d.rectangle((110, 300, 145, 390), fill=(60, 60, 80))
    d.rectangle((155, 300, 190, 390), fill=(60, 60, 80))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    return base64.b64encode(buf.getvalue()).decode()


def make_medical_report_image_base64():
    img = Image.new("RGB", (800, 1000), color=(255, 255, 255))
    d = ImageDraw.Draw(img)
    lines = [
        "CITY HEALTH DIAGNOSTICS",
        "Patient: John Smith    Age: 45    DOB: 1980-03-12",
        "Date of Report: 2026-04-01",
        "",
        "BLOOD TEST RESULTS:",
        "Total Cholesterol: 260 mg/dL  (HIGH - ref < 200)",
        "LDL Cholesterol:   180 mg/dL  (HIGH)",
        "HDL Cholesterol:    38 mg/dL  (LOW)",
        "Triglycerides:     220 mg/dL  (HIGH)",
        "Fasting Glucose:   145 mg/dL  (HIGH - pre-diabetic range)",
        "HbA1c:             6.8 %      (elevated)",
        "Hemoglobin:       13.5 g/dL   (normal)",
        "",
        "VITALS:",
        "Blood Pressure: 148/95 mmHg (Stage 1 Hypertension)",
        "",
        "DOCTOR'S NOTES:",
        "Patient shows elevated cholesterol, pre-diabetic glucose",
        "levels, and stage 1 hypertension. Recommend low-sodium,",
        "low-sugar diet. Avoid fried/processed foods. Reduce",
        "saturated fats. Start moderate-intensity exercise but",
        "avoid heavy weightlifting until BP controlled.",
        "",
        "MEDICATIONS: Metformin 500mg BD, Atorvastatin 20mg OD",
    ]
    y = 30
    for line in lines:
        d.text((30, y), line, fill=(0, 0, 0))
        y += 28
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return base64.b64encode(buf.getvalue()).decode()


def make_medical_report_pdf_base64():
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    c.setFont("Helvetica-Bold", 14)
    c.drawString(50, 750, "CITY HEALTH DIAGNOSTICS - Blood Test Report")
    c.setFont("Helvetica", 11)
    y = 720
    lines = [
        "Patient: Michael Roberts    Age: 52    Date: 2026-04-02",
        "",
        "BLOOD TEST RESULTS:",
        "Total Cholesterol: 275 mg/dL  (HIGH - reference < 200)",
        "LDL Cholesterol:   195 mg/dL  (HIGH)",
        "HDL Cholesterol:    35 mg/dL  (LOW)",
        "Triglycerides:     250 mg/dL  (HIGH)",
        "Fasting Blood Sugar: 160 mg/dL (HIGH - diabetic range)",
        "HbA1c:             7.5%       (diabetic)",
        "Hemoglobin:        12.8 g/dL  (slightly low)",
        "",
        "VITALS:",
        "Blood Pressure: 155/98 mmHg (Stage 2 Hypertension)",
        "",
        "DOCTOR'S NOTES:",
        "Patient diagnosed with type-2 diabetes, hypertension and",
        "hyperlipidemia. Strictly avoid sugary foods, refined carbs,",
        "fried foods, and high-sodium items. Recommend DASH diet.",
        "Start with low-impact exercise (walking, swimming). Avoid",
        "intense weightlifting and high-impact activities until BP",
        "is controlled.",
        "",
        "MEDICATIONS: Metformin 1000mg BD, Losartan 50mg OD,",
        "Atorvastatin 40mg OD.",
    ]
    for line in lines:
        c.drawString(50, y, line)
        y -= 18
    c.showPage()
    c.save()
    return base64.b64encode(buf.getvalue()).decode()


# ---------- 1. Create user ----------
print("\n=== Creating test user ===")
photo_b64 = make_photo_base64()
new_user_payload = {
    "name": "Priya Sharma",
    "email": f"priya.sharma.{int(time.time())}@example.com",
    "password": "SecurePass!2026",
    "photo": photo_b64,
    "age": 38,
    "height": 162.0,
    "weight": 74.5,
    "medical_issues": "Mild acid reflux",
    "dietary_preferences": ["vegetarian", "low-sodium"],
}
r = requests.post(f"{API}/users", json=new_user_payload, timeout=30)
if r.status_code != 200:
    record("Create user", False, f"HTTP {r.status_code} - {r.text[:200]}")
    sys.exit(1)
user_id = r.json()["id"]
record("Create user", True, f"user_id={user_id}")

# ---------- 2. Diet plan BEFORE medical analysis ----------
print("\n=== Diet plan (pre-medical-analysis) ===")
r = requests.post(f"{API}/diet-plan/{user_id}", timeout=180)
if r.status_code != 200:
    record("POST /api/diet-plan (pre-medical)", False, f"HTTP {r.status_code} - {r.text[:400]}")
else:
    plan = r.json().get("plan", {})
    has_meals = all(k in plan for k in ("breakfast", "lunch", "dinner"))
    has_warnings_key = "warnings" in plan
    record(
        "POST /api/diet-plan (pre-medical)",
        has_meals and has_warnings_key,
        f"keys={list(plan.keys())[:8]} warnings={plan.get('warnings')}",
    )
    rg = requests.get(f"{API}/diet-plan/{user_id}", timeout=30)
    record("GET /api/diet-plan (pre)", rg.status_code == 200, f"HTTP {rg.status_code}")

# ---------- 3. Exercise plan BEFORE medical analysis ----------
print("\n=== Exercise plan (pre-medical-analysis) ===")
r = requests.post(f"{API}/exercise-plan/{user_id}", timeout=180)
if r.status_code != 200:
    record("POST /api/exercise-plan (pre-medical)", False, f"HTTP {r.status_code} - {r.text[:400]}")
else:
    plan = r.json().get("plan", {})
    has_exercises = isinstance(plan.get("exercises"), list) and len(plan["exercises"]) >= 3
    has_warnings_key = "warnings" in plan
    record(
        "POST /api/exercise-plan (pre-medical)",
        has_exercises and has_warnings_key,
        f"count={len(plan.get('exercises', []))} warnings={plan.get('warnings')}",
    )
    rg = requests.get(f"{API}/exercise-plan/{user_id}", timeout=30)
    record("GET /api/exercise-plan (pre)", rg.status_code == 200, f"HTTP {rg.status_code}")

# ---------- 4. Medical Report Analysis - Image ----------
print("\n=== Medical Report Analysis (IMAGE) ===")
img_b64 = make_medical_report_image_base64()
r = requests.post(
    f"{API}/analyze-medical-report",
    json={"user_id": user_id, "report_image": img_b64},
    timeout=180,
)
if r.status_code != 200:
    record("POST /api/analyze-medical-report (image)", False, f"HTTP {r.status_code} - {r.text[:400]}")
else:
    analysis = r.json()
    has_findings = "findings" in analysis
    has_restrictions = "dietary_restrictions" in analysis
    has_limits = "exercise_limitations" in analysis
    record(
        "POST /api/analyze-medical-report (image)",
        has_findings and has_restrictions and has_limits,
        f"concerns={analysis.get('concerns')}, dietary_restrictions={analysis.get('dietary_restrictions')}",
    )
    ru = requests.get(f"{API}/users/{user_id}", timeout=30)
    persisted = "medical_analysis" in (ru.json() if ru.ok else {})
    record("medical_analysis persisted on user (after image)", persisted,
           f"has={persisted}")

# ---------- 5. Diet plan AFTER medical analysis ----------
print("\n=== Diet plan (POST-medical-analysis, expect warnings) ===")
r = requests.post(f"{API}/diet-plan/{user_id}", timeout=180)
if r.status_code != 200:
    record("POST /api/diet-plan (post-medical)", False, f"HTTP {r.status_code} - {r.text[:400]}")
else:
    plan = r.json().get("plan", {})
    warnings = plan.get("warnings")
    ok = isinstance(warnings, list) and len(warnings) > 0
    record(
        "Diet plan includes populated warnings after medical analysis",
        ok,
        f"warnings={warnings}",
    )

# ---------- 6. Exercise plan AFTER medical analysis ----------
print("\n=== Exercise plan (POST-medical-analysis, expect warnings) ===")
r = requests.post(f"{API}/exercise-plan/{user_id}", timeout=180)
if r.status_code != 200:
    record("POST /api/exercise-plan (post-medical)", False, f"HTTP {r.status_code} - {r.text[:400]}")
else:
    plan = r.json().get("plan", {})
    warnings = plan.get("warnings")
    ok = isinstance(warnings, list) and len(warnings) > 0
    record(
        "Exercise plan includes populated warnings after medical analysis",
        ok,
        f"warnings={warnings}",
    )

# ---------- 7. Medical Report Analysis - PDF ----------
print("\n=== Medical Report Analysis (PDF) ===")
pdf_b64 = make_medical_report_pdf_base64()
r = requests.post(
    f"{API}/analyze-medical-report-pdf",
    json={"user_id": user_id, "pdf_base64": pdf_b64, "file_name": "blood_report.pdf"},
    timeout=180,
)
if r.status_code != 200:
    record("POST /api/analyze-medical-report-pdf", False, f"HTTP {r.status_code} - {r.text[:400]}")
else:
    analysis = r.json()
    ok = "findings" in analysis and "dietary_restrictions" in analysis
    record(
        "POST /api/analyze-medical-report-pdf",
        ok,
        f"concerns={analysis.get('concerns')} dietary_restrictions={analysis.get('dietary_restrictions')}",
    )

# ---------- 8. AI Coach Chat ----------
print("\n=== AI Coach Chat ===")
coach_payload = {
    "user_id": user_id,
    "message": "I'm feeling low-energy today. Given my health report, what should I eat for lunch?",
    "history": [
        {"role": "user", "content": "Hi coach!"},
        {"role": "assistant", "content": "Hi Priya! Happy to help you with your nutrition."},
    ],
}
r = requests.post(f"{API}/ai-coach-chat", json=coach_payload, timeout=180)
if r.status_code != 200:
    record("POST /api/ai-coach-chat", False, f"HTTP {r.status_code} - {r.text[:400]}")
else:
    body = r.json()
    reply = body.get("reply", "")
    ok = isinstance(reply, str) and len(reply.strip()) > 20
    record("POST /api/ai-coach-chat", ok, f"reply_len={len(reply)} preview={reply[:160]!r}")

r = requests.post(f"{API}/ai-coach-chat", json={"user_id": user_id, "message": "  "}, timeout=30)
record("AI coach rejects empty message", r.status_code == 400, f"HTTP {r.status_code}")

# ---------- 9. User Update (flexible dict, preserves medical_analysis) ----------
print("\n=== User update flexible dict preserves medical_analysis ===")
ru_before = requests.get(f"{API}/users/{user_id}", timeout=30).json()
med_before = ru_before.get("medical_analysis")

partial_update = {"age": 39, "weight": 73.0, "dietary_preferences": ["vegetarian", "low-sodium", "low-sugar"]}
r = requests.put(f"{API}/users/{user_id}", json=partial_update, timeout=30)
record("PUT /api/users (partial dict)", r.status_code == 200, f"HTTP {r.status_code} {r.text[:100]}")

ru_after = requests.get(f"{API}/users/{user_id}", timeout=30).json()
record(
    "Partial update kept medical_analysis intact",
    ru_after.get("medical_analysis") == med_before and med_before is not None,
    f"preserved={ru_after.get('medical_analysis') == med_before}",
)
record(
    "Partial update applied new values",
    ru_after.get("age") == 39 and ru_after.get("weight") == 73.0
    and "low-sugar" in (ru_after.get("dietary_preferences") or []),
    f"age={ru_after.get('age')} weight={ru_after.get('weight')} prefs={ru_after.get('dietary_preferences')}",
)

# ---------- Summary ----------
print("\n=============== SUMMARY ===============")
passed = sum(1 for _, p, _ in results if p)
total = len(results)
for name, p, detail in results:
    print(f"{'PASS' if p else 'FAIL'}: {name}")
print(f"\n{passed}/{total} tests passed")

# Save credentials for follow-up
cred_file = Path("/app/memory/test_credentials.md")
try:
    existing = cred_file.read_text() if cred_file.exists() else ""
    addition = f"\n## Backend Test Run (auto-added)\n- user_id: {user_id}\n- email: {new_user_payload['email']}\n"
    if user_id not in existing:
        cred_file.write_text(existing + addition)
except Exception as e:
    print(f"(could not write credentials: {e})")

sys.exit(0 if passed == total else 1)
