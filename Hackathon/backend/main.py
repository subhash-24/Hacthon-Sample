"""
SkillMatchX – FastAPI Main Application
Serves BOTH the frontend HTML files AND the API on port 8000.

  Frontend: http://localhost:8000/
  API Docs: http://localhost:8000/api/docs

Run with: uvicorn backend.main:app --reload --port 8000
"""
import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from backend.database import create_tables
from backend.routes import auth, candidates, projects, evaluation, rankings

# ── Paths ───────────────────────────────────────────────────────────────────

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # project root

# ── App Setup ─────────────────────────────────────────────────────────────────

app = FastAPI(
    title="NEXUS API",
    description=(
        "NEXUS (Network for Explainable Skill-based Opportunity Selection) - AI-Based Internship Matching Platform.\n\n"
        "**AI Stack:**\n"
        "- Google Gemini 1.5 Flash - project analysis & candidate reasoning\n"
        "- TF-IDF + Cosine Similarity - skill-role matching\n"
        "- Weighted formula: Skills(40%) + Projects(30%) + Evaluation(20%) + CulturalFit(10%)"
    ),
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc"
)

# ── CORS ─────────────────────────────────────────────────────────────────────

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Startup ───────────────────────────────────────────────────────────────────

@app.on_event("startup")
def startup():
    create_tables()
    print("[OK] SkillMatchX DB tables created / verified.")
    print(f"[OK] Serving frontend from: {BASE_DIR}")

# ── API Routers ───────────────────────────────────────────────────────────────

app.include_router(auth.router)
app.include_router(candidates.router)
app.include_router(projects.router)
app.include_router(evaluation.router)
app.include_router(rankings.router)

# ── Health ────────────────────────────────────────────────────────────────────

@app.get("/api/health")
def health():
    return {"status": "ok", "message": "NEXUS backend is running."}

# ── Frontend HTML Routes ───────────────────────────────────────────────────────
# Serve each HTML page explicitly so navigation works cleanly.

@app.get("/")
def serve_index():
    return FileResponse(os.path.join(BASE_DIR, "index.html"))

@app.get("/index.html")
def serve_index_html():
    return FileResponse(os.path.join(BASE_DIR, "index.html"))

@app.get("/bio.html")
def serve_bio():
    return FileResponse(os.path.join(BASE_DIR, "bio.html"))

@app.get("/projects.html")
def serve_projects():
    return FileResponse(os.path.join(BASE_DIR, "projects.html"))

@app.get("/evaluation.html")
def serve_evaluation():
    return FileResponse(os.path.join(BASE_DIR, "evaluation.html"))

@app.get("/results.html")
def serve_results():
    return FileResponse(os.path.join(BASE_DIR, "results.html"))

# ── Static assets (CSS, JS, images) ──────────────────────────────────────────
# Mount AFTER the explicit routes so /api/* paths are resolved first.

app.mount("/", StaticFiles(directory=BASE_DIR, html=True), name="static")
