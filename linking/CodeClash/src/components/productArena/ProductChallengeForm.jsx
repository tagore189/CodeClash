import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Header from "../../Shared/Header";
import Footer from "../../Shared/Footer";
import {
  acceptAiProductImprovement,
  generateAiProductChallenge,
  getMyProductDraft,
  improveAiProductChallenge,
  saveProductDraft,
} from "../../api/productArena";
import "./productArena.css";

const emptyForm = {
  title: "",
  summary: "",
  category: "",
  difficulty: "Beginner",
  expectedDurationHours: "",
  problemStatement: "",
  objectives: "",
  requiredFeatures: "",
  acceptanceCriteria: "",
  constraints: "",
  bonusFeatures: "",
  allowedTechnologies: "",
  preferredTechnologies: "",
  rubricWeights: "",
};

function asFormValue(challenge) {
  const values = { ...emptyForm, ...challenge, revision: challenge.revision ?? 0 };
  for (const field of [
    "objectives",
    "requiredFeatures",
    "acceptanceCriteria",
    "constraints",
    "bonusFeatures",
    "allowedTechnologies",
    "preferredTechnologies",
  ]) {
    values[field] = (challenge[field] || []).join("\n");
  }
  values.rubricWeights = challenge.rubricWeights
    ? JSON.stringify(challenge.rubricWeights, null, 2)
    : "";
  return values;
}

function toPayload(form) {
  const content = {
    title: form.title,
    summary: form.summary,
    category: form.category,
    difficulty: form.difficulty,
    problemStatement: form.problemStatement,
  };
  for (const field of [
    "objectives",
    "requiredFeatures",
    "acceptanceCriteria",
    "constraints",
    "bonusFeatures",
    "allowedTechnologies",
    "preferredTechnologies",
  ]) {
    content[field] = form[field].split("\n").map((item) => item.trim()).filter(Boolean);
  }
  if (form.expectedDurationHours) {
    content.expectedDurationHours = Number(form.expectedDurationHours);
  }
  if (form.rubricWeights.trim()) {
    content.rubricWeights = JSON.parse(form.rubricWeights);
  }
  return content;
}

function getErrorMessage(error) {
  const details = error.response?.data?.errors;
  return details?.length
    ? details.join(". ")
    : error.response?.data?.message || error.message || "Unable to save this draft.";
}

export default function ProductChallengeForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(Boolean(id));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [aiRequest, setAiRequest] = useState({ topic: "", description: "", difficulty: "Beginner", expectedDurationHours: "", category: "", preferredTechnologies: "", restrictedTechnologies: "", targetSkillLevel: "", specialRequirements: "" });
  const [aiInstructions, setAiInstructions] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [proposal, setProposal] = useState(null);
  const isHost = localStorage.getItem("loggedIn") === "true" &&
    localStorage.getItem("userType") === "host";

  useEffect(() => {
    if (!id || !isHost) return undefined;
    let active = true;
    getMyProductDraft(id)
      .then((challenge) => {
        if (active) setForm(asFormValue(challenge));
      })
      .catch((loadError) => {
        if (active) setError(getErrorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, isHost]);

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      const content = toPayload(form);
      await saveProductDraft(content, id, form.revision);
      navigate("/product-arena/host", { state: { message: "Draft saved." } });
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function generateWithAi(event) {
    event.preventDefault();
    setError(""); setAiLoading(true);
    try {
      const request = { ...aiRequest, expectedDurationHours: Number(aiRequest.expectedDurationHours) };
      for (const field of ["preferredTechnologies", "restrictedTechnologies"]) request[field] = aiRequest[field].split(",").map((item) => item.trim()).filter(Boolean);
      const challenge = await generateAiProductChallenge(request);
      navigate(`/product-arena/host/${challenge._id}/edit`, { state: { message: "AI draft generated. Review it before publishing." } });
    } catch (aiError) { setError(getErrorMessage(aiError)); } finally { setAiLoading(false); }
  }

  async function requestImprovement() {
    setError(""); setAiLoading(true);
    try { setProposal(await improveAiProductChallenge(id, aiInstructions)); }
    catch (aiError) { setError(getErrorMessage(aiError)); } finally { setAiLoading(false); }
  }

  async function acceptImprovement() {
    setError(""); setAiLoading(true);
    try {
      const challenge = await acceptAiProductImprovement(id, proposal.proposalId, proposal.expectedRevision);
      setForm(asFormValue(challenge)); setProposal(null); setAiInstructions("");
    } catch (aiError) { setError(getErrorMessage(aiError)); } finally { setAiLoading(false); }
  }

  const listFields = [
    ["objectives", "Objectives"],
    ["requiredFeatures", "Required features"],
    ["acceptanceCriteria", "Acceptance criteria"],
    ["constraints", "Constraints"],
    ["bonusFeatures", "Bonus features"],
    ["allowedTechnologies", "Allowed technologies"],
    ["preferredTechnologies", "Preferred technologies"],
  ];

  return (
    <div className="product-arena-page">
      <Header />
      <main className="product-arena-content">
        <Link className="product-arena-back" to="/product-arena/host">← Host challenges</Link>
        <h1>{id ? "Edit product challenge draft" : "Create product challenge draft"}</h1>
        {!isHost ? (
          <p className="product-arena-message error" role="alert">
            Host access is required. Sign in with an authorized host account.
          </p>
        ) : loading ? (
          <p className="product-arena-message" role="status">Loading draft…</p>
        ) : (
          <>
          {!id && <form className="product-arena-form" onSubmit={generateWithAi}>
            <h2>Generate a draft with AI</h2>
            <p>Generation creates an unpublished draft. Review it before publishing.</p>
            <label>Topic<input required value={aiRequest.topic} maxLength="4000" onChange={(event) => setAiRequest((value) => ({ ...value, topic: event.target.value }))} /></label>
            <label>Competition description<textarea required value={aiRequest.description} maxLength="4000" onChange={(event) => setAiRequest((value) => ({ ...value, description: event.target.value }))} /></label>
            <label>Difficulty<select value={aiRequest.difficulty} onChange={(event) => setAiRequest((value) => ({ ...value, difficulty: event.target.value }))}><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></label>
            <label>Expected duration (hours)<input required type="number" min="1" max="1000" value={aiRequest.expectedDurationHours} onChange={(event) => setAiRequest((value) => ({ ...value, expectedDurationHours: event.target.value }))} /></label>
            <label>Category<input value={aiRequest.category} maxLength="4000" onChange={(event) => setAiRequest((value) => ({ ...value, category: event.target.value }))} /></label>
            <label>Preferred technologies (comma separated)<input value={aiRequest.preferredTechnologies} onChange={(event) => setAiRequest((value) => ({ ...value, preferredTechnologies: event.target.value }))} /></label>
            <label>Restricted technologies (comma separated)<input value={aiRequest.restrictedTechnologies} onChange={(event) => setAiRequest((value) => ({ ...value, restrictedTechnologies: event.target.value }))} /></label>
            <label>Target skill level<input value={aiRequest.targetSkillLevel} maxLength="4000" onChange={(event) => setAiRequest((value) => ({ ...value, targetSkillLevel: event.target.value }))} /></label>
            <label>Special requirements<textarea value={aiRequest.specialRequirements} maxLength="4000" onChange={(event) => setAiRequest((value) => ({ ...value, specialRequirements: event.target.value }))} /></label>
            <button className="product-arena-secondary-button" disabled={aiLoading} type="submit">{aiLoading ? "Generating…" : "Generate AI draft"}</button>
          </form>}
          {id && <section className="product-arena-form">
            <h2>Improve this draft with AI</h2>
            <label>What should improve?<textarea value={aiInstructions} maxLength="4000" onChange={(event) => setAiInstructions(event.target.value)} placeholder="For example: make the acceptance criteria clearer." /></label>
            <button className="product-arena-secondary-button" disabled={aiLoading || !aiInstructions.trim()} onClick={requestImprovement} type="button">{aiLoading ? "Preparing preview…" : "Preview improvement"}</button>
            {proposal && <div className="product-arena-message">
              <h3>Before / after preview</h3>
              <p><strong>Before:</strong> {form.summary}</p><p><strong>After:</strong> {proposal.content.summary}</p>
              <p><strong>New title:</strong> {proposal.content.title}</p>
              <button className="product-arena-button" type="button" disabled={aiLoading} onClick={acceptImprovement}>Accept improvement</button>
              <button className="product-arena-secondary-button" type="button" onClick={() => setProposal(null)}>Cancel</button>
            </div>}
          </section>}
          <form className="product-arena-form" onSubmit={handleSubmit}>
            {error && <p className="product-arena-message error" role="alert">{error}</p>}
            <label>
              Title
              <input name="title" value={form.title} onChange={updateField} maxLength="120" />
            </label>
            <label>
              Short summary
              <input name="summary" value={form.summary} onChange={updateField} maxLength="280" />
            </label>
            <label>
              Category
              <input name="category" value={form.category} onChange={updateField} maxLength="80" />
            </label>
            <label>
              Difficulty
              <select name="difficulty" value={form.difficulty} onChange={updateField}>
                <option>Beginner</option>
                <option>Intermediate</option>
                <option>Advanced</option>
              </select>
            </label>
            <label>
              Expected duration (hours)
              <input
                name="expectedDurationHours"
                type="number"
                min="1"
                max="1000"
                step="1"
                value={form.expectedDurationHours}
                onChange={updateField}
              />
            </label>
            <label>
              Problem statement
              <textarea name="problemStatement" value={form.problemStatement} onChange={updateField} rows="6" />
            </label>
            {listFields.map(([name, label]) => (
              <label key={name}>
                {label}
                <textarea
                  name={name}
                  value={form[name]}
                  onChange={updateField}
                  rows="3"
                  placeholder="Add one item per line"
                />
              </label>
            ))}
            <label>
              Rubric weights (JSON; integer values must total 100)
              <textarea
                name="rubricWeights"
                value={form.rubricWeights}
                onChange={updateField}
                rows="4"
                placeholder={'{\n  "functionality": 60,\n  "usability": 40\n}'}
              />
            </label>
            <div className="product-arena-form-actions">
              <button className="product-arena-button" disabled={saving} type="submit">
                {saving ? "Saving…" : "Save draft"}
              </button>
              <Link className="product-arena-secondary-button" to="/product-arena/host">
                Cancel
              </Link>
            </div>
          </form>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
