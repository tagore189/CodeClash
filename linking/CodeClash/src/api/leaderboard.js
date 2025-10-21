import API_BASES from "./apiConfig";

// Fetch leaderboard (if needed elsewhere)
export async function getLeaderboard() {
  const token = localStorage.getItem("token");
  const res = await fetch(`${API_BASES.leader}/leaderboard`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  const data = await res.json();
  const arr = data?.data ?? data;
  // Normalize entries so UI can render consistently
  return (Array.isArray(arr) ? arr : []).map((e) => ({
    _id: e._id || e.id,
    username: e.username || e.user?.username || e.user || e.user?.name || "Unknown",
    score: e.score ?? 0,
    submittedAt: e.submittedAt || e.createdAt || null,
    status: e.status || (typeof e.score === "number" ? "graded" : "submitted"),
    challengeId: e.contest?._id || e.contestId || e.challengeId || null,
    contestId: e.contest?._id || e.contestId || e.challengeId || null,
    challengeTitle: e.contest?.title || e.contestTitle || e.challengeTitle || "Untitled",
  }));
}

// Fetch submissions
export async function getSubmissions() {
  const token = localStorage.getItem("token");
  const res = await fetch(`${API_BASES.leader}/submissions`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  
  if (!res.ok) {
    console.error("❌ API Error:", res.status, res.statusText);
    throw new Error(`Failed to fetch submissions: ${res.status}`);
  }
  
  const data = await res.json();
  
  // Log the full response to see the structure
  console.log("🔍 Full API Response:", JSON.stringify(data, null, 2));
  
  // Handle different response formats
  let arr = data;
  if (data.data) arr = data.data;
  if (data.submissions) arr = data.submissions;
  
  console.log("🔍 Extracted array:", arr);
  console.log("🔍 Array length:", arr?.length);
  
  if (!Array.isArray(arr)) {
    console.error("❌ Response is not an array:", arr);
    return [];
  }
  
  return arr.map((e, index) => {
    console.log(`🔍 Processing submission #${index + 1}:`, {
      _id: e._id,
      username: e.username,
      hasHtmlCode: !!e.htmlCode,
      hascssCode: !!e.cssCode,
      hasJsCode: !!e.jsCode,
      htmlCodeLength: e.htmlCode?.length || 0,
      cssCodeLength: e.cssCode?.length || 0,
      jsCodeLength: e.jsCode?.length || 0,
      htmlPreview: e.htmlCode?.substring(0, 100),
      cssPreview: e.cssCode?.substring(0, 100),
      jsPreview: e.jsCode?.substring(0, 100)
    });
    
    return {
      _id: e._id || e.id,
      username: e.user?.username || e.username || "Unknown",
      level: e.contest?.level || e.level || "Beginner",
      score: e.score ?? null,
      submittedAt: e.submittedAt || e.createdAt || null,
      status: e.evaluated === true ? "graded" : (typeof e.score === "number" ? "graded" : "submitted"),
      challengeId: e.contest?._id || e.contestId || null,
      challengeTitle: e.contest?.title || e.challengeTitle || "Untitled",
      // Keep original code fields - these should match your MongoDB fields exactly
      htmlCode: e.htmlCode || "",
      cssCode: e.cssCode || "",
      jsCode: e.jsCode || "",
      code: [e.htmlCode, e.cssCode, e.jsCode].filter(Boolean).join("\n\n"),
      files: [
        e.htmlCode ? { filename: "index.html", content: e.htmlCode } : null,
        e.cssCode ? { filename: "styles.css", content: e.cssCode } : null,
        e.jsCode ? { filename: "script.js", content: e.jsCode } : null,
      ].filter(Boolean),
    };
  });
}

// Grade a submission
export async function gradeSubmission(submissionId, score) {
  const token = localStorage.getItem("token");
  const res = await fetch(`${API_BASES.leader}/submissions/${submissionId}/grade`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ score }),
  });
  const data = await res.json();
  return data?.data ?? data;
}
