const express = require('express');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const logger = require('./middleware/logging');
const URL = require('./models/URL');
const generateShortcode = require('./utils/shortcodeGenerator');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/url-shortener';

// Connect to MongoDB
mongoose.connect(MONGODB_URI)
  .then(() => console.log('Connected to MongoDB'))
  .catch(err => console.error('Could not connect to MongoDB...', err));

// Middleware
app.use(express.json());
app.use(logger);

// Endpoint for redirection
app.get('/:shortcode', async (req, res) => {
  const { shortcode } = req.params;

  try {
    const urlDoc = await URL.findOne({ shortcode });

    if (!urlDoc) {
      return res.status(404).json({ error: 'Shortcode not found' });
    }

    if (urlDoc.expiresAt < new Date()) {
      return res.status(410).json({ error: 'Link has expired' });
    }

    // Redirect the user
    res.redirect(301, urlDoc.originalUrl);

    // This is where you would capture click data, like referrer and location
    // The database model is ready, but the logic to get a user's location
    // and referrer would require additional libraries or a more advanced setup.
    // For this example, we'll just focus on the core functionality.

  } catch (error) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// API endpoint for creating a short URL
app.post('/shorturls', async (req, res) => {
  const { url, validity, shortcode } = req.body;

  if (!url) {
    return res.status(400).json({ error: 'URL is a required field' });
  }

  let generatedShortcode = shortcode;
  if (!generatedShortcode) {
    generatedShortcode = generateShortcode();
  }

  const validityMinutes = validity || 30;
  const expiresAt = new Date(new Date().getTime() + validityMinutes * 60000);

  try {
    const newURL = new URL({
      originalUrl: url,
      shortcode: generatedShortcode,
      expiresAt: expiresAt,
    });
    await newURL.save();

    const fullShortlink = `${req.protocol}://${req.get('host')}/${generatedShortcode}`;

    res.status(201).json({
      shortlink: fullShortlink,
      expiry: expiresAt.toISOString(),
    });

  } catch (error) {
    if (error.code === 11000) { // MongoDB duplicate key error for shortcode collision
      return res.status(409).json({ error: 'Shortcode already exists' });
    }
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// API endpoint for retrieving statistics
app.get('/shorturls/:shortcode', async (req, res) => {
  const { shortcode } = req.params;

  try {
    const urlDoc = await URL.findOne({ shortcode });

    if (!urlDoc) {
      return res.status(404).json({ error: 'Shortcode not found' });
    }

    const stats = {
      totalClicks: urlDoc.clicks.length,
      originalUrl: urlDoc.originalUrl,
      createdAt: urlDoc.createdAt,
      expiresAt: urlDoc.expiresAt,
      clickData: urlDoc.clicks,
    };

    res.status(200).json(stats);
  } catch (error) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});