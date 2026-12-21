import React, { useEffect } from "react";
import { Routes, Route } from "react-router-dom";
import { loadFeatureConfig, useFeatureConfig } from "./featureConfig";
import { getCsrfToken } from "./api/csrf";

// Components
import Home from "./components/Home";
import Login from "./components/Login";
import Signup from "./components/Signup";
import Host from "./components/Host";
import PromptPage from "./components/PromptPage";
import Compiler from "./components/Compiler";
import Leaderboard from "./components/Leaderboard";
import ContactPage from "./components/ContactUs";
import TermsAndConditions from "./components/TermsAndConditions";
import AboutPage from "./components/AboutUs";
import ProfilePage from "./components/ProfileSettings";
import LeaderboardHost from "./components/LeaderboardHost";
import Monitor from "./components/Monitor";
import GoogleCallback from "./components/GoogleCallback";
import GitHubCallback from "./components/GitHubCallback";
import DesignSystemShowcase from "./components/ui/DesignSystemShowcase";
import ProductArenaLanding from "./components/productArena/ProductArenaLanding";
import ProductChallengeDetail from "./components/productArena/ProductChallengeDetail";
import ProductArenaHost from "./components/productArena/ProductArenaHost";
import ProductChallengeForm from "./components/productArena/ProductChallengeForm";
import ProductSubmission from "./components/productArena/ProductSubmission";
import ProductArenaHostSubmissions from "./components/productArena/ProductArenaHostSubmissions";
 

export default function App() {
  const featureConfig = useFeatureConfig();

  useEffect(() => {
    loadFeatureConfig();
    getCsrfToken().catch(() => {});
  }, []);

  const productArenaElement = (enabledElement) => {
    if (!featureConfig.resolved) return null;
    if (!featureConfig.productArenaEnabled) {
      return (
        <main role="main" style={{ minHeight: "60vh", padding: "2rem", textAlign: "center" }}>
          <h1>Product Arena unavailable</h1>
          <p>This feature is not enabled for the current deployment.</p>
        </main>
      );
    }
    return enabledElement;
  };

  return (
    <Routes>
      {import.meta.env.DEV && <Route path="/__design-system" element={<DesignSystemShowcase />} />}
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/auth/callback" element={<GoogleCallback />} />
      <Route path="/auth/google/callback" element={<GoogleCallback />} />
      <Route path="/auth/github/callback" element={<GitHubCallback />} />
      <Route path="/host" element={<Host />} />
      <Route path="/prompt" element={<PromptPage />} />
      <Route path="/compiler/:challengeId" element={<Compiler />} />
      <Route path="/leaderboard" element={<Leaderboard />} />
      <Route path="/leaderboard/host" element={<LeaderboardHost />} />
      <Route path="/leaderboard/:level" element={<LeaderboardHost />} />
      <Route path="/monitor/:challengeId" element={<Monitor />} />
      <Route path="/monitor" element={<Monitor />} /> {/* Show all submissions if no ID */} 
      <Route path="/contact" element={<ContactPage />} />
      <Route path="/terms" element={<TermsAndConditions />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="/profile" element={<ProfilePage />} />
      <Route path="/product-arena" element={productArenaElement(<ProductArenaLanding />)} />
      <Route path="/product-arena/host" element={productArenaElement(<ProductArenaHost />)} />
      <Route path="/product-arena/host/new" element={productArenaElement(<ProductChallengeForm />)} />
      <Route path="/product-arena/host/:id/edit" element={productArenaElement(<ProductChallengeForm />)} />
      <Route path="/product-arena/:id" element={productArenaElement(<ProductChallengeDetail />)} />
      <Route path="/product-arena/:id/submit" element={productArenaElement(<ProductSubmission />)} />
      <Route path="/product-arena/host/:id/submissions" element={productArenaElement(<ProductArenaHostSubmissions />)} />
    </Routes>
  );
}
