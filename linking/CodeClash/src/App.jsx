import { lazy } from "react";
const Performance = lazy(()=>import("./components/Performance"));
const Arena = lazy(()=>import("./components/Arena"));
import { useEffect } from "react";
import { Route, Routes } from "react-router-dom";
import { getCsrfToken } from "./api/csrf";
import { AuthDisplayProvider } from "./context/AuthDisplayContext";
import {
  ApplicationShellBoundary,
  AuthLayout,
  DashboardLayout,
  NotFoundPage,
  PublicLayout,
  WorkspaceLayout,
} from "./layouts/ApplicationLayouts";
import { lazyPages } from "./layouts/lazyPages";
import { loadFeatureConfig, useFeatureConfig } from "./featureConfig";
import DesignSystemShowcase from "./components/ui/DesignSystemShowcase";

const {
  AccountAccess, Admin, Home, Login, Signup, Host, PromptPage, Compiler, Leaderboard, ContactPage,
  TermsAndConditions, AboutPage, ProfilePage, LeaderboardHost, Monitor,
  GoogleCallback, GitHubCallback, ProductArenaLanding, ProductChallengeDetail,
  ProductArenaHost, ProductChallengeForm, ProductSubmission, ProductArenaHostSubmissions,
} = lazyPages;

export default function App() {
  const featureConfig = useFeatureConfig();

  useEffect(() => {
    loadFeatureConfig();
    getCsrfToken().catch(() => {});
  }, []);

  const productArenaElement = (enabledElement) => {
    if (!featureConfig.resolved) return null;
    if (!featureConfig.productArenaEnabled) {
      return <main className="cc-feature-unavailable" role="main"><h1>Product Arena unavailable</h1><p>This feature is not enabled for the current deployment.</p></main>;
    }
    return enabledElement;
  };

  return <AuthDisplayProvider><ApplicationShellBoundary><Routes>
    {import.meta.env.DEV && <Route path="/__design-system" element={<DesignSystemShowcase />} />}

    <Route element={<PublicLayout />}>
      <Route path="/" element={<Home />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="/contact" element={<ContactPage />} />
      <Route path="/terms" element={<TermsAndConditions />} />
    </Route>

    <Route element={<AuthLayout />}>
      <Route path="/login" element={<Login />} />
      <Route path="/account-access" element={<AccountAccess />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/auth/callback" element={<GoogleCallback />} />
      <Route path="/auth/google/callback" element={<GoogleCallback />} />
      <Route path="/auth/github/callback" element={<GitHubCallback />} />
    </Route>

    <Route element={<DashboardLayout />}>
      <Route path="/admin" element={<Admin />} />
      <Route path="/performance" element={<Performance />} />
      <Route path="/arena" element={<Arena />} />
      <Route path="/host" element={<Host />} />
      <Route path="/prompt" element={<PromptPage />} />
      <Route path="/leaderboard" element={<Leaderboard />} />
      <Route path="/leaderboard/host" element={<LeaderboardHost />} />
      <Route path="/leaderboard/:level" element={<LeaderboardHost />} />
      <Route path="/profile" element={<ProfilePage />} />
      <Route path="/product-arena" element={productArenaElement(<ProductArenaLanding />)} />
      <Route path="/product-arena/host" element={productArenaElement(<ProductArenaHost />)} />
      <Route path="/product-arena/host/new" element={productArenaElement(<ProductChallengeForm />)} />
      <Route path="/product-arena/host/:id/edit" element={productArenaElement(<ProductChallengeForm />)} />
      <Route path="/product-arena/:id" element={productArenaElement(<ProductChallengeDetail />)} />
      <Route path="/product-arena/:id/submit" element={productArenaElement(<ProductSubmission />)} />
      <Route path="/product-arena/host/:id/submissions" element={productArenaElement(<ProductArenaHostSubmissions />)} />
    </Route>

    <Route element={<WorkspaceLayout />}>
      <Route path="/compiler/:challengeId" element={<Compiler />} />
      <Route path="/monitor/:challengeId" element={<Monitor />} />
      <Route path="/monitor" element={<Monitor />} />
    </Route>

    <Route path="*" element={<NotFoundPage />} />
  </Routes></ApplicationShellBoundary></AuthDisplayProvider>;
}
