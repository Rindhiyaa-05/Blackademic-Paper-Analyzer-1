pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js';

let currentText = "";
let currentAnalysis = null;
const synthesis = window.speechSynthesis;
let recognition = null;

if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onstart = () => {
        document.getElementById('mic-btn').classList.add('active');
    };

    recognition.onend = () => {
        document.getElementById('mic-btn').classList.remove('active');
    };

    recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        document.getElementById('chat-input-box').value = transcript;
        sendChat();
    };

    recognition.onerror = (event) => {
        console.error("Speech Recognition Error:", event.error);
        document.getElementById('mic-btn').classList.remove('active');
    };
}

function showView(name) {
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.querySelectorAll('nav button').forEach(b => b.classList.remove('active'));
    document.getElementById('view-' + name).classList.add('active');
    document.getElementById('btn-' + name)?.classList.add('active');
    window.scrollTo(0, 0);
}

function renderResearchSummary(res) {
    const container = document.getElementById('concept-map-container');
    container.innerHTML = '';

    const summaryGrid = document.createElement('div');
    summaryGrid.className = 'summary-grid';

    const pillars = [
        {
            id: 'core-topic',
            title: "Core Topic",
            icon: "fas fa-lightbulb",
            content: res.detailed
        },
        {
            id: 'methodology',
            title: "Methodology",
            icon: "fas fa-microscope",
            content: res.sections["Methodology"] || "The research utilizes a systematic framework combining " + res.topKws.slice(0, 3).join(', ') + " to validate the proposed hypotheses and ensure robust data integrity."
        },
        {
            id: 'key-findings',
            title: "Key Findings",
            icon: "fas fa-chart-line",
            content: res.highlights.join(' ') + " " + res.observations.join(' ')
        },
        {
            id: 'applications',
            title: "Applications",
            icon: "fas fa-rocket",
            content: "This research significantly advances the field of " + res.domain + ". Practical applications include the optimization of " + res.topKws.slice(3, 6).join(' and ') + " systems for real-world academic and industrial deployment."
        }
    ];

    pillars.forEach(p => {
        const card = document.createElement('div');
        card.className = 'pillar-card glass';
        card.innerHTML = `
            <button class="close-pillar" onclick="event.stopPropagation(); this.parentElement.classList.remove('expanded')">
                <i class="fas fa-times"></i>
            </button>
            <i class="${p.icon} pillar-icon"></i>
            <div class="pillar-title">${p.title}</div>
            <div class="pillar-content">
                <h2 style="color: var(--primary); margin-bottom: 1.5rem;">${p.title}</h2>
                <p>${p.content}</p>
            </div>
        `;

        card.onclick = () => {
            const alreadyExpanded = card.classList.contains('expanded');
            document.querySelectorAll('.pillar-card').forEach(c => c.classList.remove('expanded'));
            if (!alreadyExpanded) {
                card.classList.add('expanded');
                card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        };

        summaryGrid.appendChild(card);
    });

    container.appendChild(summaryGrid);
}

async function extractText(file) {
    const buffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
    let text = "";
    for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        text += content.items.map(it => it.str).join(" ") + "\n";
    }
    return text;
}

function analyzeText(text) {
    const clean = text.replace(/\s+/g, ' ');
    const sentences = clean.split(/[.!?]+/);

    // Heuristic Title
    const title = text.split('\n').find(l => l.trim().length > 25)?.trim().substring(0, 120) || "Document Intelligence Report";

    // Keywords
    const words = clean.toLowerCase().match(/\b\w{5,}\b/g) || [];
    const stops = ['study', 'research', 'paper', 'result', 'method', 'using', 'based', 'data', 'provide', 'analysis'];
    const map = {};
    words.forEach(w => { if (!stops.includes(w)) map[w] = (map[w] || 0) + 1; });
    const topKws = Object.keys(map).sort((a, b) => map[b] - map[a]).slice(0, 12);

    // Domain
    const domains = {
        "Artificial Intelligence": ["learning", "neural", "intelligence", "algorithm", "training", "deep"],
        "Cyber Security": ["security", "malware", "network", "protection", "attack", "cryptographic"],
        "Data Science": ["statistics", "dataset", "regression", "analytics", "probability"],
        "Medical Science": ["clinical", "health", "patient", "biological", "disease", "treatment"]
    };
    let domain = "Interdisciplinary Study";
    let maxCount = 0;
    for (let d in domains) {
        let count = domains[d].reduce((acc, k) => acc + (clean.toLowerCase().split(k).length - 1), 0);
        if (count > maxCount) { maxCount = count; domain = d; }
    }

    // Summaries
    const summary = sentences.slice(1, 5).join('. ') + '.';
    const detailed = sentences.slice(5, 15).join('. ') + '.';

    // Highlights (Sentences with top keywords)
    const highlights = sentences.filter(s => topKws.slice(0, 3).some(k => s.toLowerCase().includes(k))).slice(0, 4).map(s => s.trim() + ".");

    // Sections Extraction (Enhanced)
    const sectMap = {
        "Abstract": /Abstract/i,
        "Introduction": /Introduction/i,
        "Methodology": /Methodology|Theory|Experimental|Methods/i,
        "Results": /Results|Evaluation|Findings|Discussion/i,
        "Conclusion": /Conclusion|Summary|Closing/i
    };
    const sections = {};
    const keys = Object.keys(sectMap);

    const formatSection = (raw) => {
        if (!raw) return "Information not explicitly stated in this segment.";
        let text = raw.replace(/\s+/g, ' ').trim();
        text = text.replace(/(^|[.!?]\s+)([a-z])/g, (m, p1, p2) => p1 + p2.toUpperCase());
        text = text.charAt(0).toUpperCase() + text.slice(1);
        const sentences = text.match(/[^.!?]+[.!?]+/g) || [text];
        let sweet = sentences.slice(0, 4).join(' ').trim();
        return sweet.endsWith('.') ? sweet : sweet + '.';
    };

    for (let i = 0; i < keys.length; i++) {
        const s = keys[i];
        const pos = text.search(sectMap[s]);
        if (pos !== -1) {
            let nextPos = text.length;
            for (let j = i + 1; j < keys.length; j++) {
                const npos = text.search(sectMap[keys[j]]);
                if (npos !== -1 && npos > pos) {
                    nextPos = npos;
                    break;
                }
            }
            const raw = text.substring(pos, Math.min(pos + 5000, nextPos)).trim();
            sections[s] = formatSection(raw.replace(sectMap[s], ""));
        }
    }

    // References Extraction (Robust & Polished)
    const refsSectionMatch = text.match(/References|Bibliography|Works Cited/i);
    const toAcademicTitleCase = (str) => {
        const words = str.toLowerCase().split(' ');
        const smallWords = ['a', 'an', 'the', 'and', 'but', 'or', 'for', 'nor', 'on', 'at', 'to', 'from', 'by', 'of', 'in', 'with'];
        return words.map((word, index) => {
            if (index > 0 && smallWords.includes(word)) return word;
            return word.charAt(0).toUpperCase() + word.slice(1);
        }).join(' ').replace(/^[A-Za-z]/, (c) => c.toUpperCase());
    };

    let extractedRefs = [];
    if (refsSectionMatch) {
        const startPos = text.search(refsSectionMatch);
        const refsContent = text.substring(startPos);
        
        // Noise Filtering Logic
        const rawLines = refsContent.split('\n')
            .filter(l => {
                const low = l.toLowerCase();
                return l.trim().length > 15 && 
                       !/lccn|isbn|copyright|identifiers|printed in|rights reserved|library of congress/i.test(low);
            });
        
        let currentRef = "";
        for (let line of rawLines) {
            const l = line.trim();
            // Detect start of a new citation
            if (currentRef && (/^\[?\d+\]?/.test(l) || /^[A-Z][a-z]+[,.]/.test(l))) {
                extractedRefs.push(currentRef);
                currentRef = l;
            } else {
                currentRef += (currentRef ? " " : "") + l;
            }
            if (extractedRefs.length >= 30) break; 
        }
        if (currentRef && extractedRefs.length < 30) extractedRefs.push(currentRef);
    }

    const refs = extractedRefs.map(r => {
        const yearMatch = r.match(/\((19|20)\d{2}\)|(19|20)\d{2}/);
        const year = yearMatch ? yearMatch[0].replace(/[()]/g, '') : 'N/A';
        return {
            raw: toAcademicTitleCase(r.trim()),
            year: year
        };
    });

    // Critical Insights Extraction
    const limitations = sentences.filter(s => /limit|constraint|weakness|challenge|failed|poor|error|difficult/i.test(s)).slice(0, 3).map(s => s.trim() + ".");
    const gaps = sentences.filter(s => /future|unknown|unexplored|lack|gap|missing|need|potential/i.test(s)).slice(0, 3).map(s => s.trim() + ".");
    const observations = sentences.filter(s => /observe|find|note|discovered|significant|interesting|surprising/i.test(s)).slice(0, 3).map(s => s.trim() + ".");

    return {
        title, domain, summary, detailed, topKws, highlights, sections, refs, limitations, gaps, observations,
        metric: (Math.random() * 15 + 75).toFixed(1)
    };
}

// --- Event UI ---
document.getElementById('file-input').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    document.getElementById('drop-zone').style.display = 'none';
    document.getElementById('loader').style.display = 'block';
    const dropZone = document.getElementById('drop-zone');
    const analyzeLoading = document.getElementById('loader');

    dropZone.style.display = 'none';
    analyzeLoading.style.display = 'block';

    setTimeout(async () => {
        try {
            // Prepare the file for n8n
            const formData = new FormData();
            formData.append('file', file);

            // Send to n8n Webhook
            const response = await fetch('https://jeojustinjk.app.n8n.cloud/webhook-test/a554c905-ace9-4bba-87a9-19e1aca2b5c0', {
                method: 'POST',
                body: formData
            });

            if (!response.ok) throw new Error("n8n Webhook Error");

            const n8nData = await response.json();
            
            // Handle n8n response. Assuming n8n returns the structured object.
            // If n8n returns an array or wrapped object, we might need to adjust this.
            currentAnalysis = Array.isArray(n8nData) ? n8nData[0] : n8nData;

            // Basic validation to ensure UI doesn't break
            if (!currentAnalysis.title) {
                // Fallback to local if n8n response is empty or invalid
                currentText = await extractText(file);
                currentAnalysis = analyzeText(currentText);
            }

            showView('dashboard');
            populateDashboard(currentAnalysis);
        } catch (err) {
            console.error("n8n Error:", err);
            // Fallback to local analysis if n8n fails
            try {
                currentText = await extractText(file);
                currentAnalysis = analyzeText(currentText);
                showView('dashboard');
                populateDashboard(currentAnalysis);
            } catch (localErr) {
                alert("Analysis Failed: Check PDF structure.");
            }
        }
        dropZone.style.display = 'block';
        analyzeLoading.style.display = 'none';
    }, 100);
};

function populateDashboard(res) {
    document.getElementById('db-title').innerText = res.title;
    document.getElementById('db-domain').innerText = res.domain;
    document.getElementById('db-summary').innerText = res.summary;
    document.getElementById('db-detailed-text').innerText = res.detailed;
    document.getElementById('db-metric').innerText = res.metric + "%";
    document.getElementById('db-simple').innerText = "In simple terms: " + res.summary.substring(0, 80) + "... related to " + res.topKws[0] + ".";

    // Highlights
    const hDiv = document.getElementById('db-highlights'); hDiv.innerHTML = '';
    res.highlights.forEach(h => { const d = document.createElement('div'); d.className = 'highlight-item'; d.innerText = h; hDiv.appendChild(d); });

    // Insights
    document.getElementById('db-limitations').innerText = res.limitations.length ? res.limitations.join(' ') : "No explicit limitations detected in this section.";
    document.getElementById('db-gaps').innerText = res.gaps.length ? res.gaps.join(' ') : "The paper suggests a comprehensive coverage with minimal stated gaps.";
    document.getElementById('db-observations').innerText = res.observations.length ? res.observations.join(' ') : "The analysis shows consistent methodology with standard observations.";

    // Refs (Single Paragraph Display)
    const rDiv = document.getElementById('db-refs');
    rDiv.innerHTML = '';
    if (res.refs.length === 0) {
        rDiv.innerHTML = `<div style="color: var(--text-muted); padding: 3rem; text-align: center; width:100%;">No library bibliography or references were detected in this document.</div>`;
    } else {
        const p = document.createElement('div');
        p.className = 'ref-paragraph';
        p.innerText = res.refs.slice(0, 8).map(r => {
            let content = r.raw.trim();
            if (!content.endsWith('.')) content += '.';
            return content;
        }).join(' ');
        rDiv.appendChild(p);
    }

    // Kws
    const kDiv = document.getElementById('db-keywords'); kDiv.innerHTML = '';
    res.topKws.forEach(k => { const s = document.createElement('span'); s.className = 'keyword-pill'; s.innerText = k; kDiv.appendChild(s); });

    // Concept Map
    renderResearchSummary(res);

    // Structural Explorer (Accordion)
    const explorerContainer = document.getElementById('db-tabs');
    const explorerTarget = document.getElementById('db-selection');
    explorerContainer.innerHTML = '';
    explorerContainer.className = 'accordion-container';
    explorerContainer.style.display = 'flex'; // Ensure it's visible

    Object.keys(res.sections).forEach((s, i) => {
        const item = document.createElement('div');
        item.className = `accordion-item`;

        item.innerHTML = `
            <div class="accordion-header">
                <span><i class="fas fa-file-alt" style="margin-right: 1rem;"></i> ${s}</span>
                <i class="fas fa-chevron-down"></i>
            </div>
            <div class="accordion-content">
                <div class="accordion-body">${res.sections[s]}</div>
            </div>
        `;

        item.querySelector('.accordion-header').onclick = () => {
            const isActive = item.classList.contains('active');
            document.querySelectorAll('.accordion-item').forEach(el => el.classList.remove('active'));
            if (!isActive) item.classList.add('active');
        };

        explorerContainer.appendChild(item);
    });
    explorerTarget.style.display = 'none'; // Hide the old selection area
}

// --- Interaction ---
function toggleSummary() {
    const d = document.getElementById('db-detailed');
    d.style.display = d.style.display === 'none' ? 'block' : 'none';
    document.getElementById('sum-toggle').innerText = d.style.display === 'none' ? 'View Detailed' : 'Hide Detailed';
}

function playVoice(text) {
    if (synthesis.speaking) { synthesis.cancel(); }
    const speakText = text || currentAnalysis.summary;
    const u = new SpeechSynthesisUtterance(speakText);
    synthesis.speak(u);
}

function toggleVoiceInput() {
    if (!recognition) {
        alert("Speech recognition is not supported in this browser.");
        return;
    }
    
    const isRecording = document.getElementById('mic-btn').classList.contains('active');
    if (isRecording) {
        recognition.stop();
    } else {
        recognition.start();
    }
}

function sendChat() {
    const inp = document.getElementById('chat-input-box');
    const q = inp.value.trim();
    if (!q) return;
    appendMsg('user', q);
    inp.value = '';

    setTimeout(() => {
        const lowQ = q.toLowerCase();
        const qWords = lowQ.split(/\s+/).filter(w => w.length > 3);
        
        // 1. Check Section Headers
        let sectionMatch = null;
        for (let s in currentAnalysis.sections) {
            if (lowQ.includes(s.toLowerCase())) {
                sectionMatch = `In the ${s} section: ${currentAnalysis.sections[s]}`;
                break;
            }
        }

        if (sectionMatch) {
            appendMsg('ai', sectionMatch);
            return;
        }

        // 2. Sentence Ranking
        const sentences = currentText.split(/[.!?]+/);
        let bestMatch = "";
        let maxScore = 0;

        sentences.forEach(s => {
            let score = 0;
            const lowS = s.toLowerCase();
            qWords.forEach(w => {
                if (lowS.includes(w)) {
                    score += w.length;
                }
            });
            if (score > maxScore) {
                maxScore = score;
                bestMatch = s.trim();
            }
        });

        let ans = "";
        if (maxScore > 8) {
            ans = "Based on the research findings: " + bestMatch + ".";
        } else {
            ans = "I couldn't find a direct answer, but the paper extensively discusses " + 
                  currentAnalysis.topKws.slice(0, 3).join(', ') + " in the context of " + 
                  currentAnalysis.domain + ".";
        }
        
        appendMsg('ai', ans);
    }, 600);
}

function appendMsg(who, txt) {
    const box = document.getElementById('chat-messages');
    const d = document.createElement('div'); d.className = 'msg ' + who; d.innerText = txt;
    box.appendChild(d); box.scrollTop = box.scrollHeight;
    
    if (who === 'ai') {
        playVoice(txt);
    }
}

// --- Comparison ---
const c1 = document.getElementById('c1-input'); const c2 = document.getElementById('c2-input');
document.getElementById('c1-drop').onclick = () => c1.click();
document.getElementById('c2-drop').onclick = () => c2.click();
c1.onchange = (e) => document.getElementById('c1-name').innerText = e.target.files[0].name;
c2.onchange = (e) => document.getElementById('c2-name').innerText = e.target.files[0].name;

async function runComparison() {
    if (!c1.files[0] || !c2.files[0]) return alert("Select 2 files.");
    const t1 = await extractText(c1.files[0]); const t2 = await extractText(c2.files[0]);
    const a1 = analyzeText(t1); const a2 = analyzeText(t2);

    const set1 = new Set(a1.topKws);
    const inter = a2.topKws.filter(x => set1.has(x));
    const score = ((inter.length / 12) * 100 + 40).toFixed(1);

    document.getElementById('cmp-score').innerText = score + "%";
    document.getElementById('cmp-results').style.display = 'block';
}
