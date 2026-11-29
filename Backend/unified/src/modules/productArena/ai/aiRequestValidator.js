const MAX_TEXT = 4000;
const fields = ["topic", "description", "difficulty", "category", "targetSkillLevel", "specialRequirements"];
const listFields = ["preferredTechnologies", "restrictedTechnologies"];

function validText(value, required = false) {
  return (!required && value === undefined) || (typeof value === "string" && value.trim().length > 0 && value.length <= MAX_TEXT);
}

export function validateGenerationRequest(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return "Request body must be an object";
  const allowed = new Set([...fields, ...listFields, "expectedDurationHours"]);
  const unsupported = Object.keys(body).find((key) => !allowed.has(key));
  if (unsupported) return `Unsupported AI generation field: ${unsupported}`;
  if (!validText(body.topic, true) || !validText(body.description, true)) return "topic and description are required text fields of at most 4000 characters";
  if (body.difficulty !== undefined && !["Beginner", "Intermediate", "Advanced"].includes(body.difficulty)) return "difficulty must be Beginner, Intermediate, or Advanced";
  if (body.expectedDurationHours !== undefined && (!Number.isInteger(body.expectedDurationHours) || body.expectedDurationHours < 1 || body.expectedDurationHours > 1000)) return "expectedDurationHours must be an integer between 1 and 1000";
  for (const field of fields.filter((field) => !["topic", "description", "difficulty"].includes(field))) if (!validText(body[field])) return `${field} must be text of at most 4000 characters`;
  for (const field of listFields) if (body[field] !== undefined && (!Array.isArray(body[field]) || body[field].length > 30 || body[field].some((value) => !validText(value, true) || value.length > 500))) return `${field} must be an array of at most 30 short strings`;
  return null;
}

export function validateImprovementRequest(body) {
  if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).some((key) => key !== "instructions")) return "Only improvement instructions are supported";
  return validText(body.instructions, true) ? null : "instructions are required text of at most 4000 characters";
}
