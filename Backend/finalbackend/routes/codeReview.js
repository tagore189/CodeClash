const express = require('express');
const router = express.Router();

// Dummy code review storage
let reviews = [];

// Get all code reviews
router.get('/', (req, res) => {
    res.json(reviews);
});

// Submit code review
router.post('/', (req, res) => {
    reviews.push(req.body);
    res.json({ message: 'Code review submitted', review: req.body });
});

module.exports = router;
