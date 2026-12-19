const mongoose = require('mongoose');

/**
 * Connect to MongoDB using MONGODB_URI from environment variables.
 */
async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('Missing MONGODB_URI in .env');
  }
  await mongoose.connect(uri);
  console.log('Connected to MongoDB');
}

module.exports = { connectDB };
