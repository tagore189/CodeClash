module.exports = function pickRandomChallenge(challenges, count = 1) {
  const shuffled = [...challenges].sort(() => 0.5 - Math.random());
  return shuffled.slice(0, count);
};
