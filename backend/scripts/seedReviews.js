require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const { Session } = require('../models/Session');
const Review = require('../models/Review');
const connectDB = require('../config/db');

const seedReviews = async () => {
    try {
        await connectDB(process.env.MONGO_URI);
        console.log('Connected to DB');

        // Find mentors
        const aarav = await User.findOne({ email: 'aarav@iitb.ac.in' });
        const chloe = await User.findOne({ email: 'chloe@sorbonne.fr' });
        const rohan = await User.findOne({ email: 'rohan.biet@gmail.com' });

        if (!aarav || !chloe || !rohan) {
            console.log('One of the users not found, run seedDatabase.js first.');
            process.exit(1);
        }

        // Clear existing reviews and sessions for cleanliness (optional, maybe just add?)
        // Let's just add.

        // 1. Chloe reviews Aarav (C++ session)
        const session1 = await Session.create({
            mentor: aarav._id,
            learner: chloe._id,
            skillName: 'C++',
            scheduledAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 2), // 2 days ago
            status: 'completed',
            rating: 5,
            feedback: 'Aarav is an amazing teacher! Explained pointers so clear.',
            durationMins: 60
        });

        await Review.create({
            mentor: aarav._id,
            learner: chloe._id,
            session: session1._id,
            rating: 5,
            feedback: 'Aarav is an amazing teacher! Explained pointers so clear.',
            createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 2)
        });

        // 2. Rohan reviews Aarav (Python session)
        const session2 = await Session.create({
            mentor: aarav._id,
            learner: rohan._id,
            skillName: 'Python',
            scheduledAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 5), // 5 days ago
            status: 'completed',
            rating: 4,
            feedback: 'Great session, but connection was a bit unstable.',
            durationMins: 45
        });

        await Review.create({
            mentor: aarav._id,
            learner: rohan._id,
            session: session2._id,
            rating: 4,
            feedback: 'Great session, but connection was a bit unstable.',
            createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 5)
        });

        // 3. Aarav reviews Chloe (French)
        const session3 = await Session.create({
            mentor: chloe._id,
            learner: aarav._id,
            skillName: 'French',
            scheduledAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 10),
            status: 'completed',
            rating: 5,
            feedback: 'Tres bien! Chloe is very patient.',
            durationMins: 60
        });

        await Review.create({
            mentor: chloe._id,
            learner: aarav._id,
            session: session3._id,
            rating: 5,
            feedback: 'Tres bien! Chloe is very patient.',
            createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 10)
        });

        console.log('seeded specific reviews for demo');
        process.exit(0);

    } catch (err) {
        console.error(err);
        process.exit(1);
    }
};

seedReviews();
