export function locked(challenge, now = Date.now()) {
  return challenge.revealAt && new Date(challenge.revealAt).getTime() > now;
}
export function publicChallenge(item) {
  if (!locked(item)) return item;
  const { _id, title, difficulty, createdBy, end, revealAt } = item;
  return { _id, title, difficulty, createdBy, end, revealAt, locked: true };
}
