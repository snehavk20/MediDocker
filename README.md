
A Web Based Framework for Patient Centric Medical Record Digitization

## Local Development

Run the services directly from the workspace.

### 1. Backend

```bash
cd backend
npm install
npm start
```

Required backend environment variables:

```env
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
PRESCRIPTION_SERVICE_URL=http://localhost:8000
PRESCRIPTION_SERVICE_API_KEY=
```

### 2. Prescription AI service

```bash
cd prescription-service
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python scripts/download_models.py
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Optional prescription service environment variables:

```env
SERVICE_API_KEY=
PADDLE_USE_GPU=false
FUZZY_MATCH_THRESHOLD=75
RXNORM_CACHE_PATH=app/data/rxnorm_cache.json
```

### 3. Frontend

```bash
cd meditrack
npm install
npm run dev
```
