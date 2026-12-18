export function isAccountActive(user, decoded) {
  if (!user) return false;
  if (user.disabled === true || user.isActive === false || user.status === "disabled" || user.status === "suspended") {
    return false;
  }
  if (
    decoded?.tokenVersion !== undefined &&
    user.tokenVersion !== undefined &&
    decoded.tokenVersion !== user.tokenVersion
  ) {
    return false;
  }
  return true;
}
