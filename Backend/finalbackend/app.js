const express = require('express');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const cors = require('cors');

dotenv.config();
const app = express();

app.use(cors());
app.use(express.json());

// Routes
const profileRoutes = require('./routes/profile');
const contactRoutes = require('./routes/contact');
const adminRoutes = require('./routes/admin');
const codeReviewRoutes = require('./routes/codeReview');

app.use('/api/profile', profileRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/code-review', codeReviewRoutes);

mongoose.connect("mongodb://127.0.0.1:27017/myNewDB", {
  useNewUrlParser: true,
  useUnifiedTopology: true
});



const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
});
