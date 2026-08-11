const express = require('express');
const cors = require('cors');
const path = require('path');
const bodyParser = require('express').json;
const authModule = require('./auth');
const moodRouter = require('./mood');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(bodyParser());

// API routes
app.use('/auth', authModule.router);
app.use('/mood', moodRouter);

// Serve frontend static files (the frontend folder)
const frontendPath = path.join(__dirname, '..', 'frontend');
app.use(express.static(frontendPath));

// For SPA: fallback to index.html
app.get('*', (req, res) => {
  res.sendFile(path.join(frontendPath, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});