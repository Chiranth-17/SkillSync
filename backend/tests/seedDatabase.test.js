const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const mongoose = require('mongoose');
const Category = require('../models/Category');
const Skill = require('../models/skill');
const User = require('../models/User');
const Roadmap = require('../models/Roadmap');
const BIETVerification = require('../models/BIETVerification');
const { seedDatabase } = require('../services/seedData');
const data = require('../data/demoSeed.json');

test('all seed documents satisfy their schemas and demo accounts cannot log in', async () => {
  for (const [Model, documents] of [[Category, data.categories], [Skill, data.skills],
    [User, data.mentors], [Roadmap, data.roadmaps]]) {
    for (const document of documents) await new Model(document).validate();
  }
  const names = new Set(data.skills.map(skill => skill.name));
  for (const mentor of data.mentors) {
    assert.match(mentor.name, /^Demo: /);
    assert.match(mentor.email, /@demo\.skillsync\.invalid$/);
    assert.equal(mentor.passwordHash, undefined);
    assert.equal(mentor.isVerified, false);
    for (const skill of [...mentor.teaches, ...mentor.learns]) assert.ok(names.has(skill.name));
  }
});

test('seed is additive and repeatable against a real isolated MongoDB database',
  { skip: !process.env.TEST_MONGO_URI }, async () => {
    const uri = process.env.TEST_MONGO_URI;
    assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(new URL(uri).hostname),
      'Integration test accepts only a local MongoDB server');
    const database = 'skillsync_seed_test_' + crypto.randomBytes(8).toString('hex');
    await mongoose.connect(uri, { dbName: database, serverSelectionTimeoutMS: 5000 });
    try {
      await Promise.all([Category.init(), Skill.init(), User.init(), Roadmap.init(), BIETVerification.init()]);
      const realUser = await User.create({ name: 'Existing account', email: 'existing@example.com',
        passwordHash: 'preserve-this-hash', points: 321, bio: 'Keep my profile' });
      const customSkill = await Skill.create({ name: 'React.js', slug: 'custom-react', description: 'Keep my changes' });
      const first = await seedDatabase();
      assert.deepEqual(first, { categoriesInserted: 7, skillsInserted: 34, mentorsInserted: 10, roadmapsInserted: 2 });
      const second = await seedDatabase();
      assert.deepEqual(second, { categoriesInserted: 0, skillsInserted: 0, mentorsInserted: 0, roadmapsInserted: 0 });
      const preserved = await User.findById(realUser._id).lean();
      assert.equal(preserved.passwordHash, 'preserve-this-hash');
      assert.equal(preserved.points, 321);
      assert.equal(preserved.bio, 'Keep my profile');
      assert.equal((await Skill.findById(customSkill._id)).description, 'Keep my changes');
      assert.equal(await User.countDocuments(), 11);
      assert.equal(await Skill.countDocuments(), 35);
      assert.equal(await BIETVerification.countDocuments(), 0);
    } finally {
      // Delete only the unique database created by this test on localhost.
      assert.equal(mongoose.connection.name, database);
      assert.match(database, /^skillsync_seed_test_[a-f0-9]{16}$/);
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  });
