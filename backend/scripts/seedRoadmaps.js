require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const { seedRoadmaps } = require('../services/seedData');

async function main() {
  try {
    await connectDB(process.env.MONGO_URI);
    console.log('Roadmaps inserted:', await seedRoadmaps());
  } catch (error) {
    console.error('Roadmap seed failed:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) main();
module.exports = { seedRoadmaps };
