import {purgeDueAccounts} from "./routes/admin.js";
import mongoose from "mongoose";
import { getConfig } from "./config.js";
import { createUnifiedServer } from "./appServer.js";
import { logSafeError } from "./middleware/safeErrors.js";

import User from "./models/User.js";
import OAuthTransaction from "./models/OAuthTransaction.js";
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
    const clean=()=>purgeDueAccounts().catch(e=>logSafeError(null,e,"account_cleanup_failed"));
    clean();
    setInterval(clean,3600000).unref();
    try {
      await User.syncIndexes();
      console.log("🔧 User indexes synced");
      await OAuthTransaction.createIndexes();
      console.log("🔧 OAuth transaction indexes created");
    } catch (e) {
      logSafeError(null, e, "database_index_sync_failed");
    }
    if (config.productArenaEnabled) {
      try {
        const [
          { default: ProductChallenge },
          { default: ProductEnrollment },
          { default: ProductEvaluation },
          { default: EvaluationJob },
          { default: RepositoryInspectionEvidence },
          { default: EvaluationQuota },
          { default: ChallengeAiQuota },
          { startAfterProductArenaIndexes },
          { startEvaluationWorker },
        ] = await Promise.all([
          import("./modules/productArena/models/ProductChallenge.js"),
          import("./modules/productArena/models/ProductEnrollment.js"),
          import("./modules/productArena/models/ProductEvaluation.js"),
          import("./modules/productArena/models/EvaluationJob.js"),
          import("./modules/productArena/models/RepositoryInspectionEvidence.js"),
          import("./modules/productArena/models/EvaluationQuota.js"),
          import("./modules/productArena/models/ChallengeAiQuota.js"),
          import("./modules/productArena/services/productArenaStartup.js"),
          import("./modules/productArena/services/evaluationWorker.js"),
        ]);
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
              "0.0.0.0",
              () => console.log(`🚀 Unified backend with WebSocket at http://localhost:${PORT}`),
            );
            setEvaluationWorker(startEvaluationWorker(config.productArenaEvaluationWorker));
          },
        });
      } catch (error) {
        logSafeError(null, error, "product_arena_startup_failed");
        process.exit(1);
      }
    } else {
      server.listen(
        PORT,
        "0.0.0.0",
        () => console.log(`🚀 Unified backend with WebSocket at http://localhost:${PORT}`),
      );
    }
  })
  .catch((error) => {
    logSafeError(null, error, "mongodb_connection_failed");
    process.exit(1);
  });

process.once("SIGTERM", () => shutDown("SIGTERM"));
process.once("SIGINT", () => shutDown("SIGINT"));

export { app, server, io, shutDown, isShuttingDown };
