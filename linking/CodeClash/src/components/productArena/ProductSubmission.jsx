import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Header from "../../Shared/Header";
import Footer from "../../Shared/Footer";
import {
  createProductSubmission,
  getMyProductSubmission,
  getProductChallenge,
  updateMyProductSubmission,
} from "../../api/productArena";
import "./productArena.css";

function getErrorMessage(error) {
  return error.response?.data?.message || "Unable to complete this action.";
}

function isValidSha(value) {
  return /^[0-9a-fA-F]{40}$/.test(value || "");
}

function isValidUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:";
  } catch {
    return false;
  }
}

function isValidGitHubRepository(value) {
  return /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/.test(value || "") &&
    !value.endsWith(".git");
}

export default function ProductSubmission() {
  const { id } = useParams();
  const [challenge, setChallenge] = useState(null);
  const [submission, setSubmission] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    repositoryUrl: "",
    deployedUrl: "",
    commitSha: "",
    description: "",
  });
  const isParticipant = localStorage.getItem("loggedIn") === "true" &&
    localStorage.getItem("userType") === "participant";

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const item = await getProductChallenge(id);
        if (active) setChallenge(item);
        if (isParticipant) {
          try {
            const own = await getMyProductSubmission(id);
            if (active) {
              setSubmission(own);
              setForm({
                repositoryUrl: own.repositoryUrl || "",
                deployedUrl: own.deployedUrl || "",
                commitSha: own.commitSha || "",
                description: own.description || "",
              });
            }
          } catch {
            if (active) setSubmission(null);
          }
        }
      } catch (loadError) {
        if (active) setError(getErrorMessage(loadError));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [id, isParticipant]);

  const now = new Date();
  const deadline = challenge?.submissionDeadline ? new Date(challenge.submissionDeadline) : null;
  const submissionsOpen = !!(challenge && deadline && now <= deadline);
  const alreadySubmitted = !!submission;

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  function validateForm() {
    if (!form.repositoryUrl.trim() || !isValidGitHubRepository(form.repositoryUrl)) {
      return "Repository URL must be a public GitHub HTTPS repository URL.";
    }
    if (!form.deployedUrl.trim() || !isValidUrl(form.deployedUrl)) {
      return "Deployed URL must be a valid HTTPS URL.";
    }
    if (!isValidSha(form.commitSha)) {
      return "Commit SHA must be a 40-character hexadecimal value.";
    }
    return null;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }
    if (!submissionsOpen) {
      setError("The submission deadline for this challenge has passed.");
      return;
    }
    setSaving(true);
    try {
      if (alreadySubmitted) {
        await updateMyProductSubmission(id, form, submission.revision ?? 0);
        setMessage("Your submission has been updated.");
      } else {
        await createProductSubmission(id, form);
        setMessage("Your product submission has been created.");
      }
      const own = await getMyProductSubmission(id);
      setSubmission(own);
    } catch (submitError) {
      setError(getErrorMessage(submitError));
      if (submitError.response?.status === 409) {
        try {
          const current = await getMyProductSubmission(id);
          setSubmission(current);
          setForm({
            repositoryUrl: current.repositoryUrl || "",
            deployedUrl: current.deployedUrl || "",
            commitSha: current.commitSha || "",
            description: current.description || "",
          });
        } catch {
          // Keep the conflict message; the next explicit reload will recover if needed.
        }
      }
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="product-arena-page">
        <Header />
        <main className="product-arena-content">
          <p className="product-arena-message" role="status">Loading submission…</p>
        </main>
        <Footer />
      </div>
    );
  }

  if (error && !challenge) {
    return (
      <div className="product-arena-page">
        <Header />
        <main className="product-arena-content">
          <p className="product-arena-message error" role="alert">{error}</p>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="product-arena-page">
      <Header />
      <main className="product-arena-content product-arena-detail">
        <Link className="product-arena-back" to={`/product-arena/${id}`}>← Back to challenge</Link>
        <h1>Submit your product</h1>
        <p className="product-arena-summary">{challenge.summary}</p>

        {!isParticipant ? (
          <p className="product-arena-message error" role="alert">
            Participant access is required. Sign in with a participant account to submit.
          </p>
        ) : !submissionsOpen ? (
          <p className="product-arena-message error" role="alert">
            Submissions are not currently open for this challenge. The deadline has passed or the challenge is not accepting submissions.
          </p>
        ) : alreadySubmitted ? (
          <>
            <p className="product-arena-message success" role="status">
              You have already submitted for this challenge. You may update your submission while the deadline is open.
            </p>
            <form className="product-arena-form" onSubmit={handleSubmit}>
              {error && <p className="product-arena-message error" role="alert">{error}</p>}
              <label>
                GitHub repository URL
                <input
                  name="repositoryUrl"
                  value={form.repositoryUrl}
                  onChange={updateField}
                  maxLength="2048"
                  placeholder="https://github.com/owner/repo"
                />
              </label>
              <label>
                Deployed product URL
                <input
                  name="deployedUrl"
                  value={form.deployedUrl}
                  onChange={updateField}
                  maxLength="2048"
                  placeholder="https://your-product.example.com"
                />
              </label>
              <label>
                Commit SHA
                <input
                  name="commitSha"
                  value={form.commitSha}
                  onChange={updateField}
                  maxLength="64"
                  placeholder="40-character hexadecimal SHA"
                />
              </label>
              <label>
                Project description (optional)
                <textarea
                  name="description"
                  value={form.description}
                  onChange={updateField}
                  rows="3"
                  maxLength="2000"
                  placeholder="Describe your product and how to run it."
                />
              </label>
              <div className="product-arena-form-actions">
                <button className="product-arena-button" disabled={saving} type="submit">
                  {saving ? "Updating…" : "Update submission"}
                </button>
                <Link className="product-arena-secondary-button" to={`/product-arena/${id}`}>
                  Cancel
                </Link>
              </div>
            </form>
            {message && <p className="product-arena-message success" role="status">{message}</p>}
          </>
        ) : (
          <>
            <p className="product-arena-message" role="status">
              Submit your product before the deadline:{" "}
              {deadline ? deadline.toLocaleString() : "not set"}
            </p>
            <form className="product-arena-form" onSubmit={handleSubmit}>
              {error && <p className="product-arena-message error" role="alert">{error}</p>}
              <label>
                GitHub repository URL
                <input
                  name="repositoryUrl"
                  value={form.repositoryUrl}
                  onChange={updateField}
                  maxLength="2048"
                  placeholder="https://github.com/owner/repo"
                  required
                />
              </label>
              <label>
                Deployed product URL
                <input
                  name="deployedUrl"
                  value={form.deployedUrl}
                  onChange={updateField}
                  maxLength="2048"
                  placeholder="https://your-product.example.com"
                  required
                />
              </label>
              <label>
                Commit SHA
                <input
                  name="commitSha"
                  value={form.commitSha}
                  onChange={updateField}
                  maxLength="64"
                  placeholder="40-character hexadecimal SHA"
                  required
                />
              </label>
              <label>
                Project description (optional)
                <textarea
                  name="description"
                  value={form.description}
                  onChange={updateField}
                  rows="3"
                  maxLength="2000"
                  placeholder="Describe your product and how to run it."
                />
              </label>
              <div className="product-arena-form-actions">
                <button className="product-arena-button" disabled={saving} type="submit">
                  {saving ? "Submitting…" : "Submit product"}
                </button>
                <Link className="product-arena-secondary-button" to={`/product-arena/${id}`}>
                  Cancel
                </Link>
              </div>
            </form>
            {message && <p className="product-arena-message success" role="status">{message}</p>}
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
