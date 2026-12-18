import React from "react";
import { createRoot } from "react-dom/client";
import ExecutablePreview from "../src/components/ExecutablePreview.jsx";
import { loadFeatureConfig } from "../src/featureConfig.js";

await loadFeatureConfig();
createRoot(document.getElementById("root")).render(
  <ExecutablePreview title="Security test preview" document={window.__TEST_DOCUMENT || "<p>Preview ready</p>"} />,
);
