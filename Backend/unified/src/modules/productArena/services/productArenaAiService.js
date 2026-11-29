import { randomUUID } from "node:crypto";
import { getConfig } from "../../../config.js";
import ProductChallenge from "../models/ProductChallenge.js";
import { createAiProvider } from "../ai/provider.js";
import { buildGenerationPrompt, buildImprovementPrompt } from "../ai/prompt.js";
import { parseAiChallengeOutput } from "../ai/output.js";
import { updateHostDraft } from "./productChallengeService.js";
import { assertHostAiUsageAllowed, requireHostIdentity } from "./aiQuotaService.js";

const proposalStore = new Map();
const PROPOSAL_TTL_MS = 15 * 60 * 1000;

let providerOverride;
export function setProductArenaAiProviderForTests(provider) { providerOverride = provider; }

function provider() { return providerOverride || createAiProvider(getConfig().productArenaAi); }

async function createOutput(prompt, hostId) {
  await assertHostAiUsageAllowed(hostId, "challenge");
  const response = await provider().generate({ prompt });
  return parseAiChallengeOutput(response);
}

export async function generateAiDraft(hostId, request) {
  requireHostIdentity(hostId);
  const content = await createOutput(buildGenerationPrompt(request), hostId);
  // Lifecycle fields are authored here, never accepted from an AI response.
  return ProductChallenge.create({ ...content, createdBy: hostId, sourceMode: "ai", status: "draft" });
}

export async function proposeAiImprovement(id, hostId, request) {
  requireHostIdentity(hostId);
  const draft = await ProductChallenge.findOne({ _id: id, createdBy: hostId, status: "draft" });
  if (!draft) return null;
  const content = await createOutput(buildImprovementPrompt(
    Object.fromEntries(Object.keys(draft.toObject ? draft.toObject() : draft)
      .filter((key) => !["createdBy", "status", "sourceMode", "revision", "coordinationVersion", "_id", "createdAt", "updatedAt", "publishedAt", "__v"].includes(key))
      .map((key) => [key, draft[key]])), request), hostId);
  const proposalId = randomUUID();
  const expectedRevision = Number.isSafeInteger(draft.revision) ? draft.revision : 0;
  proposalStore.set(proposalId, { id: String(id), hostId: String(hostId), content, expectedRevision, expiresAt: Date.now() + PROPOSAL_TTL_MS });
  return { proposalId, expectedRevision, content };
}

export async function acceptAiImprovement(id, hostId, proposalId, expectedRevision) {
  const proposal = proposalStore.get(proposalId);
  proposalStore.delete(proposalId);
  if (!proposal || proposal.expiresAt < Date.now() || proposal.id !== String(id) || proposal.hostId !== String(hostId) || proposal.expectedRevision !== expectedRevision) {
    return { invalidProposal: true };
  }
  return updateHostDraft(id, hostId, expectedRevision, proposal.content);
}
