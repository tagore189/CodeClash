import API_BASES, { legacyAuthHeaders } from "../api/apiConfig.js";
import { csrfHeaders } from "../api/csrf.js";

// Deletes the current user's avatar through the authenticated, CSRF-protected
// DELETE /api/profile/avatar endpoint. Cloudinary cleanup is owned by the
// backend; this helper only issues the request and normalizes the response.
export async function deleteProfileAvatar({ fetchImpl = fetch } = {}) {
  const response = await fetchImpl(`${API_BASES.codeclash}/profile/avatar`, {
    method: "DELETE",
    headers: { ...(await csrfHeaders()), ...legacyAuthHeaders() },
    credentials: "include",
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    const error = new Error(errorData.error || "Failed to remove avatar");
    error.status = response.status;
    throw error;
  }

  return response.json();
}
