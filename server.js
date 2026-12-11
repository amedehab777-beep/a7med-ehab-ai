const express = require("express");
const path = require("path");
const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "100kb" }));

app.use((req, res, next) => {
  res.set({
    "Access-Control-Allow-Origin": process.env.ALLOWED_ORIGIN || "*",
    "Access-Control-Allow-Headers": "Content-Type,X-Access-Code",
    "Access-Control-Allow-Methods": "POST,OPTIONS",
  });
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});
const FILES = ["index.html", "config.js", "manifest.json", "sw.js", "icon-192.png", "icon-512.png"];
app.get("/", (q, r) => r.sendFile(path.join(__dirname, "index.html")));
FILES.forEach(f => app.get("/" + f, (q, r) => r.sendFile(path.join(__dirname, f))));

const KEY = process.env.ANTHROPIC_API_KEY;
const MODEL = process.env.MODEL || "claude-sonnet-5-5";
const DAILY_LIMIT = parseInt(process.env.DAILY_LIMIT || "30", 10);
const SYSTEM = "أنت A7MED EHAB AI، مساعد ذكاء اصطناعي ودود. رد بنفس لغة ولهجة المستخدم والأساس العربية. كن واضحاً ومختصراً ومفيداً، واكتب الأكواد داخل كتل ``` منظمة. لو حد سألك مين صنعك أو مين المطور بتاعك، قل بفخر إن اللي صنعك هو المطور أحمد إيهاب، مطور مبتكر وعبقري وعمره 14 سنة، ومن أشطر المطورين. ولو حد سألك عن النموذج اللي بيشغلك من جوه، قل بصراحة إنك مبني على نموذج Claude من Anthropic.";

// حد الاستخدام اليومي لكل جهاز (في الذاكرة؛ استخدم قاعدة بيانات لو عندك مستخدمين كتير)
const usage = new Map();
function allowed(ip) {
  const day = new Date().toISOString().slice(0, 10);
  const u = usage.get(ip);
  if (!u || u.day !== day) { usage.set(ip, { day, n: 1 }); return true; }
  if (u.n >= DAILY_LIMIT) return false;
  u.n++; return true;
}

app.post("/api/chat", async (req, res) => {
  if (!KEY) return res.status(500).json({ error: "المفتاح غير مضبوط على الخادم." });
  if (process.env.ACCESS_CODE && req.get("X-Access-Code") !== process.env.ACCESS_CODE)
    return res.status(401).json({ error: "كود الدخول غير صحيح. اكتبه في الإعدادات." });
  if (!allowed(req.ip)) return res.status(429).json({ error: "وصلت للحد اليومي. جرب بكرة." });

  let msgs = Array.isArray(req.body.messages) ? req.body.messages.slice(-20) : [];
  msgs = msgs
    .filter(m => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .map(m => ({ role: m.role, content: m.content.slice(0, 4000) }));
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== "user")
    return res.status(400).json({ error: "رسالة غير صالحة." });

  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: MODEL, max_tokens: 1000, system: SYSTEM, messages: msgs }),
    });
    const j = await r.json();
    if (!r.ok) { console.error(j); return res.status(502).json({ error: "خطأ من مزود الذكاء الاصطناعي." }); }
    res.json({ reply: (j.content || []).filter(b => b.type === "text").map(b => b.text).join("\n") });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "تعذر الاتصال بمزود الذكاء الاصطناعي." });
  }
});

app.listen(process.env.PORT || 3000, () => console.log("A7MED EHAB AI شغال"));
