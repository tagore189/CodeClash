import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Header from "../../Shared/Header";
import Footer from "../../Shared/Footer";
import {
  enrollInProductChallenge,
  getProductChallenge,
} from "../../api/productArena";
import "./productArena.css";

function getErrorMessage(error) {
  return error.response?.data?.message || "Unable to load this product challenge.";
}

function ContentList({ title, items }) {
  if (!items?.length) return null;
  return (
    <section className="product-arena-detail-section">
      <h2>{title}</h2>
      <ul>{items.map((item, index) => <li key={`${title}-${index}`}>{item}</li>)}</ul>
    </section>
  );
}

export default function ProductChallengeDetail() {
  const { id } = useParams();
  const [challenge, setChallenge] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const isParticipant = localStorage.getItem("loggedIn") === "true" &&
    localStorage.getItem("userType") === "participant";

  useEffect(() => {
    let active = true;
    getProductChallenge(id)
      .then((item) => {
        if (active) setChallenge(item);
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
  }, [id]);

  async function handleEnroll() {
    setError("");
    setMessage("");
    try {
      await enrollInProductChallenge(id);
      setMessage("You are enrolled in this product challenge.");
    } catch (enrollError) {
      setError(getErrorMessage(enrollError));
    }
  }

  return (
    <div className="product-arena-page">
      <Header />
      <main className="product-arena-content product-arena-detail">
        <Link className="product-arena-back" to="/product-arena">← All challenges</Link>
        {loading ? (
          <p className="product-arena-message" role="status">Loading challenge…</p>
        ) : error && !challenge ? (
          <p className="product-arena-message error" role="alert">{error}</p>
        ) : challenge ? (
          <>
            <div className="product-arena-card-meta">
              <span>{challenge.category}</span>
              <span>{challenge.difficulty}</span>
              <span>{challenge.expectedDurationHours} hours</span>
            </div>
            <h1>{challenge.title}</h1>
            <p className="product-arena-summary">{challenge.summary}</p>
            {isParticipant && (
              <>
                <button className="product-arena-button" onClick={handleEnroll}>
                  Enroll in challenge
                </button>
                <Link className="product-arena-secondary-button" to={`/product-arena/${id}/submit`}>
                  Submit your product
                </Link>
              </>
            )}
            {message && <p className="product-arena-message success" role="status">{message}</p>}
            {error && <p className="product-arena-message error" role="alert">{error}</p>}
            <section className="product-arena-detail-section">
              <h2>Problem statement</h2>
              <p>{challenge.problemStatement}</p>
            </section>
            <ContentList title="Objectives" items={challenge.objectives} />
            <ContentList title="Required features" items={challenge.requiredFeatures} />
            <ContentList title="Acceptance criteria" items={challenge.acceptanceCriteria} />
            <ContentList title="Constraints" items={challenge.constraints} />
            <ContentList title="Bonus features" items={challenge.bonusFeatures} />
            <ContentList title="Allowed technologies" items={challenge.allowedTechnologies} />
            <ContentList title="Preferred technologies" items={challenge.preferredTechnologies} />
            {challenge.rubricWeights && (
              <section className="product-arena-detail-section">
                <h2>Evaluation rubric</h2>
                <ul>
                  {Object.entries(challenge.rubricWeights).map(([criterion, weight]) => (
                    <li key={criterion}>{criterion}: {weight}%</li>
                  ))}
                </ul>
              </section>
            )}
          </>
        ) : null}
      </main>
      <Footer />
    </div>
  );
}
