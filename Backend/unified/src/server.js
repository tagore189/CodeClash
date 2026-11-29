import mongoose from "mongoose";
import { getConfig } from "./config.js";
import { createUnifiedServer } from "./appServer.js";

import User from "./models/User.js";
import OAuthTransaction from "./models/OAuthTransaction.js";
import ProductChallenge from "./modules/productArena/models/ProductChallenge.js";
import ProductEnrollment from "./modules/productArena/models/ProductEnrollment.js";
import ProductEvaluation from "./modules/productArena/models/ProductEvaluation.js";
import EvaluationJob from "./modules/productArena/models/EvaluationJob.js";
import RepositoryInspectionEvidence from "./modules/productArena/models/RepositoryInspectionEvidence.js";
import EvaluationQuota from "./modules/productArena/models/EvaluationQuota.js";
import ChallengeAiQuota from "./modules/productArena/models/ChallengeAiQuota.js";
import { startAfterProductArenaIndexes } from "./modules/productArena/services/productArenaStartup.js";
import { startEvaluationWorker } from "./modules/productArena/services/evaluationWorker.js";

const config = getConfig();
const {
  app,
  server,
  io,
  shutDown,
  isShuttingDown,
  setEvaluationWorker,
} = createUnifiedServer({ config });

const MONGO_URI = config.mongoUri;
const PORT = config.port;

mongoose
  .connect(MONGO_URI)
  .then(async () => {
    console.log("✅ MongoDB connected (unified)");
    try {
      await User.syncIndexes();
      console.log("🔧 User indexes synced");
      await OAuthTransaction.createIndexes();
      console.log("🔧 OAuth transaction indexes created");
    } catch (e) {
      console.error("Index sync error:", e.message);
    }
    try {
      await startAfterProductArenaIndexes({
        ProductChallengeModel: ProductChallenge,
        ProductEnrollmentModel: ProductEnrollment,
        ProductEvaluationModel: ProductEvaluation,
        EvaluationJobModel: EvaluationJob,
        RepositoryInspectionEvidenceModel: RepositoryInspectionEvidence,
        EvaluationQuotaModel: EvaluationQuota,
        ChallengeAiQuotaModel: ChallengeAiQuota,
        startServer: () => {
          server.listen(
            PORT,
            () => console.log(`🚀 Unified backend with WebSocket at http://localhost:${PORT}`),
          );
          setEvaluationWorker(startEvaluationWorker(config.productArenaEvaluationWorker));
        },
      });
    } catch (error) {
      console.error("Product Arena index creation failed; server will not start:", error.message);
      process.exit(1);
    }
  })
  .catch((err) => {
    console.error("❌ MongoDB error:", err.message);
    process.exit(1);
  });

process.once("SIGTERM", () => shutDown("SIGTERM"));
process.once("SIGINT", () => shutDown("SIGINT"));

export { app, server, io, shutDown, isShuttingDown };
