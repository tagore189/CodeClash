const express = require('express');
const cors = require('cors');
const challengeRoutes = require('./routes/challengeRoutes');
const contestRoutes = require('./routes/contestRoutes');

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/challenges', challengeRoutes);
app.use('/api/contests', contestRoutes);

module.exports = app;
