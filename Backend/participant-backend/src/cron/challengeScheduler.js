const cron = require('node-cron');
const Challenge = require('../models/challengeModel');
const pickRandomChallenge = require('../utils/pickRandomChallenge');

// Every Monday at 00:00 — replace with desired schedule
cron.schedule('0 0 * * 1', async () => {
  try {
    const challenges = await Challenge.find();
    const weeklyChallenge = pickRandomChallenge(challenges, 1)[0];
    console.log('📢 New Weekly Challenge:', weeklyChallenge.title);
    // You could store this in a "CurrentChallenge" collection if needed
  } catch (err) {
    console.error('Error selecting weekly challenge:', err.message);
  }
});
