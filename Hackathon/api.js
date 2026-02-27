/* ============================================================
   NEXUS – Frontend API Client  (v2 – tight DOM wiring)
   Talks to FastAPI backend at :8000
   ============================================================ */

const API_BASE = "";          // same-origin: frontend served by FastAPI on :8000


/* ── Auth state ─────────────────────────────────────────────── */
const Auth = {
    get token() { return localStorage.getItem("smx_token"); },
    get userId() { return parseInt(localStorage.getItem("smx_user_id") || "0"); },
    get role() { return localStorage.getItem("smx_role") || "candidate"; },
    save(token, userId, role) {
        localStorage.setItem("smx_token", token);
        localStorage.setItem("smx_user_id", String(userId));
        localStorage.setItem("smx_role", role);
    },
    clear() {
        ["smx_token", "smx_user_id", "smx_role"].forEach(k => localStorage.removeItem(k));
    }
};

/* ── Generic fetch ───────────────────────────────────────────── */
async function apiFetch(method, path, body = null) {
    const opts = { method, headers: { "Content-Type": "application/json" } };
    if (body) opts.body = JSON.stringify(body);
    try {
        const res = await fetch(API_BASE + path, opts);
        const data = await res.json();
        if (!res.ok) { showToast(data.detail || "Request failed.", "error"); return null; }
        return data;
    } catch {
        showToast("Cannot reach backend. Is the server running on port 8000?", "error");
        return null;
    }
}

/* ── Toast ───────────────────────────────────────────────────── */
function showToast(msg, type = "info") {
    document.getElementById("smx-toast")?.remove();
    const C = { info: "#4F6EF7", success: "#34D399", error: "#F87171", warning: "#FBBF24" };
    const I = { info: "ℹ", success: "✓", error: "✕", warning: "⚠" };
    const t = Object.assign(document.createElement("div"), { id: "smx-toast" });
    t.style.cssText = `position:fixed;bottom:24px;right:24px;z-index:9999;
    background:var(--bg-card,#1a2033);border:1px solid ${C[type]}40;border-radius:10px;
    padding:12px 18px;display:flex;align-items:center;gap:10px;
    font-size:.875rem;color:var(--text-primary,#e2e8f0);
    box-shadow:0 8px 32px rgba(0,0,0,.5);animation:smxSlide .25s ease;max-width:380px;`;
    t.innerHTML = `<span style="color:${C[type]};font-weight:700">${I[type]}</span><span>${msg}</span>`;
    if (!document.getElementById("_smx_ks")) {
        const s = document.createElement("style");
        s.id = "_smx_ks";
        s.textContent = `@keyframes smxSlide{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}`;
        document.head.appendChild(s);
    }
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 4500);
}

/* ── Loading overlay ─────────────────────────────────────────── */
function showLoading(msg = "Processing…") {
    hideLoading();
    const d = Object.assign(document.createElement("div"), { id: "smx-loading" });
    d.style.cssText = `position:fixed;inset:0;background:rgba(0,0,0,.55);
    backdrop-filter:blur(4px);z-index:9998;display:flex;flex-direction:column;
    align-items:center;justify-content:center;gap:16px;`;
    d.innerHTML = `<div style="width:40px;height:40px;border:3px solid rgba(79,110,247,.2);
    border-top-color:#4F6EF7;border-radius:50%;animation:smxSpin .7s linear infinite;"></div>
    <div style="color:#94a3b8;font-size:.875rem">${msg}</div>
    <style>@keyframes smxSpin{to{transform:rotate(360deg)}}</style>`;
    document.body.appendChild(d);
}
function hideLoading() { document.getElementById("smx-loading")?.remove(); }

/* ── Tag helper ─────────────────────────────────────────────── */
function getTags(containerId) {
    return Array.from(document.querySelectorAll(`#${containerId} .tag`))
        .map(t => (t.dataset.val || t.textContent.replace(/×/g, "").trim()).trim())
        .filter(Boolean);
}

/* ================================================================
   AUTH
   ================================================================ */
async function apiSignup(email, password, role, name = "", institution = "") {
    showLoading("Creating account…");
    const data = await apiFetch("POST", "/api/auth/signup",
        { email, password, role, name, institution });
    hideLoading();
    if (data) {
        Auth.save(data.access_token, data.user_id, data.role);
        showToast("Account created! Redirecting…", "success");
    }
    return data;
}

async function apiLogin(email, password, role) {
    showLoading("Signing in…");
    const data = await apiFetch("POST", "/api/auth/login", { email, password, role });
    hideLoading();
    if (data) {
        Auth.save(data.access_token, data.user_id, data.role);
        showToast("Welcome back!", "success");
    }
    return data;
}

/* ================================================================
   CANDIDATE BIO  –  bio.html
   ================================================================ */
async function apiSaveBio() {
    if (!Auth.userId) {
        showToast("Not logged in – profile saved locally only.", "warning");
        return true; // allow navigation
    }

    const fname = document.getElementById("inp-fname")?.value.trim() || "";
    const lname = document.getElementById("inp-lname")?.value.trim() || "";
    if (!fname) { showToast("Please enter your first name.", "warning"); return false; }

    const domain = document.querySelector(".domain-option.selected")?.dataset.domain || "";
    if (!domain) { showToast("Please select a domain.", "warning"); return false; }

    const bio = {
        first_name: fname,
        last_name: lname,
        institution: document.getElementById("inp-inst")?.value.trim() || "",
        programme: document.getElementById("inp-prog")?.value || "",
        grad_year: document.getElementById("inp-year")?.value || "",
        cgpa: parseFloat(document.querySelector('input[type="number"]')?.value) || null,
        domain,
        specialization: document.getElementById("inp-spec")?.value.trim() || "",
        career_objective: document.querySelector("textarea")?.value.trim() || "",
        skills: getTags("skills-container"),
        languages: getTags("langs-container"),
        github_url: document.querySelector('input[placeholder*="github"]')?.value.trim() || "",
        linkedin_url: document.querySelector('input[placeholder*="linkedin"]')?.value.trim() || "",
        portfolio_url: document.querySelector('input[placeholder*="yoursite"]')?.value.trim() || "",
    };

    showLoading("Saving profile & computing skill match…");
    const data = await apiFetch("POST", `/api/candidates/bio?user_id=${Auth.userId}`, bio);
    hideLoading();

    if (data) {
        showToast(`Profile saved! Skill score: ${data.skill_score}%`, "success");
        if (data.matched_keywords?.length)
            showToast(`Top matches: ${data.matched_keywords.slice(0, 3).join(", ")}`, "info");
        // Show skill score on page
        const bar = document.getElementById("complete-bar");
        const pct = document.getElementById("complete-pct");
        if (bar) bar.style.width = data.skill_score + "%";
        if (pct) pct.textContent = data.skill_score + "% skill match";
    }
    return !!data;
}

/* ================================================================
   PROJECTS  –  projects.html
   ================================================================ */
function collectProjects() {
    const cards = document.querySelectorAll(".project-card");
    const list = [];
    cards.forEach((card, idx) => {
        const title = card.querySelector('[id^="ptitle"]')?.value?.trim()
            || card.querySelector('input[placeholder*="e.g."]')?.value?.trim()
            || card.querySelector('input[type="text"]')?.value?.trim() || "";
        const desc = card.querySelector(".editor-area")?.value?.trim()
            || card.querySelector("textarea")?.value?.trim() || "";
        if (!title || !desc) return;

        const techId = `tech-${idx + 1}`;
        const role = card.querySelector(".role-pill.selected")?.textContent?.trim() || "";
        const selects = card.querySelectorAll("select");

        list.push({
            title,
            description: desc,
            project_type: selects[0]?.value || "",
            technologies: getTags(techId),
            role,
            outcomes: card.querySelectorAll("textarea")[1]?.value?.trim() || "",
            duration: card.querySelector('[id^="pdur"]')?.value || selects[1]?.value || "",
            complexity: card.querySelector('[id^="pcomp"]')?.value || selects[2]?.value || "",
            github_url: card.querySelector('input[placeholder*="github"]')?.value?.trim() || "",
            demo_url: card.querySelector('input[placeholder*="demo"]')?.value?.trim()
                || card.querySelector('input[placeholder*="Demo"]')?.value?.trim() || "",
        });
    });
    return list;
}

async function apiSubmitProjects() {
    const projects = collectProjects();
    if (!projects.length) {
        showToast("Please add at least one project with a title and description.", "warning");
        return false;
    }

    if (!Auth.userId) {
        showToast("Not logged in – skipping AI analysis.", "warning");
        return true;
    }

    showLoading("🤖 Gemini AI is analyzing your projects…");
    const data = await apiFetch("POST", "/api/projects/submit",
        { user_id: Auth.userId, projects });
    hideLoading();

    if (data) {
        showToast(`${projects.length} project(s) analyzed! Overall: ${data.overall_project_score}%`, "success");
        sessionStorage.setItem("smx_project_score", data.overall_project_score);

        // Inject AI analysis badges into each project card
        data.analyses?.forEach((a, i) => {
            const card = document.querySelectorAll(".project-card")[i];
            if (!card) return;
            card.querySelector(".ai-analysis-badge")?.remove();
            const badge = document.createElement("div");
            badge.className = "ai-analysis-badge";
            badge.style.cssText = "margin-top:12px;padding:12px 14px;" +
                "background:rgba(79,110,247,.06);border:1px solid rgba(79,110,247,.18);" +
                "border-radius:10px;animation:smxSlide .3s ease;";
            badge.innerHTML = `
        <div style="font-size:11px;font-weight:700;color:#4F6EF7;letter-spacing:.05em;margin-bottom:6px">
          🤖 AI ANALYSIS
        </div>
        <div style="font-size:12px;color:#94a3b8;line-height:1.6">${a.ai_summary}</div>
        <div style="display:flex;gap:16px;margin-top:8px;font-size:11px;font-weight:600">
          <span style="color:#4F6EF7">Depth&nbsp;${a.depth_score}%</span>
          <span style="color:#2DD4BF">Impact&nbsp;${a.impact_score}%</span>
          <span style="color:#A78BFA">Complexity&nbsp;${a.complexity_score}%</span>
        </div>`;
            const body = card.querySelector(".project-card-body") || card;
            body.appendChild(badge);
        });
    }
    return !!data;
}

/* ================================================================
   EVALUATION  –  evaluation.html
   ================================================================ */
async function apiSubmitEvaluation(userAnswers, timeTaken, violations) {
    if (!Auth.userId) {
        showToast("Not logged in – skipping score save.", "warning");
        return true;
    }

    showLoading("Scoring your evaluation…");
    const data = await apiFetch("POST", "/api/evaluation/submit", {
        user_id: Auth.userId,
        answers: userAnswers,
        time_taken_secs: timeTaken,
        tab_violations: violations
    });
    hideLoading();

    if (data) {
        if (data.integrity_flag)
            showToast(`Score: ${data.score}% — ⚠ Integrity flag raised (${violations} violations)`, "warning");
        else
            showToast(`Evaluation complete! Score: ${data.score}%  (${data.correct}/${data.total} correct)`, "success");

        sessionStorage.setItem("smx_eval_score", data.score);

        // Trigger ranking re-computation asynchronously
        apiFetch("POST", "/api/rankings/compute").then(r => {
            if (r) showToast("AI rankings updated.", "info");
        });
    }
    return !!data;
}

/* ================================================================
   RANKINGS  –  results.html
   ================================================================ */
async function loadLiveRankings() {
    showLoading("Fetching AI-generated rankings…");
    const data = await apiFetch("GET", "/api/rankings");
    hideLoading();
    if (!data) {
        showToast("Showing demo rankings. Complete all steps to see your real score.", "info");
        return;
    }
    renderRankings(data);
}

function renderRankings(data) {
    // --- Update stat cards ---
    const vals = document.querySelectorAll(".stat-value");
    if (vals[0]) vals[0].textContent = data.total_candidates;
    if (vals[1]) vals[1].textContent = data.avg_score + "%";
    if (vals[2]) vals[2].textContent = data.ai_confidence + "%";

    // --- Find the ranking list container ---
    const container = document.querySelector("#tab-rankings .results-layout > div:first-child");
    if (!container) return;

    // Remove old demo rank cards (keep filter bar)
    container.querySelectorAll(".rank-card").forEach(c => c.remove());

    const COLORS = ["av-purple", "av-teal", "av-blue", "av-green", "av-amber"];
    const RANK_NUM_CLASS = ["rank-number--1", "rank-number--2", "rank-number--3", "", ""];

    data.rankings.slice(0, 10).forEach((c, i) => {
        const name = c.name || "Anonymous";
        const parts = name.split(" ").filter(Boolean);
        const initials = parts.length > 1
            ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
            : (parts[0] ? parts[0][0] : "?").toUpperCase();
        const isTop = i === 0;
        const card = document.createElement("div");
        card.className = `rank-card${isTop ? " rank-card--top" : ""} fade-in`;
        card.id = `rc-${c.user_id || i}`;

        card.innerHTML = `
      <div class="rank-header" onclick="toggleRank('${card.id}')">
        <div class="rank-number ${RANK_NUM_CLASS[i] || ''}">${i + 1}</div>
        <div class="rank-avatar ${COLORS[i % COLORS.length]}">${initials}</div>
        <div style="flex:1">
          <div style="display:flex;align-items:center;gap:8px">
            <span style="font-size:var(--text-base);font-weight:600;color:var(--text-primary)">${c.name}</span>
            ${isTop ? '<div class="badge badge--brand" style="font-size:10px;padding:2px 7px">Top Candidate</div>' : ''}
          </div>
          <div style="font-size:var(--text-xs);color:var(--text-muted);margin-top:2px">${c.institution} · ${c.domain} · ${c.grad_year || ''}</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <div style="text-align:right">
            <div class="score-pct">${c.overall_score}%</div>
            <div style="font-size:10px;color:var(--text-muted)">Match Score</div>
          </div>
          <span class="chevron-icon">▶</span>
        </div>
      </div>
      <div class="rank-body" style="padding-top:16px;display:none">
        <div style="margin-bottom:16px">
          <div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.06em;color:var(--text-muted);margin-bottom:8px">Score Breakdown</div>
          ${_scoreRow("Skills", c.skill_score, "")}
          ${_scoreRow("Projects", c.project_score, "progress-bar-fill--teal")}
          ${_scoreRow("Evaluation", c.evaluation_score, "progress-bar-fill--purple")}
          ${_scoreRow("Cultural Fit", c.cultural_fit_score, "progress-bar-fill--green")}
        </div>
        <div class="ai-card" style="margin-bottom:16px">
          <div class="ai-card-header">🤖 AI Reasoning</div>
          <div style="font-size:var(--text-sm);color:var(--text-secondary);line-height:1.7">${c.ai_reasoning}</div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
          <div>
            <div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.06em;color:var(--text-muted);margin-bottom:6px">Top Skills</div>
            <div style="display:flex;flex-wrap:wrap;gap:5px">
              ${(c.top_skills || []).map(s => `<div class="tag">${s}</div>`).join("")}
            </div>
          </div>
          <div>
            <div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.06em;color:var(--danger);margin-bottom:6px">Skill Gaps</div>
            <div style="display:flex;flex-wrap:wrap;gap:5px">
              ${(c.skill_gaps || []).map(s => `<div class="tag tag--gap">${s}</div>`).join("")}
            </div>
          </div>
        </div>
        <div class="card card--elevated">
          <div style="font-size:var(--text-sm);font-weight:600;color:var(--text-secondary);margin-bottom:8px">💡 Improvement Suggestions</div>
          ${(c.improvement_suggestions || []).map(s => `
            <div class="improve-item">
              <span class="improve-arrow">→</span>
              <div class="improve-text">${s}</div>
            </div>`).join("")}
        </div>
      </div>`;

        container.insertAdjacentElement("afterbegin", card);
    });

    // Re-initialise expand/collapse + animate bars
    if (typeof initRankCards === "function") initRankCards();
    // Auto-expand first card
    const first = container.querySelector(".rank-card");
    if (first) {
        const body = first.querySelector(".rank-body");
        const chev = first.querySelector(".chevron-icon");
        if (body) body.style.display = "block";
        if (chev) chev.textContent = "▼";
    }
    setTimeout(() => {
        if (typeof animateProgressBars === "function") animateProgressBars();
    }, 150);

    showToast(`Loaded live rankings for ${data.total_candidates} candidate(s)!`, "success");
}

function _scoreRow(label, value, cls) {
    return `<div class="score-row">
    <div class="score-row-label">${label}</div>
    <div class="progress-bar-wrap" style="flex:1">
      <div class="progress-bar-fill ${cls}" data-width="${value}%" style="width:0%"></div>
    </div>
    <div class="score-row-val">${value}%</div>
  </div>`;
}

/* ================================================================
   NAVBAR STATUS INDICATOR
   ================================================================ */
function injectNavStatus() {
    if (!Auth.userId) return;
    const nav = document.querySelector(".navbar__nav");
    if (!nav || nav.querySelector("#smx-nav-status")) return;
    const pill = document.createElement("div");
    pill.id = "smx-nav-status";
    pill.style.cssText = "margin-left:8px;font-size:11px;color:var(--success,#34D399);" +
        "display:flex;align-items:center;gap:4px;";
    pill.innerHTML = `<span style="width:6px;height:6px;border-radius:50%;background:var(--success,#34D399)"></span>
    Logged in (${Auth.role})`;
    nav.appendChild(pill);
}

/* ================================================================
   PAGE DETECTION + AUTO-INIT
   ================================================================ */
document.addEventListener("DOMContentLoaded", () => {
    injectNavStatus();
    const path = location.pathname;

    if (path.includes("bio.html")) {
        // Wire "Save & Continue" button
        const continueBtn = document.getElementById("bio-continue-btn")
            || document.querySelector('button[onclick*="projects.html"]');
        if (continueBtn) {
            continueBtn.removeAttribute("onclick");
            continueBtn.addEventListener("click", async () => {
                const ok = await apiSaveBio();
                if (ok) window.location.href = "projects.html";
            });
        }
    }

    if (path.includes("projects.html")) {
        // Wire "Save & Continue" button
        const continueBtn = document.getElementById("proj-continue-btn")
            || document.querySelector('button[onclick*="evaluation.html"]');
        if (continueBtn) {
            continueBtn.removeAttribute("onclick");
            continueBtn.addEventListener("click", async () => {
                const ok = await apiSubmitProjects();
                if (ok) setTimeout(() => window.location.href = "evaluation.html", 1800);
            });
        }
    }

    if (path.includes("results.html")) {
        loadLiveRankings();
    }
});
