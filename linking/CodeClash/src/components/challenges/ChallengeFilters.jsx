import { difficulties, difficultyLabel } from "../../lib/difficulty";
import { useEffect, useCallback, useMemo, useState } from "react";
import { Input, Label, Select } from "../ui/components";

const LEVELS = ["All", ...difficulties];

// Search, difficulty and level filters over challenge data provided by the API.
export function ChallengeFilters({ challenges, onFilterChange }) {
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("All");

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return challenges.filter((challenge) => {
      const matchSearch =
        !term ||
        String(challenge.title || "").toLowerCase().includes(term) ||
        String(challenge.description || "").toLowerCase().includes(term);
      const matchLevel = level === "All" || difficultyLabel(challenge.difficulty || challenge.level) === level;
      return matchSearch && matchLevel;
    });
  }, [challenges, search, level]);

  const handleSearch = useCallback((event) => setSearch(event.target.value), []);
  const handleLevel = useCallback((event) => setLevel(event.target.value), []);

  useEffect(() => { onFilterChange(filtered); }, [onFilterChange, filtered]);

  return (
    <div className="cc-challenge-filters">
      <div className="cc-filter-group">
        <Label htmlFor="cc-challenge-search">Search challenges</Label>
        <Input
          id="cc-challenge-search"
          placeholder="Search by title or description"
          value={search}
          onChange={handleSearch}
        />
      </div>
      <div className="cc-filter-group">
        <Label htmlFor="cc-challenge-level">Contest difficulty</Label>
        <Select id="cc-challenge-level" value={level} onChange={handleLevel}>
          {LEVELS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Select>
      </div>
      <p className="cc-filter-count">{filtered.length} challenge{filtered.length === 1 ? "" : "s"} matched</p>
    </div>
  );
}
