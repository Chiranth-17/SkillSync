const Category = require('../models/Category');
const Skill = require('../models/skill');
const User = require('../models/User');
const Roadmap = require('../models/Roadmap');
const data = require('../data/demoSeed.json');

async function insertMissing(Model, documents, filterFor) {
  // Existing records, including user edits, are never updated or deleted.
  const result = await Model.bulkWrite(documents.map(document => ({
    updateOne: {
      filter: filterFor(document),
      update: { $setOnInsert: document },
      upsert: true
    }
  })));
  return result.upsertedCount || 0;
}

async function seedRoadmaps() {
  return insertMissing(Roadmap, data.roadmaps, document => ({ slug: document.slug }));
}

async function seedDatabase() {
  const categoriesInserted = await insertMissing(Category, data.categories, document => ({ key: document.key }));
  const skillsInserted = await insertMissing(Skill, data.skills,
    document => ({ $or: [{ slug: document.slug }, { name: document.name }] }));

  const skills = await Skill.find({ name: { $in: data.skills.map(skill => skill.name) } }).select('_id name');
  const skillIds = new Map(skills.map(skill => [skill.name, skill._id]));
  const mentors = data.mentors.map(mentor => ({
    ...mentor,
    teaches: mentor.teaches.map(skill => ({ ...skill, skillRef: skillIds.get(skill.name) })),
    learns: mentor.learns.map(skill => ({ ...skill, skillRef: skillIds.get(skill.name) }))
  }));
  // Demo profiles use reserved .invalid addresses, have no password/login,
  // and never receive fabricated BIET or email verification records.
  const mentorsInserted = await insertMissing(User, mentors, document => ({ email: document.email }));
  const roadmapsInserted = await seedRoadmaps();
  const summary = { categoriesInserted, skillsInserted, mentorsInserted, roadmapsInserted };
  console.log('Demo seed completed:', JSON.stringify(summary));
  return summary;
}

module.exports = { seedDatabase, seedRoadmaps };
