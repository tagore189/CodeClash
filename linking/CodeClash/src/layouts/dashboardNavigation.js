export function getDashboardNavigation(role) {
  if (role === "host") {
    return [
      { label: "Host dashboard", to: "/host", icon: "layout" },
      { label: "Challenges", to: "/prompt", icon: "code" },
      { label: "Battle Arena", to: "/arena", icon: "code" },
      { label: "Live monitoring", to: "/monitor", icon: "activity" },
      { label: "Results and grading", to: "/leaderboard/host", icon: "trophy" },
      { label: "Profile", to: "/profile", icon: "user" },
    ];
  }
  if (role === "participant") {
    return [
      { label: "Challenges", to: "/prompt", icon: "code" },
      { label: "Battle Arena", to: "/arena", icon: "code" },
      { label: "My progress", to: "/performance", icon: "activity" },
      { label: "Leaderboard", to: "/leaderboard", icon: "trophy" },
      { label: "Profile", to: "/profile", icon: "user" },
    ];
  }
  return [];
}

export function getWorkspaceTitle(pathname) {
  return pathname.startsWith("/compiler/") ? "Competition workspace" : "Live monitoring";
}
