import { useAuthDisplay } from "../context/authDisplay";
import "../styles/challenges.css";
// src/pages/PromptPage.jsx
import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/PromptPage.css";
import { getChallenges } from "../api/challenges";
import {
  ChallengeCard,
  ChallengeFilters,
  ChallengeStatus,
  ChallengeDeadline,
  DifficultyBadge,
} from "./challenges";
import { Alert, EmptyState, ErrorState, Spinner } from "./ui/components";

export default function PromptPage() {
  const navigate = useNavigate();
  const [challenges, setChallenges] = useState([]);
  const [filteredChallenges, setFilteredChallenges] = useState([]);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const isLoggedIn = useAuthDisplay().status === "authenticated";

  const fetchChallenges = useCallback(async () => {
    try {

      const data = await getChallenges(); // returns array of challenges
      setChallenges(Array.isArray(data) ? data : []);
      setLoadError("");
    } catch {
      setLoadError("Unable to load challenges. Please try again later.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchChallenges();
    // Refresh every 5s (preserved polling behavior)
    const interval = setInterval(fetchChallenges, 5000);
    return () => clearInterval(interval);
  }, [fetchChallenges]);



  const handleFilterChange = useCallback((filtered) => {
    setFilteredChallenges(filtered);
  }, []);

  const isCompetitionEnded = (endTime) => {
    if (!endTime) return false;
    return new Date(endTime).getTime() <= Date.now();
  };

  const handleJoinClick = (challengeId, level, endTime) => {
    if (isCompetitionEnded(endTime)) {
      alert("This competition has ended. You cannot join it anymore.");
      return;
    }
    if (!isLoggedIn) {
      alert("Please log in or sign up to join a challenge.");
      try {
        localStorage.setItem("postAuthRedirect", "/prompt");
      } catch {
        // ignore storage errors
      }
      navigate("/login");
      return;
    }
    navigate(`/compiler/${challengeId}`, { state: { level } });
  };

  const pageTitle = "Challenges";

  return (
    <main className="prompt-page">
      <div className="page-wrapper">
        <header className="page-header">
          <h1 className="page-title">{pageTitle}</h1>
          <p className="page-lead">
            Browse available challenges, choose a level and join a competition.
          </p>
        </header>

        {loadError && <ErrorState title="Unable to load challenges">{loadError}</ErrorState>}

        {loading && filteredChallenges.length === 0 && !loadError ? (
          <div className="cc-loading"><Spinner label="Loading challenges" />Loading challenges...</div>
        ) : null}

        {!loading && !loadError && (
          <>
            <ChallengeFilters
              challenges={challenges}
              onFilterChange={handleFilterChange}
            />

            {filteredChallenges.length === 0 ? (
              <EmptyState title="No challenges matched">
                <p>Try All difficulties. The filter uses the host’s contest difficulty, independent of your entry level.</p>
              </EmptyState>
            ) : (
              <section className="cc-challenge-list" aria-label="Available challenges">
                {filteredChallenges.map((challenge) => (
                  <ChallengeCard
                    key={challenge._id}
                    challenge={challenge}
                    isLoggedIn={isLoggedIn}
                    onJoin={handleJoinClick}
                  />
                ))}
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
