import { isAccountActive } from "./account.js";

// Provisioned outside the app. No user-editable profile field grants access.
export function isSuperAdmin(user) {
  const id = process.env.SUPER_ADMIN_USER_ID;
  return Boolean(id && /^[a-f0-9]{24}$/.test(id) && String(user?._id) === id &&
    user.role === "host" && user.googleId && isAccountActive(user));
}
