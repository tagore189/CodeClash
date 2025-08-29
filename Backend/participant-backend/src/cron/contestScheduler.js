const cron = require('node-cron');
const Contest = require('../models/contestModel');

cron.schedule('*/5 * * * *', async () => { // every 5 mins check status
  const now = new Date();
  try {
    const contests = await Contest.find();

    for (const contest of contests) {
      if (contest.startDate <= now && contest.endDate >= now && contest.status !== 'active') {
        contest.status = 'active';
        await contest.save();
        console.log(`🚀 Contest "${contest.name}" is now active`);
      } else if (contest.endDate < now && contest.status !== 'ended') {
        contest.status = 'ended';
        await contest.save();
        console.log(`🏁 Contest "${contest.name}" has ended`);
      }
    }
  } catch (err) {
    console.error('Error updating contest statuses:', err.message);
  }
});
