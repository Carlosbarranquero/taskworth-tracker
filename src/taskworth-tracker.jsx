import { useState, useEffect, useRef, useCallback } from "react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  LineChart, Line, CartesianGrid, Legend
} from "recharts";

// ─── Constants ───────────────────────────────────────────────────────────────

const STORAGE_TASKS_KEY = "taskworth:tasks";
const STORAGE_CATS_KEY = "taskworth:categories";

const EMOJI_OPTIONS = ["💼","📋","👤","📚","🔬","🎨","🏋️","🎵","💰","🛠️","🌍","📱","🧪","🎯","📊","🧠","❤️","🚀","⚡","🔥"];
const COLOR_OPTIONS = [
  "#3B82F6","#10B981","#F59E0B","#EF4444","#8B5CF6",
  "#EC4899","#06B6D4","#84CC16","#F97316","#6366F1",
  "#14B8A6","#E11D48","#A855F7","#0EA5E9","#FBBF24"
];

const DEFAULT_CATEGORIES = [
  { id: "cat-work", name: "Work", emoji: "💼", color: "#3B82F6" },
  { id: "cat-paper", name: "Paperwork", emoji: "📋", color: "#F59E0B" },
  { id: "cat-personal", name: "Personal", emoji: "👤", color: "#10B981" },
  { id: "cat-learning", name: "Learning", emoji: "📚", color: "#8B5CF6" },
  { id: "cat-investigation", name: "Investigation", emoji: "🔬", color: "#EC4899" },
];

const QUESTIONS = [
  { id: "q5", type: "scale", label: "¿Cuánto aprendiste?", min: 1, max: 5 },
  { id: "q7", type: "scale", label: "¿Qué impacto real tuvo en tu progreso?", min: 1, max: 5 },
  { id: "q10", type: "longtext", label: "¿Qué fue lo más difícil o destacable?", sublabel: "Notas, herramientas o conceptos nuevos" },
  {
    id: "q8", type: "choice", label: "¿Lo volverías a hacer igual?",
    options: ["Sí, exactamente igual", "Sí, pero con cambios menores", "Probablemente no", "Definitivamente no"]
  },
];

// ─── Styles ──────────────────────────────────────────────────────────────────

const fontLink = document.createElement("link");
fontLink.href = "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@300;400;500;600;700&family=Space+Grotesk:wght@400;500;600;700&display=swap";
fontLink.rel = "stylesheet";
if (!document.querySelector(`link[href="${fontLink.href}"]`)) {
  document.head.appendChild(fontLink);
}

const styleEl = document.createElement("style");
styleEl.textContent = `
  @keyframes glowPulse {
    0%, 100% { box-shadow: 0 0 20px rgba(59,130,246,0.3), 0 0 60px rgba(59,130,246,0.1); }
    50% { box-shadow: 0 0 30px rgba(59,130,246,0.5), 0 0 80px rgba(59,130,246,0.2); }
  }
  @keyframes fadeIn {
    from { opacity: 0; transform: translateY(8px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes slideUp {
    from { opacity: 0; transform: translateY(20px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.5; }
  }
  @keyframes timerBlink {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.7; }
  }
  .glow-active { animation: glowPulse 2s ease-in-out infinite; }
  .fade-in { animation: fadeIn 0.3s ease-out forwards; }
  .slide-up { animation: slideUp 0.4s ease-out forwards; }
  .pulse-load { animation: pulse 1.5s ease-in-out infinite; }
  .timer-blink { animation: timerBlink 1s ease-in-out infinite; }
  
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #0B0E11; }
  
  ::-webkit-scrollbar { width: 6px; }
  ::-webkit-scrollbar-track { background: #0B0E11; }
  ::-webkit-scrollbar-thumb { background: #2a2f3a; border-radius: 3px; }
  ::-webkit-scrollbar-thumb:hover { background: #3a4050; }
  
  input, textarea, select, button { font-family: 'JetBrains Mono', monospace; }
`;
if (!document.querySelector("style[data-taskworth]")) {
  styleEl.setAttribute("data-taskworth", "true");
  document.head.appendChild(styleEl);
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const fmt = (s) => {
  const h = String(Math.floor(s / 3600)).padStart(2, "0");
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const sec = String(s % 60).padStart(2, "0");
  return `${h}:${m}:${sec}`;
};

const fmtDate = (iso) => {
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
};

const fmtDuration = (s) => {
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
};

const calcWorth = (answers) => {
  if (!answers) return null;
  const impact = answers.q7 || 3;
  const learning = answers.q5 || 3;
  const score = ((impact * 0.55 + learning * 0.45) / 5) * 100;
  return Math.round(score);
};

const getWorthLabel = (score) => {
  if (score === null) return { label: "Skipped", emoji: "⏭️", color: "#6B7280" };
  if (score >= 80) return { label: "Excellent", emoji: "🔥", color: "#10B981" };
  if (score >= 60) return { label: "Worth it", emoji: "👍", color: "#3B82F6" };
  if (score >= 40) return { label: "Decent", emoji: "🤔", color: "#F59E0B" };
  return { label: "Reconsider", emoji: "⚠️", color: "#EF4444" };
};

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

// ─── Storage ─────────────────────────────────────────────────────────────────

const storageGet = async (key) => {
  try {
    const r = await window.storage.get(key);
    return r ? JSON.parse(r.value) : null;
  } catch { return null; }
};

const storageSet = async (key, val) => {
  try {
    await window.storage.set(key, JSON.stringify(val));
  } catch (e) { console.error("Storage set error:", e); }
};

// ─── Main App ────────────────────────────────────────────────────────────────

export default function TaskWorthTracker() {
  const [tab, setTab] = useState("timer");
  const [tasks, setTasks] = useState([]);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [loaded, setLoaded] = useState(false);
  const [showCatModal, setShowCatModal] = useState(false);

  // Timer state
  const [taskName, setTaskName] = useState("");
  const [selectedCat, setSelectedCat] = useState("");
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const intervalRef = useRef(null);

  // Questionnaire
  const [showQ, setShowQ] = useState(false);
  const [qStep, setQStep] = useState(0);
  const [qAnswers, setQAnswers] = useState({});
  const [pendingTask, setPendingTask] = useState(null);

  // History expand
  const [expandedTask, setExpandedTask] = useState(null);

  // Load
  useEffect(() => {
    (async () => {
      const t = await storageGet(STORAGE_TASKS_KEY);
      const c = await storageGet(STORAGE_CATS_KEY);
      if (t) setTasks(t);
      if (c && c.length > 0) setCategories(c);
      setLoaded(true);
    })();
  }, []);

  // Save tasks
  useEffect(() => {
    if (loaded) storageSet(STORAGE_TASKS_KEY, tasks);
  }, [tasks, loaded]);

  // Save categories
  useEffect(() => {
    if (loaded) storageSet(STORAGE_CATS_KEY, categories);
  }, [categories, loaded]);

  // Timer interval
  useEffect(() => {
    if (running) {
      intervalRef.current = setInterval(() => setElapsed((e) => e + 1), 1000);
    } else {
      clearInterval(intervalRef.current);
    }
    return () => clearInterval(intervalRef.current);
  }, [running]);

  const handleStart = () => {
    if (!taskName.trim()) return;
    setRunning(true);
    setElapsed(0);
  };

  const handleStop = () => {
    setRunning(false);
    const cat = categories.find((c) => c.id === selectedCat) || categories[0];
    setPendingTask({
      id: uid(),
      name: taskName.trim(),
      categoryId: cat.id,
      duration: elapsed,
      date: new Date().toISOString(),
    });
    setQAnswers({});
    setQStep(0);
    setShowQ(true);
  };

  const finishQ = (skipped = false) => {
    const worth = skipped ? null : calcWorth(qAnswers);
    const task = {
      ...pendingTask,
      answers: skipped ? null : qAnswers,
      worth,
      skipped,
    };
    setTasks((prev) => [task, ...prev]);
    setShowQ(false);
    setPendingTask(null);
    setTaskName("");
    setElapsed(0);
  };

  const deleteTask = (id) => setTasks((prev) => prev.filter((t) => t.id !== id));

  const getCat = (id) => categories.find((c) => c.id === id) || { name: "?", emoji: "❓", color: "#6B7280" };

  // ── Shared styles ──

  const S = {
    app: {
      fontFamily: "'JetBrains Mono', monospace",
      background: "#0B0E11",
      color: "#E2E8F0",
      minHeight: "100vh",
      width: "100%",
      maxWidth: 800,
      margin: "0 auto",
      padding: "0 16px",
      display: "flex",
      flexDirection: "column",
    },
    header: {
      position: "sticky",
      top: 0,
      zIndex: 100,
      background: "linear-gradient(180deg, #0B0E11 80%, transparent)",
      paddingTop: 16,
      paddingBottom: 12,
      width: "100%",
    },
    headerInner: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 8,
    },
    logo: {
      fontFamily: "'Space Grotesk', sans-serif",
      fontSize: 20,
      fontWeight: 700,
      background: "linear-gradient(135deg, #3B82F6, #8B5CF6)",
      WebkitBackgroundClip: "text",
      WebkitTextFillColor: "transparent",
      letterSpacing: "-0.5px",
    },
    nav: {
      display: "flex",
      gap: 4,
      background: "#141820",
      borderRadius: 12,
      padding: 4,
    },
    navBtn: (active, disabled) => ({
      fontFamily: "'Space Grotesk', sans-serif",
      fontSize: 13,
      fontWeight: 600,
      padding: "8px 16px",
      borderRadius: 8,
      border: "none",
      cursor: disabled ? "not-allowed" : "pointer",
      background: active ? "#3B82F6" : "transparent",
      color: active ? "#fff" : disabled ? "#4B5563" : "#9CA3AF",
      transition: "all 0.2s",
      opacity: disabled ? 0.4 : 1,
    }),
    gearBtn: {
      background: "none",
      border: "1px solid #2a2f3a",
      borderRadius: 8,
      padding: "6px 10px",
      cursor: "pointer",
      fontSize: 16,
      color: "#9CA3AF",
      transition: "all 0.2s",
    },
    card: {
      background: "#141820",
      borderRadius: 16,
      padding: 24,
      marginBottom: 16,
      border: "1px solid #1E2430",
    },
    input: {
      width: "100%",
      background: "#0B0E11",
      border: "1px solid #2a2f3a",
      borderRadius: 10,
      padding: "12px 16px",
      color: "#E2E8F0",
      fontSize: 14,
      outline: "none",
      transition: "border-color 0.2s",
    },
    select: {
      width: "100%",
      background: "#0B0E11",
      border: "1px solid #2a2f3a",
      borderRadius: 10,
      padding: "12px 16px",
      color: "#E2E8F0",
      fontSize: 14,
      outline: "none",
      appearance: "none",
      cursor: "pointer",
    },
    btnPrimary: {
      fontFamily: "'Space Grotesk', sans-serif",
      fontWeight: 600,
      fontSize: 15,
      padding: "12px 32px",
      borderRadius: 12,
      border: "none",
      cursor: "pointer",
      color: "#fff",
      background: "linear-gradient(135deg, #3B82F6, #6366F1)",
      transition: "all 0.2s",
      boxShadow: "0 4px 15px rgba(59,130,246,0.3)",
    },
    btnDanger: {
      fontFamily: "'Space Grotesk', sans-serif",
      fontWeight: 600,
      fontSize: 14,
      padding: "12px 32px",
      borderRadius: 12,
      border: "none",
      cursor: "pointer",
      color: "#fff",
      background: "linear-gradient(135deg, #EF4444, #DC2626)",
      transition: "all 0.2s",
    },
    btnGhost: {
      fontFamily: "'Space Grotesk', sans-serif",
      fontWeight: 500,
      fontSize: 13,
      padding: "8px 16px",
      borderRadius: 8,
      border: "1px solid #2a2f3a",
      cursor: "pointer",
      color: "#9CA3AF",
      background: "transparent",
      transition: "all 0.2s",
    },
    label: {
      fontSize: 11,
      fontWeight: 600,
      color: "#6B7280",
      textTransform: "uppercase",
      letterSpacing: "1px",
      marginBottom: 8,
      display: "block",
    },
    badge: (color) => ({
      display: "inline-flex",
      alignItems: "center",
      gap: 4,
      padding: "3px 10px",
      borderRadius: 20,
      fontSize: 11,
      fontWeight: 600,
      background: color + "20",
      color: color,
      border: `1px solid ${color}40`,
    }),
    overlay: {
      position: "fixed",
      inset: 0,
      background: "rgba(0,0,0,0.7)",
      backdropFilter: "blur(8px)",
      zIndex: 200,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: 16,
    },
    modal: {
      background: "#141820",
      borderRadius: 20,
      padding: 28,
      width: "100%",
      maxWidth: 520,
      maxHeight: "85vh",
      overflowY: "auto",
      border: "1px solid #1E2430",
      boxShadow: "0 25px 60px rgba(0,0,0,0.5)",
    },
  };

  // ── Questionnaire ──

  const QuestionnaireView = () => {
    const q = QUESTIONS[qStep];
    const progress = ((qStep + 1) / QUESTIONS.length) * 100;

    const setAnswer = (key, val) => setQAnswers((p) => ({ ...p, [key]: val }));

    return (
      <div style={S.overlay} onClick={() => {}}>
        <div style={S.modal} className="slide-up">
          {/* Progress */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
              <span style={{ fontSize: 11, color: "#6B7280", fontWeight: 600, textTransform: "uppercase", letterSpacing: "1px" }}>
                Reflection
              </span>
              <span style={{ fontSize: 11, color: "#6B7280" }}>
                {qStep + 1} / {QUESTIONS.length}
              </span>
            </div>
            <div style={{ height: 4, background: "#0B0E11", borderRadius: 2, overflow: "hidden" }}>
              <div
                style={{
                  height: "100%",
                  width: `${progress}%`,
                  background: "linear-gradient(90deg, #3B82F6, #8B5CF6)",
                  borderRadius: 2,
                  transition: "width 0.3s ease",
                }}
              />
            </div>
          </div>

          {/* Task info */}
          <div style={{ fontSize: 12, color: "#6B7280", marginBottom: 16 }}>
            {pendingTask?.name} — {fmtDuration(pendingTask?.duration || 0)}
          </div>

          {/* Question */}
          <div className="fade-in" key={qStep}>
            <p style={{ fontSize: 15, fontWeight: 600, color: "#E2E8F0", marginBottom: 16, lineHeight: 1.5 }}>
              {q.label}
            </p>

            {q.type === "text" && (
              <input
                style={S.input}
                placeholder="Escribe tu respuesta..."
                value={qAnswers[q.id] || ""}
                onChange={(e) => setAnswer(q.id, e.target.value)}
                autoFocus
              />
            )}

            {q.type === "longtext" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <textarea
                  style={{ ...S.input, minHeight: 70, resize: "vertical" }}
                  placeholder="Escribe tus notas aquí..."
                  value={qAnswers[q.id] || ""}
                  onChange={(e) => setAnswer(q.id, e.target.value)}
                  autoFocus
                />
              </div>
            )}

            {q.type === "scale" && (
              <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 8 }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    onClick={() => setAnswer(q.id, n)}
                    style={{
                      width: 52,
                      height: 52,
                      borderRadius: 12,
                      border: qAnswers[q.id] === n ? "2px solid #3B82F6" : "1px solid #2a2f3a",
                      background: qAnswers[q.id] === n ? "#3B82F620" : "#0B0E11",
                      color: qAnswers[q.id] === n ? "#3B82F6" : "#9CA3AF",
                      fontSize: 18,
                      fontWeight: 700,
                      cursor: "pointer",
                      transition: "all 0.2s",
                    }}
                  >
                    {n}
                  </button>
                ))}
              </div>
            )}

            {q.type === "choice" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {q.options.map((opt, i) => (
                  <button
                    key={i}
                    onClick={() => setAnswer(q.id, opt)}
                    style={{
                      textAlign: "left",
                      padding: "12px 16px",
                      borderRadius: 10,
                      border: qAnswers[q.id] === opt ? "1px solid #3B82F6" : "1px solid #2a2f3a",
                      background: qAnswers[q.id] === opt ? "#3B82F615" : "#0B0E11",
                      color: qAnswers[q.id] === opt ? "#E2E8F0" : "#9CA3AF",
                      fontSize: 13,
                      cursor: "pointer",
                      transition: "all 0.2s",
                    }}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Nav */}
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 24, gap: 8 }}>
            <button
              style={{ ...S.btnGhost, opacity: qStep === 0 ? 0.3 : 1 }}
              onClick={() => qStep > 0 && setQStep(qStep - 1)}
              disabled={qStep === 0}
            >
              ← Back
            </button>
            <button
              style={{ ...S.btnGhost, color: "#EF4444", borderColor: "#EF444440" }}
              onClick={() => finishQ(true)}
            >
              Skip all
            </button>
            {qStep < QUESTIONS.length - 1 ? (
              <button style={S.btnPrimary} onClick={() => setQStep(qStep + 1)}>
                Next →
              </button>
            ) : (
              <button
                style={{ ...S.btnPrimary, background: "linear-gradient(135deg, #10B981, #059669)" }}
                onClick={() => finishQ(false)}
              >
                Finish ✓
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  // ── Dashboard ──

  const DashboardView = () => {
    const totalTime = tasks.reduce((s, t) => s + t.duration, 0);
    const scoredTasks = tasks.filter((t) => t.worth !== null);
    const avgWorth = scoredTasks.length
      ? Math.round(scoredTasks.reduce((s, t) => s + t.worth, 0) / scoredTasks.length)
      : 0;
    const topTask = scoredTasks.length
      ? scoredTasks.reduce((best, t) => (t.worth > (best?.worth || 0) ? t : best), null)
      : null;

    // Bar chart - time per category
    const catTimeMap = {};
    tasks.forEach((t) => {
      const c = getCat(t.categoryId);
      catTimeMap[c.name] = catTimeMap[c.name] || { name: c.name, minutes: 0, fill: c.color };
      catTimeMap[c.name].minutes += Math.round(t.duration / 60);
    });
    const barData = Object.values(catTimeMap);

    // Radar chart - avg of metrics
    const radarKeys = [
      { key: "q5", label: "Aprendizaje" },
      { key: "q7", label: "Impacto" },
    ];
    const radarData = radarKeys.map(({ key, label }) => {
      const vals = scoredTasks.map((t) => t.answers?.[key] || 0).filter(Boolean);
      return { metric: label, value: vals.length ? +(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : 0 };
    });

    // Line chart - weekly
    const weekMap = {};
    tasks.forEach((t) => {
      const d = new Date(t.date);
      const weekStart = new Date(d);
      weekStart.setDate(d.getDate() - d.getDay());
      const wk = weekStart.toISOString().slice(0, 10);
      if (!weekMap[wk]) weekMap[wk] = { week: wk, time: 0, worthSum: 0, worthCount: 0 };
      weekMap[wk].time += Math.round(t.duration / 60);
      if (t.worth !== null) {
        weekMap[wk].worthSum += t.worth;
        weekMap[wk].worthCount++;
      }
    });
    const lineData = Object.values(weekMap)
      .sort((a, b) => a.week.localeCompare(b.week))
      .map((w) => ({
        week: w.week.slice(5),
        minutes: w.time,
        avgWorth: w.worthCount ? Math.round(w.worthSum / w.worthCount) : 0,
      }));

    // Export
    const exportCSV = () => {
      const header = "Name,Category,Duration(s),Date,Worth,Skipped\n";
      const rows = tasks.map((t) => `"${t.name}","${getCat(t.categoryId).name}",${t.duration},${t.date},${t.worth ?? ""},${t.skipped}`).join("\n");
      const blob = new Blob([header + rows], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = "taskworth-export.csv"; a.click();
      URL.revokeObjectURL(url);
    };

    const exportJSON = () => {
      const blob = new Blob([JSON.stringify(tasks, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = "taskworth-export.json"; a.click();
      URL.revokeObjectURL(url);
    };

    const statCard = (label, value, sub) => (
      <div style={{ ...S.card, padding: 16, flex: "1 1 45%", minWidth: 150 }}>
        <div style={{ fontSize: 11, color: "#6B7280", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 4 }}>{label}</div>
        <div style={{ fontSize: 22, fontWeight: 700, color: "#E2E8F0", fontFamily: "'Space Grotesk', sans-serif" }}>{value}</div>
        {sub && <div style={{ fontSize: 11, color: "#4B5563", marginTop: 2 }}>{sub}</div>}
      </div>
    );

    return (
      <div className="fade-in">
        {/* Summary cards */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 16 }}>
          {statCard("Total Time", fmtDuration(totalTime))}
          {statCard("Avg Worth", `${avgWorth}%`, getWorthLabel(avgWorth).label)}
          {statCard("Total Tasks", tasks.length)}
          {statCard("Top Task", topTask ? topTask.name.slice(0, 16) : "—", topTask ? `${topTask.worth}%` : "")}
        </div>

        {/* Bar chart */}
        {barData.length > 0 && (
          <div style={S.card}>
            <div style={{ ...S.label, marginBottom: 16 }}>Time by Category (min)</div>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={barData} margin={{ top: 5, right: 5, left: -10, bottom: 5 }}>
                <XAxis dataKey="name" tick={{ fill: "#6B7280", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "#6B7280", fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ background: "#1E2430", border: "1px solid #2a2f3a", borderRadius: 8, fontSize: 12 }}
                  itemStyle={{ color: "#E2E8F0" }}
                  labelStyle={{ color: "#9CA3AF" }}
                />
                <Bar dataKey="minutes" radius={[6, 6, 0, 0]}>
                  {barData.map((entry, i) => (
                    <rect key={i} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Radar chart */}
        {scoredTasks.length > 0 && (
          <div style={S.card}>
            <div style={{ ...S.label, marginBottom: 16 }}>Average Metrics</div>
            <ResponsiveContainer width="100%" height={260}>
              <RadarChart data={radarData}>
                <PolarGrid stroke="#2a2f3a" />
                <PolarAngleAxis dataKey="metric" tick={{ fill: "#9CA3AF", fontSize: 11 }} />
                <PolarRadiusAxis domain={[0, 5]} tick={{ fill: "#4B5563", fontSize: 10 }} />
                <Radar dataKey="value" stroke="#3B82F6" fill="#3B82F6" fillOpacity={0.2} strokeWidth={2} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Line chart */}
        {lineData.length > 1 && (
          <div style={S.card}>
            <div style={{ ...S.label, marginBottom: 16 }}>Weekly Trends</div>
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={lineData} margin={{ top: 5, right: 5, left: -10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E2430" />
                <XAxis dataKey="week" tick={{ fill: "#6B7280", fontSize: 11 }} axisLine={false} />
                <YAxis yAxisId="left" tick={{ fill: "#6B7280", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="right" orientation="right" tick={{ fill: "#6B7280", fontSize: 11 }} axisLine={false} tickLine={false} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{ background: "#1E2430", border: "1px solid #2a2f3a", borderRadius: 8, fontSize: 12 }}
                  itemStyle={{ color: "#E2E8F0" }}
                />
                <Legend wrapperStyle={{ fontSize: 11, color: "#9CA3AF" }} />
                <Line yAxisId="left" type="monotone" dataKey="minutes" stroke="#3B82F6" strokeWidth={2} dot={{ fill: "#3B82F6", r: 3 }} name="Minutes" />
                <Line yAxisId="right" type="monotone" dataKey="avgWorth" stroke="#10B981" strokeWidth={2} dot={{ fill: "#10B981", r: 3 }} name="Avg Worth %" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Export */}
        {tasks.length > 0 && (
          <div style={{ display: "flex", gap: 8, marginBottom: 24 }}>
            <button style={S.btnGhost} onClick={exportCSV}>📥 Export CSV</button>
            <button style={S.btnGhost} onClick={exportJSON}>📥 Export JSON</button>
          </div>
        )}

        {tasks.length === 0 && (
          <div style={{ ...S.card, textAlign: "center", padding: 48, color: "#4B5563" }}>
            <div style={{ fontSize: 32, marginBottom: 8 }}>📊</div>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 600 }}>No data yet</div>
            <div style={{ fontSize: 12, marginTop: 4 }}>Complete tasks to see your dashboard</div>
          </div>
        )}
      </div>
    );
  };

  // ── History ──

  const HistoryView = () => (
    <div className="fade-in">
      {tasks.length === 0 && (
        <div style={{ ...S.card, textAlign: "center", padding: 48, color: "#4B5563" }}>
          <div style={{ fontSize: 32, marginBottom: 8 }}>📝</div>
          <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 600 }}>No tasks recorded</div>
        </div>
      )}
      {tasks.map((t) => {
        const cat = getCat(t.categoryId);
        const wl = getWorthLabel(t.worth);
        const expanded = expandedTask === t.id;
        return (
          <div key={t.id} style={{ ...S.card, padding: 0, overflow: "hidden", marginBottom: 10 }} className="fade-in">
            <div
              style={{ padding: "14px 18px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}
              onClick={() => setExpandedTask(expanded ? null : t.id)}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ fontWeight: 600, color: "#E2E8F0", fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 200 }}>
                    {t.name}
                  </span>
                  <span style={S.badge(cat.color)}>{cat.emoji} {cat.name}</span>
                  <span style={S.badge(wl.color)}>{wl.emoji} {t.worth !== null ? `${t.worth}%` : "Skipped"}</span>
                </div>
                <div style={{ fontSize: 11, color: "#4B5563", marginTop: 4 }}>
                  {fmtDate(t.date)} · {fmtDuration(t.duration)}
                </div>
              </div>
              <div style={{ color: "#4B5563", fontSize: 12, flexShrink: 0 }}>{expanded ? "▲" : "▼"}</div>
            </div>

            {expanded && (
              <div style={{ padding: "0 18px 16px", borderTop: "1px solid #1E2430" }} className="fade-in">
                {t.skipped ? (
                  <div style={{ padding: "12px 0", color: "#6B7280", fontSize: 12, fontStyle: "italic" }}>
                    ⏭️ Questionnaire was skipped
                  </div>
                ) : t.answers ? (
                  <div style={{ paddingTop: 12, display: "flex", flexDirection: "column", gap: 10 }}>
                    {/* Scores */}
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                      {[
                        { k: "q5", l: "Aprendizaje" },
                        { k: "q7", l: "Impacto" },
                      ].map(({ k, l }) => (
                        <div key={k} style={{ background: "#0B0E11", borderRadius: 8, padding: "6px 12px", fontSize: 11 }}>
                          <span style={{ color: "#6B7280" }}>{l}: </span>
                          <span style={{ color: "#3B82F6", fontWeight: 700 }}>{t.answers[k] || "—"}/5</span>
                        </div>
                      ))}
                    </div>
                    {/* Text answers */}
                    {[
                      { k: "q8", l: "¿Repetir?" },
                      { k: "q10", l: "Notas" },
                    ].map(({ k, l }) =>
                      t.answers[k] ? (
                        <div key={k} style={{ fontSize: 12 }}>
                          <span style={{ color: "#6B7280" }}>{l}: </span>
                          <span style={{ color: "#CBD5E1" }}>{t.answers[k]}</span>
                        </div>
                      ) : null
                    )}
                  </div>
                ) : null}
                <button
                  style={{ ...S.btnGhost, marginTop: 12, color: "#EF4444", borderColor: "#EF444430", fontSize: 11 }}
                  onClick={(e) => { e.stopPropagation(); deleteTask(t.id); }}
                >
                  🗑 Delete task
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  // ── Category Modal ──

  const CategoryModal = () => {
    const [editCats, setEditCats] = useState([...categories]);
    const [newName, setNewName] = useState("");
    const [newEmoji, setNewEmoji] = useState("🎯");
    const [newColor, setNewColor] = useState(COLOR_OPTIONS[0]);
    const [showNewForm, setShowNewForm] = useState(false);

    const save = () => {
      setCategories(editCats);
      setShowCatModal(false);
    };

    const addCat = () => {
      if (!newName.trim()) return;
      setEditCats([...editCats, { id: uid(), name: newName.trim(), emoji: newEmoji, color: newColor }]);
      setNewName("");
      setShowNewForm(false);
    };

    const removeCat = (id) => setEditCats(editCats.filter((c) => c.id !== id));

    const updateCat = (id, field, val) =>
      setEditCats(editCats.map((c) => (c.id === id ? { ...c, [field]: val } : c)));

    return (
      <div style={S.overlay} onClick={() => setShowCatModal(false)}>
        <div style={S.modal} onClick={(e) => e.stopPropagation()} className="slide-up">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
            <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 18, fontWeight: 700, color: "#E2E8F0" }}>
              ⚙️ Manage Categories
            </h2>
            <button onClick={() => setShowCatModal(false)} style={{ background: "none", border: "none", color: "#6B7280", fontSize: 20, cursor: "pointer" }}>✕</button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
            {editCats.map((c) => (
              <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 8, background: "#0B0E11", borderRadius: 10, padding: "8px 12px" }}>
                <select
                  value={c.emoji}
                  onChange={(e) => updateCat(c.id, "emoji", e.target.value)}
                  style={{ background: "none", border: "none", fontSize: 18, cursor: "pointer", color: "#fff", width: 36 }}
                >
                  {EMOJI_OPTIONS.map((em) => (
                    <option key={em} value={em}>{em}</option>
                  ))}
                </select>
                <input
                  value={c.name}
                  onChange={(e) => updateCat(c.id, "name", e.target.value)}
                  style={{ ...S.input, flex: 1, padding: "6px 10px", fontSize: 13, border: "none", background: "transparent" }}
                />
                <div style={{ display: "flex", gap: 2, flexWrap: "wrap", maxWidth: 90 }}>
                  {COLOR_OPTIONS.slice(0, 8).map((col) => (
                    <div
                      key={col}
                      onClick={() => updateCat(c.id, "color", col)}
                      style={{
                        width: 14,
                        height: 14,
                        borderRadius: "50%",
                        background: col,
                        cursor: "pointer",
                        border: c.color === col ? "2px solid #fff" : "2px solid transparent",
                        transition: "all 0.15s",
                      }}
                    />
                  ))}
                </div>
                <button
                  onClick={() => removeCat(c.id)}
                  style={{ background: "none", border: "none", color: "#EF4444", cursor: "pointer", fontSize: 16, padding: "0 4px" }}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>

          {!showNewForm ? (
            <button style={{ ...S.btnGhost, width: "100%", marginBottom: 16 }} onClick={() => setShowNewForm(true)}>
              + Add Category
            </button>
          ) : (
            <div style={{ background: "#0B0E11", borderRadius: 12, padding: 14, marginBottom: 16 }} className="fade-in">
              <input
                style={{ ...S.input, marginBottom: 10 }}
                placeholder="Category name..."
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                autoFocus
              />
              <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 10 }}>
                <span style={{ fontSize: 11, color: "#6B7280" }}>Emoji:</span>
                <div style={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
                  {EMOJI_OPTIONS.map((em) => (
                    <span
                      key={em}
                      onClick={() => setNewEmoji(em)}
                      style={{
                        cursor: "pointer",
                        fontSize: 16,
                        padding: "2px 3px",
                        borderRadius: 4,
                        background: newEmoji === em ? "#3B82F620" : "transparent",
                        border: newEmoji === em ? "1px solid #3B82F6" : "1px solid transparent",
                      }}
                    >
                      {em}
                    </span>
                  ))}
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 12 }}>
                <span style={{ fontSize: 11, color: "#6B7280" }}>Color:</span>
                <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                  {COLOR_OPTIONS.map((col) => (
                    <div
                      key={col}
                      onClick={() => setNewColor(col)}
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: "50%",
                        background: col,
                        cursor: "pointer",
                        border: newColor === col ? "2px solid #fff" : "2px solid transparent",
                      }}
                    />
                  ))}
                </div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button style={S.btnPrimary} onClick={addCat}>Add</button>
                <button style={S.btnGhost} onClick={() => setShowNewForm(false)}>Cancel</button>
              </div>
            </div>
          )}

          <button style={{ ...S.btnPrimary, width: "100%" }} onClick={save}>
            Save Changes
          </button>
        </div>
      </div>
    );
  };

  // ── Loading state ──

  if (!loaded) {
    return (
      <div style={{ ...S.app, display: "flex", alignItems: "center", justifyContent: "center", height: "100vh" }}>
        <div className="pulse-load" style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 18, color: "#3B82F6" }}>
          Loading TaskWorth...
        </div>
      </div>
    );
  }

  // ── Render ──

  return (
    <div style={S.app}>
      {/* Header */}
      <div style={S.header}>
        <div style={S.headerInner}>
          <div style={S.logo}>⏱ TaskWorth</div>
          <button style={S.gearBtn} onClick={() => !running && setShowCatModal(true)} title="Manage Categories">
            ⚙️
          </button>
        </div>
        <div style={S.nav}>
          {[
            { key: "timer", label: "Timer" },
            { key: "dashboard", label: "Dashboard" },
            { key: "history", label: "History" },
          ].map(({ key, label }) => {
            const disabled = running && key !== "timer";
            return (
              <button
                key={key}
                style={S.navBtn(tab === key, disabled)}
                onClick={() => !disabled && setTab(key)}
                disabled={disabled}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Content */}
      <div style={{ paddingTop: 8, paddingBottom: 32, width: "100%" }}>
        {tab === "timer" && (
          <div className="fade-in">
            <div
              style={{
                ...S.card,
                textAlign: "center",
                ...(running ? { border: "1px solid #3B82F640" } : {}),
              }}
              className={running ? "glow-active" : ""}
            >
              <div
                style={{
                  fontSize: running ? 64 : 52,
                  fontWeight: 700,
                  fontFamily: "'JetBrains Mono', monospace",
                  color: running ? "#3B82F6" : "#4B5563",
                  marginBottom: 24,
                  letterSpacing: "2px",
                  transition: "all 0.3s",
                }}
                className={running ? "timer-blink" : ""}
              >
                {fmt(elapsed)}
              </div>

              {!running && !showQ && (
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <div>
                    <label style={S.label}>Task Name</label>
                    <input
                      style={S.input}
                      placeholder="What are you working on?"
                      value={taskName}
                      onChange={(e) => setTaskName(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleStart()}
                    />
                  </div>
                  <div>
                    <label style={S.label}>Category</label>
                    <div style={{ position: "relative" }}>
                      <select
                        style={S.select}
                        value={selectedCat}
                        onChange={(e) => setSelectedCat(e.target.value)}
                      >
                        <option value="">Select category...</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.emoji} {c.name}
                          </option>
                        ))}
                      </select>
                      <div style={{ position: "absolute", right: 14, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "#6B7280" }}>▾</div>
                    </div>
                  </div>
                  <button
                    style={{
                      ...S.btnPrimary,
                      marginTop: 8,
                      opacity: taskName.trim() ? 1 : 0.4,
                      cursor: taskName.trim() ? "pointer" : "not-allowed",
                      width: "100%",
                    }}
                    onClick={handleStart}
                    disabled={!taskName.trim()}
                  >
                    ▶ Start Timer
                  </button>
                </div>
              )}

              {running && (
                <div className="fade-in">
                  <div style={{ marginBottom: 16, color: "#9CA3AF", fontSize: 14 }}>
                    <span style={{ color: "#E2E8F0", fontWeight: 600 }}>{taskName}</span>
                    {selectedCat && (
                      <span style={{ ...S.badge(getCat(selectedCat).color), marginLeft: 8 }}>
                        {getCat(selectedCat).emoji} {getCat(selectedCat).name}
                      </span>
                    )}
                  </div>
                  <button style={{ ...S.btnDanger, width: "100%" }} onClick={handleStop}>
                    ■ Stop Timer
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
        {tab === "dashboard" && <DashboardView />}
        {tab === "history" && <HistoryView />}
      </div>

      {/* Modals */}
      {showQ && <QuestionnaireView />}
      {showCatModal && <CategoryModal />}
    </div>
  );
}