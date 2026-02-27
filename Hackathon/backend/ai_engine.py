"""
SkillMatchX – AI Engine  (zero external ML deps – pure Python TF-IDF)
Uses Google Gemini for:
  • Project depth / impact / complexity analysis
  • AI reasoning generation for candidate ranking
  • Skill gap identification & improvement suggestions
Uses pure-Python cosine similarity for:
  • Skill-role matching score (no scikit-learn required)
"""
import json
import os
import re
import math
from collections import Counter
from typing import List, Dict, Tuple

try:
    import google.generativeai as genai
    _GENAI_AVAILABLE = True
except Exception:
    genai = None
    _GENAI_AVAILABLE = False

from dotenv import load_dotenv

load_dotenv()

# ── Gemini Setup ──────────────────────────────────────────────────────────────

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
_model = None

def _get_model():
    global _model
    if not _GENAI_AVAILABLE:
        return None
    if _model is None and GEMINI_API_KEY and GEMINI_API_KEY != "your_gemini_api_key_here":
        genai.configure(api_key=GEMINI_API_KEY)
        _model = genai.GenerativeModel("gemini-1.5-flash")
    return _model


def _gemini(prompt: str, fallback: dict) -> dict:
    model = _get_model()
    if model is None:
        return fallback
    try:
        resp = model.generate_content(
            prompt,
            generation_config=genai.types.GenerationConfig(
                temperature=0.4, max_output_tokens=1024
            )
        )
        text = resp.text.strip()
        match = re.search(r"```(?:json)?\s*([\s\S]+?)```", text)
        if match:
            text = match.group(1).strip()
        return json.loads(text)
    except Exception as e:
        print(f"[Gemini] {e}")
        return fallback


# ── Pure-Python TF-IDF Cosine Similarity ──────────────────────────────────────

def _tokenize(text: str) -> List[str]:
    return re.findall(r"[a-z][a-z0-9+#.]*", text.lower())


def _tfidf_vector(tokens: List[str], idf: Dict[str, float]) -> Dict[str, float]:
    tf = Counter(tokens)
    total = len(tokens) or 1
    return {t: (count / total) * idf.get(t, 1.0) for t, count in tf.items()}


def _cosine(v1: Dict[str, float], v2: Dict[str, float]) -> float:
    common = set(v1) & set(v2)
    dot = sum(v1[k] * v2[k] for k in common)
    mag1 = math.sqrt(sum(x * x for x in v1.values())) or 1
    mag2 = math.sqrt(sum(x * x for x in v2.values())) or 1
    return dot / (mag1 * mag2)


# Role skill reference corpus
ROLE_CORPUS = [
    "python machine learning deep learning tensorflow pytorch nlp cv bert transformer",
    "react javascript typescript nodejs html css frontend web development api rest",
    "sql databases postgresql mysql data engineering etl pipeline spark",
    "docker kubernetes aws gcp azure cloud devops ci cd terraform ansible",
    "data science pandas numpy matplotlib seaborn statistics regression classification clustering",
    "java spring boot microservices backend rest api",
    "android ios flutter mobile kotlin swift dart",
    "cybersecurity networking penetration testing firewall encryption owasp",
]

# Build IDF from corpus
def _build_idf(corpus: List[str]) -> Dict[str, float]:
    N = len(corpus)
    df: Dict[str, int] = {}
    for doc in corpus:
        for t in set(_tokenize(doc)):
            df[t] = df.get(t, 0) + 1
    return {t: math.log((N + 1) / (count + 1)) + 1 for t, count in df.items()}

_IDF = _build_idf(ROLE_CORPUS)
_ROLE_VECS = [_tfidf_vector(_tokenize(doc), _IDF) for doc in ROLE_CORPUS]


def compute_skill_score(skills: List[str], domain: str) -> Tuple[float, List[str]]:
    if not skills:
        return 0.0, []
    cand_text = " ".join(skills)
    cand_tokens = _tokenize(cand_text)
    cand_vec = _tfidf_vector(cand_tokens, _IDF)
    best_sim = max(_cosine(cand_vec, rv) for rv in _ROLE_VECS)
    score = round(min(best_sim * 150, 100), 1)
    # Top matched terms
    matched = sorted(cand_vec, key=cand_vec.get, reverse=True)[:5]
    return score, matched


# ── Project Analysis ──────────────────────────────────────────────────────────

def analyze_project(title: str, description: str, technologies: List[str],
                    outcomes: str, complexity: str) -> dict:
    prompt = f"""
You are an expert technical evaluator for AI-based internship matching.
Analyze this internship project and return a JSON object with exactly these fields:
- depth_score: float 0-100 (technical depth, architecture, code quality signals)
- impact_score: float 0-100 (real-world outcomes, metrics, deployment, scale)
- complexity_score: float 0-100 (algorithmic complexity, novel approaches, scale)
- ai_summary: string (2-3 sentence professional evaluation; mention key strength and one improvement)

Project title: {title}
Technologies: {', '.join(technologies) or 'Not specified'}
Description: {description[:900]}
Outcomes: {outcomes or 'Not provided'}
Self-rated complexity: {complexity or 'Not provided'}

Return ONLY valid JSON. No extra text outside the JSON object.
"""
    fallback = {
        "depth_score":      _heuristic_depth(description, technologies),
        "impact_score":     _heuristic_impact(outcomes or ""),
        "complexity_score": _heuristic_complexity(complexity),
        "ai_summary": (
            f'"{title}" uses {", ".join(technologies[:3]) or "various tools"} effectively. '
            + ("Strong quantified outcomes boost impact score. " if outcomes else
               "Adding measurable outcomes would significantly improve the project score. ")
            + "Consider documenting architecture decisions for greater depth."
        )
    }
    return _gemini(prompt, fallback)


def _heuristic_depth(desc: str, techs: List[str]) -> float:
    return round(min(len(desc) / 12 + len(techs) * 5, 100), 1)

def _heuristic_impact(outcomes: str) -> float:
    kws = ["%", "users", "deployed", "reduced", "improved", "increased", "saved", "production", "live"]
    return round(min(sum(1 for k in kws if k in outcomes.lower()) * 14, 100), 1)

def _heuristic_complexity(complexity: str) -> float:
    m = {"beginner": 20.0, "intermediate": 55.0, "advanced": 80.0, "expert": 95.0}
    if not complexity:
        return 50.0
    for k, v in m.items():
        if k in complexity.lower():
            return v
    return 50.0


def compute_project_score(analyses: List[dict]) -> float:
    if not analyses:
        return 0.0
    total = sum(
        a.get("depth_score", 0) * 0.40 +
        a.get("impact_score", 0) * 0.35 +
        a.get("complexity_score", 0) * 0.25
        for a in analyses
    )
    return round(total / len(analyses), 1)


# ── Evaluation Scoring ────────────────────────────────────────────────────────

def compute_evaluation_score(answers: list, time_taken: int, tab_violations: int) -> Tuple[float, dict]:
    domain_counts: Dict[str, Dict] = {}
    for ans in answers:
        d = ans.get("domain", "General")
        if d not in domain_counts:
            domain_counts[d] = {"correct": 0, "total": 0}
        domain_counts[d]["total"] += 1
        if ans.get("selected_option") == ans.get("correct_option"):
            domain_counts[d]["correct"] += 1

    total   = sum(v["total"]   for v in domain_counts.values())
    correct = sum(v["correct"] for v in domain_counts.values())
    base    = (correct / total * 100) if total > 0 else 0.0
    time_bonus        = max(0, (1800 - time_taken) / 1800 * 5) if time_taken < 1800 else 0
    integrity_penalty = tab_violations * 3
    final  = round(max(0, min(100, base + time_bonus - integrity_penalty)), 1)

    domain_breakdown = {
        d: round(v["correct"] / v["total"] * 100, 1) if v["total"] > 0 else 0.0
        for d, v in domain_counts.items()
    }
    return final, domain_breakdown


# ── Cultural Fit ──────────────────────────────────────────────────────────────

def compute_cultural_fit(career_objective: str, domain: str) -> float:
    if not career_objective:
        return 65.0
    mission = (
        "passionate impact technology collaborative team learning scalable solutions "
        "innovation problem solving agile fast-paced growth"
    )
    obj_vec     = _tfidf_vector(_tokenize(career_objective), _IDF)
    mission_vec = _tfidf_vector(_tokenize(mission), _IDF)
    sim = _cosine(obj_vec, mission_vec)
    return round(min(sim * 200 + 45, 100), 1)


# ── Skill Gap ─────────────────────────────────────────────────────────────────

DEFAULT_ROLE_REQUIREMENTS = [
    "Python", "Machine Learning", "SQL", "Data Structures",
    "System Design", "REST APIs", "Cloud (AWS/GCP)", "Docker", "Git"
]

def compute_skill_gap(candidate_skills: List[str], role_requirements: List[str]) -> Tuple[List[str], List[str]]:
    cand_lower = {s.lower() for s in candidate_skills}
    matched, missing = [], []
    for req in role_requirements:
        if any(req.lower() in c or c in req.lower() for c in cand_lower):
            matched.append(req)
        else:
            missing.append(req)
    return matched, missing

def get_skill_gaps_for_candidate(skills: List[str]) -> List[str]:
    _, missing = compute_skill_gap(skills, DEFAULT_ROLE_REQUIREMENTS)
    return missing


# ── AI Reasoning + Suggestions ────────────────────────────────────────────────

def generate_candidate_reasoning(
    name: str, domain: str, skills: List[str],
    skill_score: float, project_score: float,
    eval_score: float, cultural_fit: float,
    skill_gaps: List[str]
) -> Tuple[str, List[str]]:
    overall = compute_final_score(skill_score, project_score, eval_score, cultural_fit)
    prompt = f"""
You are an AI evaluator for a fair, explainable internship matching platform.

Candidate: {name}
Domain: {domain}
Skills: {', '.join(skills[:8]) or 'Not specified'}
Scores — Skills: {skill_score}%, Projects: {project_score}%, Evaluation: {eval_score}%, Cultural Fit: {cultural_fit}%, Overall: {overall}%
Gaps: {', '.join(skill_gaps[:4]) if skill_gaps else 'None significant'}

Return strict JSON only:
{{
  "reasoning": "<2-3 precise sentences: top strength, alignment quality, primary gap>",
  "suggestions": ["<specific action 1>", "<specific action 2>", "<specific action 3>"]
}}
Be direct and data-specific. No generic filler.
"""
    top3 = skills[:3] if skills else [domain]
    gap1 = skill_gaps[0] if skill_gaps else "system design"
    fallback = {
        "reasoning": (
            f"{name} shows {'strong' if skill_score > 70 else 'developing'} {domain} competency "
            f"with {skill_score:.0f}% skill alignment. "
            f"Project portfolio scores {project_score:.0f}%, reflecting "
            f"{'solid' if project_score > 70 else 'early-stage'} practical experience. "
            f"{'Key gaps: ' + ', '.join(skill_gaps[:2]) + '.' if skill_gaps else 'Skill coverage is well-rounded.'}"
        ),
        "suggestions": [
            f"Complete a structured course in {gap1} to close the primary skill gap." if skill_gaps else "Contribute to an open-source project.",
            "Quantify project outcomes with real metrics (users, latency, accuracy) to boost impact score.",
            f"Build and deploy a full-stack or {domain}-specific capstone project with a public GitHub repo."
        ]
    }
    result = _gemini(prompt, fallback)
    return result.get("reasoning", fallback["reasoning"]), result.get("suggestions", fallback["suggestions"])


# ── Final Score Formula ───────────────────────────────────────────────────────

def compute_final_score(s: float, p: float, e: float, c: float) -> float:
    """MatchScore = Skills×40% + Projects×30% + Evaluation×20% + CulturalFit×10%"""
    return round(s * 0.40 + p * 0.30 + e * 0.20 + c * 0.10, 1)
