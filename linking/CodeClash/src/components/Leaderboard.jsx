import React, { useCallback, useEffect, useState } from "react";
import { useAuthDisplay } from "../context/authDisplay";
import "../styles/Leaderboard.css";
import { getLeaderboard } from "../api/leaderboard";
import { getChallenges } from "../api/challenges";
import { rankEntries, formatSubmittedAt } from "../lib/leaderboard";
import { Badge, Button, Select, Spinner, Alert, EmptyState, ErrorState, Card } from "./ui/components";

export default function Leaderboard() {
  const { status, user } = useAuthDisplay();
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [contests, setContests] = useState([]);
  const [selectedContest, setSelectedContest] = useState("");
  const [leaderboardError, setLeaderboardError] = useState("");
  const [contestError, setContestError] = useState("");

  const fetchLeaderboard = useCallback(async () => {
    try {
      const data = await getLeaderboard();
      setLeaderboardError("");
      setLeaderboard(rankEntries(data, selectedContest));
      setLoading(false);
    } catch {
      setLeaderboardError("Unable to load the leaderboard. Please try again later.");
      setLoading(false);
    }
  }, [selectedContest]);

  const fetchContests = useCallback(async () => {
    try {
      const data = await getChallenges();
      setContests(data || []);
      setContestError("");
      if (data && data.length > 0) {
        setSelectedContest((current) => current || data[0]._id || data[0].id);
      }
    } catch {
      setContestError("Unable to load contests. Please try again later.");
    }
  }, []);

  useEffect(() => {
    fetchContests();
  }, [fetchContests]);

  useEffect(() => {
    if (selectedContest) {
      fetchLeaderboard();
      const interval = setInterval(fetchLeaderboard, 10000);
      return () => clearInterval(interval);
    }
  }, [selectedContest, fetchLeaderboard]);

  const topThree = leaderboard.slice(0, 3);
  const others = leaderboard.slice(3);

  const selectedContestName = selectedContest
    ? contests.find((c) => (c._id || c.id) === selectedContest)?.title || "Contest"
    : "All Contests";

  const isCurrentParticipant = (entry) =>
    status === "authenticated" && user && user.username && entry.username === user.username;

  return (
    <div className="leaderboard-app">
      <main className="leaderboard-main">
        <header className="leaderboard-header">
          <h1 className="leaderboard-title">
            Leaderboard{selectedContest && ` · ${selectedContestName}`}
          </h1>
          <p className="leaderboard-lead">
            Rankings are ordered by score, then by earliest submission on ties.
          </p>
        </header>

        {(contestError || leaderboardError) && (
          <Alert tone="error" role="alert">
            {contestError || leaderboardError}
          </Alert>
        )}

        <div className="leaderboard-controls">
          <div className="cc-filter-group">
            <label htmlFor="leaderboard-contest" className="cc-filter-label">
              Contest
            </label>
            <Select
              id="leaderboard-contest"
              value={selectedContest}
              onChange={(event) => setSelectedContest(event.target.value)}
            >
              <option value="">-- All Contests --</option>
              {contests.map((contest) => (
                <option key={contest._id || contest.id} value={contest._id || contest.id}>
                  {contest.title || contest.name || "Untitled Contest"}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {loading && leaderboard.length === 0 && !contestError && !leaderboardError ? (
          <div className="cc-loading"><Spinner label="Loading leaderboard" />Loading leaderboard...</div>
        ) : leaderboard.length === 0 && selectedContest ? (
          <EmptyState title="No submissions yet for this contest">
            <p>Be the first to compete!</p>
          </EmptyState>
        ) : leaderboard.length === 0 ? (
          <EmptyState title="No leaderboard data available yet">
            <p>Submissions will appear here once challenges are graded.</p>
          </EmptyState>
        ) : (
          <>
            <section className="leaderboard-podium" aria-label="Top three">
              <h2 className="visually-hidden">Top three</h2>
              <div className="podium">
                {topThree.length > 0 && (
                  <div className="podium-box gold">
                    <div className="avatar">{topThree[0].username ? topThree[0].username[0].toUpperCase() : "?"}</div>
                    <div className="position">1</div>
                    <div className="score">
                      {topThree[0].username}
                      {isCurrentParticipant(topThree[0]) && <span className="cc-you">(you)</span>}
                      <br />
                      {topThree[0].score ?? 0} pts
                    </div>
                    <span className="trophy">&#127942;</span>
                    <Badge data-status={topThree[0].status}>{topThree[0].status}</Badge>
                  </div>
                )}
                {topThree.length > 1 && (
                  <div className="podium-box silver">
                    <div className="avatar">{topThree[1].username ? topThree[1].username[0].toUpperCase() : "?"}</div>
                    <div className="position">2</div>
                    <div className="score">
                      {topThree[1].username}
                      {isCurrentParticipant(topThree[1]) && <span className="cc-you">(you)</span>}
                      <br />
                      {topThree[1].score ?? 0} pts
                    </div>
                    <Badge data-status={topThree[1].status}>{topThree[1].status}</Badge>
                  </div>
                )}
                {topThree.length > 2 && (
                  <div className="podium-box bronze">
                    <div className="avatar">{topThree[2].username ? topThree[2].username[0].toUpperCase() : "?"}</div>
                    <div className="position">3</div>
                    <div className="score">
                      {topThree[2].username}
                      {isCurrentParticipant(topThree[2]) && <span className="cc-you">(you)</span>}
                      <br />
                      {topThree[2].score ?? 0} pts
                    </div>
                    <Badge data-status={topThree[2].status}>{topThree[2].status}</Badge>
                  </div>
                )}
              </div>
            </section>

            <Card title="Ranking" className="cc-ranking-card">
              <table className="leaderboard-table" aria-label="Ranking table">
                <caption className="visually-hidden">Challenge ranking</caption>
                <thead>
                  <tr>
                    <th scope="col">Rank</th>
                    <th scope="col">Participant</th>
                    <th scope="col">Score</th>
                    <th scope="col">Status</th>
                    <th scope="col">Challenge</th>
                    <th scope="col">Submitted</th>
                  </tr>
                </thead>
                <tbody>
                  {others.map((entry, idx) => {
                    const rank = idx + 4;
                    const current = isCurrentParticipant(entry);
                    return (
                      <tr key={entry._id || entry.challengeTitle || idx} className={current ? "cc-current-row" : ""}>
                        <td data-label="Rank">{rank}</td>
                        <td data-label="Participant">
                          {entry.username}
                          {current && <span className="cc-you">(you)</span>}
                        </td>
                        <td data-label="Score">{entry.score ?? 0}</td>
                        <td data-label="Status">
                          <Badge data-status={entry.status}>{entry.status}</Badge>
                        </td>
                        <td data-label="Challenge">{entry.challengeTitle || "Untitled"}</td>
                        <td data-label="Submitted">{formatSubmittedAt(entry.submittedAt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Card>
          </>
        )}
      </main>
    </div>
  );
}
