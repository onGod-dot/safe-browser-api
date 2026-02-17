require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");

const app = express();

app.use(cors());
app.use(express.json());

mongoose.connect(process.env.MONGODB_URI)
.then(() => console.log("MongoDB Connected"))
.catch(err => console.log(err));

const attemptSchema = new mongoose.Schema({
    url: String,
    timestamp: { type: Date, default: Date.now }
});

const Attempt = mongoose.model("Attempt", attemptSchema);

// Keywords collection (simple list of blocked words)
const keywordSchema = new mongoose.Schema({
    word: { type: String, unique: true }
});

const Keyword = mongoose.model("Keyword", keywordSchema);

// Schema for blocked sites (keywords and domains)
const blockedSiteSchema = new mongoose.Schema({
    value: { type: String, required: true },
    type: { type: String, enum: ["keyword", "domain"], required: true },
    createdAt: { type: Date, default: Date.now }
});

const BlockedSite = mongoose.model("BlockedSite", blockedSiteSchema);

// Initialize default blocked sites if database is empty
async function initializeDefaultSites() {
    const count = await BlockedSite.countDocuments();
    if (count === 0) {
        const defaults = [
            // Keywords
            { value: "porn", type: "keyword" },
            { value: "xxx", type: "keyword" },
            { value: "adult", type: "keyword" },
            { value: "sex", type: "keyword" },
            { value: "nsfw", type: "keyword" },
            { value: "nude", type: "keyword" },
            { value: "naked", type: "keyword" },
            { value: "onlyfans", type: "keyword" },
            // Domains
            { value: "pornhub.com", type: "domain" },
            { value: "xvideos.com", type: "domain" },
            { value: "xnxx.com", type: "domain" },
            { value: "xhamster.com", type: "domain" },
            { value: "redtube.com", type: "domain" },
            { value: "onlyfans.com", type: "domain" },
            { value: "chaturbate.com", type: "domain" },
            { value: "stripchat.com", type: "domain" }
        ];
        await BlockedSite.insertMany(defaults);
        console.log("Initialized default blocked sites");
    }
}

// Initialize on startup
initializeDefaultSites().catch(console.error);

// Ensure stripchat.com is blocked (add if missing)
async function ensureStripchatBlocked() {
    const exists = await BlockedSite.findOne({ value: "stripchat.com", type: "domain" });
    if (!exists) {
        await BlockedSite.create({ value: "stripchat.com", type: "domain" });
        console.log("Added stripchat.com to blocked sites");
    }
}
ensureStripchatBlocked().catch(console.error);

// API endpoints for blocked sites
app.get("/api/blocked-sites", async (req, res) => {
    const sites = await BlockedSite.find().sort({ type: 1, value: 1 }).lean();
    res.json(sites);
});

app.post("/api/blocked-sites", async (req, res) => {
    const { value, type } = req.body;
    if (!value || !type || !["keyword", "domain"].includes(type)) {
        return res.status(400).json({ error: "Invalid value or type" });
    }
    // Check if already exists
    const existing = await BlockedSite.findOne({ value: value.toLowerCase(), type });
    if (existing) {
        return res.status(400).json({ error: "Site already blocked" });
    }
    const site = new BlockedSite({ value: value.toLowerCase(), type });
    await site.save();
    res.json(site);
});

// Bulk insert blocked sites (useful for many ad domains)
// Body format:
// {
//   "values": ["popads.net", "doubleclick.net", ...],
//   "type": "domain" // or "keyword" (for general use)
// }
app.post("/api/blocked-sites/bulk", async (req, res) => {
    try {
        const { values, type } = req.body;

        if (!Array.isArray(values) || values.length === 0) {
            return res.status(400).json({ error: "values must be a non-empty array" });
        }
        if (!type || !["keyword", "domain"].includes(type)) {
            return res.status(400).json({ error: "Invalid type; must be 'keyword' or 'domain'" });
        }

        // Normalize and deduplicate inputs
        const normalized = [...new Set(values
            .filter((v) => typeof v === "string" && v.trim())
            .map((v) => v.trim().toLowerCase())
        )];

        if (normalized.length === 0) {
            return res.status(400).json({ error: "No valid values to insert" });
        }

        // Find which ones already exist
        const existingDocs = await BlockedSite.find({
            value: { $in: normalized },
            type
        }).select("value").lean();

        const existingValues = new Set(existingDocs.map((d) => d.value));
        const toInsert = normalized
            .filter((v) => !existingValues.has(v))
            .map((v) => ({ value: v, type }));

        if (toInsert.length === 0) {
            return res.json({
                inserted: 0,
                skipped: normalized.length,
                message: "All provided values were already blocked"
            });
        }

        const insertedDocs = await BlockedSite.insertMany(toInsert);

        res.json({
            inserted: insertedDocs.length,
            skipped: normalized.length - insertedDocs.length,
            type,
            valuesInserted: insertedDocs.map((d) => d.value)
        });
    } catch (err) {
        console.error("Error in /api/blocked-sites/bulk:", err);
        res.status(500).json({ error: "Bulk insert failed" });
    }
});

app.delete("/api/blocked-sites/:id", async (req, res) => {
    const { id } = req.params;
    const result = await BlockedSite.findByIdAndDelete(id);
    if (!result) {
        return res.status(404).json({ error: "Site not found" });
    }
    res.json({ message: "Site removed", id });
});

// Simple keyword management API (separate from BlockedSite)
// ➕ Add Keyword
app.post("/keywords", async (req, res) => {
    try {
        const { word } = req.body;

        const newKeyword = new Keyword({ word });
        await newKeyword.save();

        res.json({ message: "Keyword added" });
    } catch (error) {
        res.status(400).json({ error: "Keyword already exists" });
    }
});

// 📋 Get All Keywords
app.get("/keywords", async (req, res) => {
    const keywords = await Keyword.find();
    res.json(keywords);
});

// ➖ Remove Keyword
app.delete("/keywords/:id", async (req, res) => {
    await Keyword.findByIdAndDelete(req.params.id);
    res.json({ message: "Keyword removed" });
});

app.post("/blocked", async (req, res) => {
    const { url } = req.body;

    const newAttempt = new Attempt({ url });
    await newAttempt.save();

    res.json({ message: "Blocked attempt recorded" });
});

app.get("/stats", async (req, res) => {
    const count = await Attempt.countDocuments();
    res.json({ totalBlockedAttempts: count });
});

// Dashboard: open http://localhost:5000/ in browser for stats
app.get("/", async (req, res) => {
    const count = await Attempt.countDocuments();
    const recent = await Attempt.find().sort({ timestamp: -1 }).limit(50).lean();
    const blockedSites = await BlockedSite.find().sort({ type: 1, value: 1 }).lean();
    const keywords = await Keyword.find().sort({ word: 1 }).lean();
    const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Safe Browser API</title>
<style>
body{font-family:system-ui;max-width:900px;margin:40px auto;padding:0 20px;background:#f5f5f5;}
.container{background:white;padding:24px;border-radius:8px;box-shadow:0 2px 4px rgba(0,0,0,0.1);margin-bottom:20px;}
h1{margin:0 0 8px 0;color:#1a73e8;}
h2{margin:24px 0 12px 0;font-size:18px;color:#333;}
.stat{font-size:2rem;color:#1a73e8;margin:8px 0;}
.muted{color:#666;font-size:0.9rem;margin:4px 0;}
table{width:100%;border-collapse:collapse;margin-top:12px;}
th,td{text-align:left;padding:10px;border-bottom:1px solid #eee;}
th{background:#f9f9f9;font-weight:600;color:#555;}
a{color:#1a73e8;text-decoration:none;}
a:hover{text-decoration:underline;}
.btn{background:#1a73e8;color:white;border:none;padding:8px 16px;border-radius:4px;cursor:pointer;font-size:14px;}
.btn:hover{background:#1557b0;}
.btn-danger{background:#c5221f;}
.btn-danger:hover{background:#a01c1a;}
.btn-small{padding:4px 12px;font-size:12px;}
.form-group{margin:16px 0;}
.form-group label{display:block;margin-bottom:4px;font-weight:500;color:#555;}
.form-group input,select{width:100%;padding:8px;border:1px solid #ddd;border-radius:4px;font-size:14px;box-sizing:border-box;}
.form-row{display:flex;gap:12px;align-items:flex-end;}
.form-row .form-group{flex:1;}
.form-row button{flex:0 0 auto;}
.badge{display:inline-block;padding:2px 8px;border-radius:12px;font-size:11px;font-weight:500;margin-left:8px;}
.badge-keyword{background:#e3f2fd;color:#1976d2;}
.badge-domain{background:#fff3e0;color:#e65100;}
.site-item{display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid #eee;}
.site-item:last-child{border-bottom:none;}
.site-info{flex:1;}
.pill{display:inline-flex;align-items:center;gap:8px;padding:6px 10px;border-radius:16px;background:#f1f3f4;font-size:13px;margin:4px 4px 0 0;}
.pill button{border:none;background:transparent;color:#c5221f;cursor:pointer;font-size:12px;padding:0;}
.error{color:#c5221f;font-size:13px;margin-top:4px;}
.success{color:#137333;font-size:13px;margin-top:4px;}
</style>
</head>
<body>
<div class="container">
<h1>Safe Browser API</h1>
<p class="stat">Total blocked attempts: <strong>${count}</strong></p>
<p class="muted">This is how many times someone tried to open adult or related sites (reported by the Safe Browser extension).</p>
</div>

<div class="container">
<h2>Manage Blocked Sites</h2>
<p class="muted">Add keywords or domains to block. Keywords match anywhere in the URL, domains block the entire site.</p>

<form id="addSiteForm" class="form-row">
<div class="form-group">
<label>Value (keyword or domain)</label>
<input type="text" id="siteValue" placeholder="e.g. 'porn' or 'example.com'" required>
</div>
<div class="form-group">
<label>Type</label>
<select id="siteType" required>
<option value="keyword">Keyword</option>
<option value="domain">Domain</option>
</select>
</div>
<button type="submit" class="btn">Add</button>
</form>
<div id="formMessage"></div>

<h2>Bulk Add Ad Domains</h2>
<p class="muted">Paste a list of ad / popup domains (one per line or separated by commas). All will be added as <strong>domain</strong> type blocked sites.</p>
<form id="bulkAddForm">
<div class="form-group">
<label>Ad / popup domains</label>
<textarea id="bulkDomains" rows="5" style="width:100%;padding:8px;border:1px solid #ddd;border-radius:4px;font-size:14px;box-sizing:border-box;" placeholder="e.g.&#10;popads.net&#10;doubleclick.net&#10;zedo.com"></textarea>
</div>
<button type="submit" class="btn">Bulk add domains</button>
</form>
<div id="bulkFormMessage"></div>

<h2>Current Blocked Sites</h2>
<div id="blockedSitesList">
${blockedSites.map((site) => `
<div class="site-item">
<div class="site-info">
<strong>${escapeHtml(site.value)}</strong>
<span class="badge badge-${site.type}">${site.type}</span>
</div>
<button class="btn btn-danger btn-small" onclick="removeSite('${site._id}', '${escapeHtml(site.value)}')">Remove</button>
</div>
`).join("")}
${blockedSites.length === 0 ? "<p class=\"muted\">No blocked sites yet. Add some above.</p>" : ""}
</div>
</div>

<div class="container">
<h2>Manage Keywords (simple list)</h2>
<p class="muted">These keywords are stored in the <code>Keyword</code> collection and can be used by other tools or future rules.</p>

<form id="addKeywordForm" class="form-row">
<div class="form-group">
<label>Keyword</label>
<input type="text" id="keywordInput" placeholder="e.g. porn, xxx" required>
</div>
<button type="submit" class="btn">Add keyword</button>
</form>
<div id="keywordMessage"></div>

<div id="keywordsList">
${keywords.map((k) => `
<div class="pill">
  <span>${escapeHtml(k.word)}</span>
  <button onclick="removeKeyword('${k._id}', '${escapeHtml(k.word)}')">×</button>
</div>
`).join("")}
${keywords.length === 0 ? "<p class=\"muted\">No keywords yet. Add some above.</p>" : ""}
</div>
</div>

<div class="container">
<h2>Recent Attempts</h2>
<table><thead><tr><th>Time</th><th>URL</th></tr></thead><tbody>
${recent.map((a) => `<tr><td class="muted">${new Date(a.timestamp).toLocaleString()}</td><td><a href="${escapeHtml(a.url)}" target="_blank" rel="noopener">${escapeHtml(truncate(a.url, 60))}</a></td></tr>`).join("")}
</tbody></table>
${recent.length === 0 ? "<p class=\"muted\">No attempts yet. The extension will report when a blocked site is requested.</p>" : ""}
</div>

<script>
const API_BASE = '/api/blocked-sites';
const KEYWORD_API = '/keywords';
const form = document.getElementById('addSiteForm');
const formMessage = document.getElementById('formMessage');
const bulkForm = document.getElementById('bulkAddForm');
const bulkFormMessage = document.getElementById('bulkFormMessage');
const addKeywordForm = document.getElementById('addKeywordForm');
const keywordMessage = document.getElementById('keywordMessage');

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const value = document.getElementById('siteValue').value.trim();
    const type = document.getElementById('siteType').value;
    
    if (!value) {
        showMessage('Please enter a value', 'error');
        return;
    }
    
    try {
        const res = await fetch(API_BASE, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ value, type })
        });
        const data = await res.json();
        if (!res.ok) {
            showMessage(data.error || 'Error adding site', 'error');
            return;
        }
        showMessage('Site added successfully! Reloading...', 'success');
        document.getElementById('siteValue').value = '';
        setTimeout(() => location.reload(), 1000);
    } catch (err) {
        showMessage('Error: ' + err.message, 'error');
    }
});

addKeywordForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('keywordInput');
    const word = input.value.trim();
    if (!word) {
        showKeywordMessage('Please enter a keyword', 'error');
        return;
    }
    try {
        const res = await fetch(KEYWORD_API, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ word })
        });
        const data = await res.json();
        if (!res.ok) {
            showKeywordMessage(data.error || 'Error adding keyword', 'error');
            return;
        }
        showKeywordMessage('Keyword added! Reloading...', 'success');
        input.value = '';
        setTimeout(() => location.reload(), 1000);
    } catch (err) {
        showKeywordMessage('Error: ' + err.message, 'error');
    }
});

bulkForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const textarea = document.getElementById('bulkDomains');
    const raw = textarea.value || '';
    // Split by newlines and commas
    const values = raw
        .split(/[\n,]/)
        .map(v => v.trim())
        .filter(v => v.length > 0);

    if (values.length === 0) {
        showBulkMessage('Please paste at least one domain', 'error');
        return;
    }

    try {
        const res = await fetch(API_BASE + '/bulk', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ values, type: 'domain' })
        });
        const data = await res.json();
        if (!res.ok) {
            showBulkMessage(data.error || 'Error adding domains', 'error');
            return;
        }
        const inserted = data.inserted || 0;
        const skipped = data.skipped || 0;
        showBulkMessage('Bulk add complete. Inserted: ' + inserted + ', skipped (already blocked): ' + skipped + '. Reloading...', 'success');
        textarea.value = '';
        setTimeout(() => location.reload(), 1200);
    } catch (err) {
        showBulkMessage('Error: ' + err.message, 'error');
    }
});

async function removeSite(id, value) {
    if (!confirm('Remove "' + value + '" from blocked sites?')) return;
    try {
        const res = await fetch(API_BASE + '/' + id, { method: 'DELETE' });
        if (!res.ok) {
            alert('Error removing site');
            return;
        }
        location.reload();
    } catch (err) {
        alert('Error: ' + err.message);
    }
}

async function removeKeyword(id, word) {
    if (!confirm('Remove keyword "' + word + '"?')) return;
    try {
        const res = await fetch(KEYWORD_API + '/' + id, { method: 'DELETE' });
        if (!res.ok) {
            alert('Error removing keyword');
            return;
        }
        location.reload();
    } catch (err) {
        alert('Error: ' + err.message);
    }
}

function showBulkMessage(msg, type) {
    bulkFormMessage.textContent = msg;
    bulkFormMessage.className = type;
    setTimeout(() => { bulkFormMessage.textContent = ''; bulkFormMessage.className = ''; }, 4000);
}

function showMessage(msg, type) {
    formMessage.textContent = msg;
    formMessage.className = type;
    setTimeout(() => { formMessage.textContent = ''; formMessage.className = ''; }, 3000);
}

function showKeywordMessage(msg, type) {
    keywordMessage.textContent = msg;
    keywordMessage.className = type;
    setTimeout(() => { keywordMessage.textContent = ''; keywordMessage.className = ''; }, 3000);
}
</script>
</body>
</html>`;
    res.type("html").send(html);
});

function escapeHtml(s) {
    if (!s) return "";
    return String(s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}
function truncate(s, len) {
    if (!s) return "";
    return s.length <= len ? s : s.slice(0, len) + "…";
}

const PORT = process.env.PORT || 5000;

if (require.main === module) {
    app.listen(PORT, () => {
        console.log("Server running on port", PORT);
    });
}

module.exports = app;
