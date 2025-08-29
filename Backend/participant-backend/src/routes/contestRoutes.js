const express = require('express');
const router = express.Router();
const { createContest, getContests, getActiveContests } = require('../controllers/contestController');

router.post('/', createContest);
router.get('/', getContests);
router.get('/active', getActiveContests);

module.exports = router;
