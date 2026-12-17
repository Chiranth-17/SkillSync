require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const { seedDatabase } = require('../services/seedData');

async function main() {
  try {
    await connectDB(process.env.MONGO_URI);
    await seedDatabase();
  } catch (error) {
    console.error('Seeding failed:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) main();
module.exports = { seedDatabase };
