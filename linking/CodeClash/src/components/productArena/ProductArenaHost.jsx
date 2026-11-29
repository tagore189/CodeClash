import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import Header from "../../Shared/Header";
import Footer from "../../Shared/Footer";
import {
  archiveProductChallenge,
  getMyProductChallenges,
  publishProductChallenge,
} from "../../api/productArena";
import "./productArena.css";

function getErrorMessage(error) {
  const details = error.response?.data?.errors;
  return details?.length
    ? details.join(". ")
    : error.response?.data?.message || "Unable to manage Product Arena challenges.";
}

export default function ProductArenaHost() {
  const location = useLocation();
  const [challenges, setChallenges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState(location.state?.message || "");
  // D3 Finding 3: Prevent state updates after component unmount and cancel obsolete requests
  const isMounted = useRef(false);
  const requestGeneration = useRef(0);
  const abortControllerRef = useRef(null);
  const isHost = localStorage.getItem("loggedIn") === "true" &&
    localStorage.getItem("userType") === "host";

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      requestGeneration.current += 1;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const loadChallenges = useCallback(async () => {
    const generation = ++requestGeneration.current;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    try {
      setError("");
      const data = await getMyProductChallenges({ signal: controller.signal });
      if (!isMounted.current || generation !== requestGeneration.current) return;
      setChallenges(data);
    } catch (loadError) {
      if (loadError?.code === "ERR_CANCELED" || loadError?.name === "AbortError") return;
      if (!isMounted.current || generation !== requestGeneration.current) return;
      setError(getErrorMessage(loadError));
    } finally {
      if (isMounted.current && generation === requestGeneration.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (isHost) loadChallenges();
  }, [isHost, loadChallenges]);

  async function performAction(action, actionId, successMessage) {
    setError("");
    setMessage("");
    try {
      await action(actionId);
      if (!isMounted.current) return;
      setMessage(successMessage);
      await loadChallenges();
    } catch (actionError) {
      if (!isMounted.current) return;
      setError(getErrorMessage(actionError));
    }
  }

  return (
    <div className="product-arena-page">
      <Header />
      <main className="product-arena-content">
        <div className="product-arena-page-heading">
          <div>
            <p className="product-arena-eyebrow">Host workspace</p>
            <h1>Manage product challenges</h1>
          </div>
          {isHost && <Link className="product-arena-button" to="/product-arena/host/new">Create draft</Link>}
        </div>
        {!isHost ? (
          <p className="product-arena-message error" role="alert">
            Host access is required. Sign in with an authorized host account.
          </p>
        ) : (
          <>
            {error && <p className="product-arena-message error" role="alert">{error}</p>}
            {message && <p className="product-arena-message success" role="status">{message}</p>}
            {loading ? (
              <p className="product-arena-message" role="status">Loading your challenges…</p>
            ) : challenges.length === 0 ? (
              <p className="product-arena-message">You have not created any product challenges.</p>
            ) : (
              <section className="product-arena-grid" aria-label="Your product challenges">
                {challenges.map((challenge) => (
                  <article className="product-arena-card" key={challenge._id}>
                    <div className="product-arena-card-meta">
                      <span>{challenge.category || "Uncategorized draft"}</span>
                      <span>{challenge.status}</span>
                    </div>
                    <h2>{challenge.title || "Untitled draft"}</h2>
                    <p>{challenge.summary || "Add a short summary to this challenge."}</p>
                    {challenge.status === "draft" && (
                      <Link to={`/product-arena/host/${challenge._id}/edit`}>Edit draft</Link>
                    )}
                    {challenge.status === "draft" && (
                      <button
                        className="product-arena-secondary-button"
                        onClick={() => performAction(
                          publishProductChallenge,
                          challenge._id,
                          "Challenge published.",
                        )}
                      >
                        Publish
                      </button>
                    )}
                    {challenge.status === "published" && (
                      <Link className="product-arena-secondary-button" to={`/product-arena/host/${challenge._id}/submissions`}>
                        View submissions
                      </Link>
                    )}
                    {challenge.status !== "archived" && (
                      <button
                        className="product-arena-secondary-button"
                        onClick={() => performAction(
                          archiveProductChallenge,
                          challenge._id,
                          "Challenge archived.",
                        )}
                      >
                        Archive
                      </button>
                    )}
                  </article>
                ))}
              </section>
            )}
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
