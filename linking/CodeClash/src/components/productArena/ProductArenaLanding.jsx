import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Header from "../../Shared/Header";
import Footer from "../../Shared/Footer";
import {
  getMyProductEnrollments,
  getProductChallenges,
} from "../../api/productArena";
import "./productArena.css";

function getErrorMessage(error) {
  return error.response?.data?.message || "Unable to load Product Arena data.";
}

export default function ProductArenaLanding() {
  const [challenges, setChallenges] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const isParticipant = localStorage.getItem("loggedIn") === "true" &&
    localStorage.getItem("userType") === "participant";

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const items = await getProductChallenges();
        if (active) setChallenges(items);
        if (isParticipant) {
          try {
            const ownEnrollments = await getMyProductEnrollments();
            if (active) setEnrollments(ownEnrollments);
          } catch (enrollmentError) {
            if (active) setError(getErrorMessage(enrollmentError));
          }
        }
      } catch (loadError) {
        if (active) setError(getErrorMessage(loadError));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [isParticipant]);

  return (
    <div className="product-arena-page">
      <Header />
      <main className="product-arena-content">
        <section className="product-arena-hero">
          <p className="product-arena-eyebrow">A new way to build</p>
          <h1>CODECLASH Product Arena</h1>
          <p>Discover product challenges and turn real problems into complete products.</p>
          {localStorage.getItem("userType") === "host" &&
            localStorage.getItem("loggedIn") === "true" && (
              <Link className="product-arena-button" to="/product-arena/host">
                Manage your challenges
              </Link>
            )}
        </section>

        {error && <p className="product-arena-message error" role="alert">{error}</p>}
        {loading ? (
          <p className="product-arena-message" role="status">Loading Product Arena challenges…</p>
        ) : challenges.length === 0 ? (
          <p className="product-arena-message">No published product challenges yet.</p>
        ) : (
          <section className="product-arena-grid" aria-label="Published product challenges">
            {challenges.map((challenge) => (
              <article className="product-arena-card" key={challenge._id}>
                <div className="product-arena-card-meta">
                  <span>{challenge.category}</span>
                  <span>{challenge.difficulty}</span>
                </div>
                <h2>{challenge.title}</h2>
                <p>{challenge.summary}</p>
                <p className="product-arena-duration">
                  Expected duration: {challenge.expectedDurationHours} hours
                </p>
                <Link to={`/product-arena/${challenge._id}`}>View challenge</Link>
              </article>
            ))}
          </section>
        )}

        {isParticipant && (
          <section className="product-arena-enrollments">
            <h2>My enrollments</h2>
            {enrollments.length === 0 ? (
              <p>You are not enrolled in any product challenges yet.</p>
            ) : (
              <ul>
                {enrollments.map((enrollment) => (
                  <li key={enrollment._id}>
                    <Link to={`/product-arena/${enrollment.challenge?._id}`}>
                      {enrollment.challenge?.title || "Product challenge"}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
