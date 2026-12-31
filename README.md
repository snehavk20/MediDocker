# MediDocker

### An AI-Enabled Healthcare Intelligence Ecosystem Integrating Clinical Decision Support, Predictive Analytics, and Emergency Response

MediDocker keeps blood reports, prescriptions, doctor visits and medical expenses in one secure place, and uses AI to explain them in simple language.

## Features

- **Prescription reader:** reads a photo, verifies each medicine, and explains its purpose and warning
- **Blood report analysis:** reads CBC (Complete Blood Count) reports and explains each value
- **Health trends:** compares reports over time and shows real changes
- **Early screening:** checks for signs of low iron stores
- **Medi, the health assistant:** suggests which doctor to see and how urgently
- **Emergency QR:** opens a signed medical card when scanned
- **Visits and expenses:** calendar, reminders and spending charts

## Key Models

Models Used
1. Qwen2.5-VL: Reads prescriptions and acts as a backup reader for CBC reports. Runs locally using Ollama.
2. PaddleOCR: Extracts values from CBC report tables. Runs locally.
3. LightGBM: Screens for low iron stores. Runs locally.
4. Google Gemini: Powers health assistant conversations through a cloud API.

LightGBM Results
- Training data: 14,134 records from NHANES, a public US health survey.
- Testing data: 1,945 unseen records.
- AUROC: 0.836.
- Correct when predicting "likely": 91.5%.
- Correct when predicting "unlikely": 97.8%.
- People given a clear answer: 10.6%.

## AI Pipelines

**Prescription**
```text
Photo → Qwen2.5-VL reads name and dose → RxNorm verifies medicine
→ purpose and warning from trusted data → confidence score
```

**Blood report**
```text
Image/PDF → PDF text or PaddleOCR (Qwen2.5-VL if needed) → value checks
→ trends and rules → LightGBM screening → simple summary
```

**Health assistant**
```text
Message → emergency check (no AI) → user's health records
→ Gemini → specialist and urgency
```

**Emergency QR**
```text
Profile → digitally signed card → QR wallpaper → scan → verified medical details
```

## Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | React, Vite, Recharts |
| Backend | Node.js, Express, JWT |
| Database | MongoDB Atlas |
| AI service | Python, FastAPI, Ollama, PaddleOCR, LightGBM |
| External APIs | Gemini, RxNorm, openFDA |

## Project Structure

```text
MediDocker/
├── login/                  Landing page
├── meditrack/              React frontend
├── backend/                Express API, database models, encryption
├── prescription-service/   AI service
│   ├── app/                Prescription and blood report pipelines
│   ├── ml/                 Model training
│   └── tests/
└── emergency-page/         Page opened by the QR code
```

## Setup

**Requirements:** Node.js 20+, Python 3.11, MongoDB Atlas, Ollama, Gemini API key

**1. Install**
```bash
git clone <your-repo-url>
cd MediDocker
npm install
```

**2. Backend**

Create `backend/.env`:
```env
MONGO_URI=your_mongodb_url
JWT_SECRET=your_secret
MASTER_KEY=your_encryption_key
GEMINI_API_KEY=your_gemini_key
```
```bash
cd backend
npm install
mkdir uploads1
npm start
```

The emergency QR also needs its signing key at `backend/keys/emergency-signing-key.pem`.

**3. AI service** (new terminal)

Copy `.env.example` to `.env` inside `prescription-service`, then run:
```bash
cd prescription-service
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
ollama pull qwen2.5vl
uvicorn app.main:app --port 8000
```

**4. Frontend** (new terminal)
```bash
cd meditrack
npm install
npm run dev
```

Open `http://localhost:5173/login/signup.html`

## Main APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/signup`, `/login` | Account access |
| GET, POST | `/api/profile` | Health profile |
| POST | `/api/prescription/upload` | Upload a prescription |
| POST | `/api/prescription/simplify/:id` | Read and explain it |
| POST | `/api/report/upload` | Upload a blood report |
| POST | `/api/report/analyze` | Analyze it |
| GET | `/api/report/history` | Trends across reports |
| POST | `/api/chatbot/ask` | Ask the health assistant |
| GET, POST | `/api/visits` | Visits and appointments |
| GET, POST | `/api/expenses` | Expenses |
| GET | `/api/emergency-wallpaper` | Download the QR wallpaper |

All except signup and login need a JWT token.

**AI service:** `/extract`, `/cbc/extract`, `/blood/predict`, `/blood/history`

## Security

- Passwords hashed with bcrypt
- Stored files encrypted with AES-256-GCM, each with its own key
- Emergency cards signed with Ed25519, so edits are detected
- Report and prescription images are read locally; chat messages and a short health summary go to Gemini

## Limitations

- Report analysis supports CBC reports only
- Handwriting can be misread, so users should check the results
- The iron model has not been tested on Indian patients

## Team

- Sanika Ghume
- Sneha Kanhurkar
- Vedika Kulkarni

**Guide:** Prof. Shehnaz Siddique

## Disclaimer

MediDocker is an academic project. It gives information, not a medical diagnosis. In an emergency in India, call **108**.
