# 🌙 SleepAI Pro — AI-Driven Sleep Intelligence Platform

## 📁 Project Structure
```
sleepai-pro/
├── backend/
│   ├── config/
│   │   └── db.js              ← MongoDB connection
│   ├── controllers/
│   │   └── sleepController.js ← AI analysis + all logic
│   ├── middleware/
│   │   └── errorHandler.js
│   ├── models/
│   │   └── SleepLog.js        ← MongoDB schema
│   ├── routes/
│   │   └── sleep.js           ← All API routes
│   ├── .env                   ← Config (MongoDB URI)
│   ├── package.json
│   └── server.js              ← Entry point
│
└── frontend/
    ├── css/
    │   └── style.css          ← Full premium dark UI
    ├── js/
    │   └── app.js             ← All JS logic + charts
    └── index.html             ← Main app (all pages)
```

## 🚀 How to Run

### Step 1 — Install MongoDB (optional)
- Download from https://www.mongodb.com/try/download/community
- If you skip MongoDB, the app runs in **memory mode** automatically ✅

### Step 2 — Run Desktop App (Recommended)
From the `sleepai-pro` root folder:
```bash
npm install
cd backend && npm install && cd ..
npm start
```
This launches **SleepAI Pro** as a standalone desktop application window and starts the local Express API engine automatically.

### Alternative — Server / Browser Mode
```bash
npm run start:server
```
Then open `http://localhost:5000` (health check at `http://localhost:5000/api/health`).

---

## 🔌 API Endpoints
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/sleep | Log new sleep entry |
| GET | /api/history | Get all logs |
| GET | /api/analysis | Get aggregate stats + weekly |
| GET | /api/insights | Get AI insight cards |
| DELETE | /api/sleep/:id | Delete a log |

---

## ✨ Features
| Feature | Description |
|---------|-------------|
| 🏠 Dashboard | Animated score circle, metrics, charts, stage visualization |
| 📊 History | Full log list with advanced charts (score trend, mood correlation) |
| 🧠 Insights | AI-generated personalized insight cards |
| 🤖 AI Coach | Chatbot-style coach with keyword-aware responses |
| 🌙 Bedtime | Calming mode with breathing animation and wind-down tips |
| 📈 Charts | Chart.js line + bar charts (weekly score, duration, quality, mood) |
| 🧬 Sleep Stages | Deep/REM/Light/Awake visualization with color coding |
| 📱 Responsive | Fully mobile and tablet friendly |

---

## 🎨 Design
- Dark navy/black background with neon gradients
- Glassmorphism cards with blur effects
- Cyan, purple, blue accent system
- Smooth animations throughout
- Premium health-tech feel (Oura/Whoop inspired)
