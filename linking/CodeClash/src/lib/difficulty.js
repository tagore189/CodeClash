export const difficulties = ["Beginner", "Intermediate", "Advanced"];

// Older contests can still carry the original difficulty names.
const legacy = new Map([["Easy", "Beginner"], ["Medium", "Intermediate"], ["Hard", "Advanced"]]);

export function difficultyLabel(value) {
  return legacy.get(value) ?? value;
}
