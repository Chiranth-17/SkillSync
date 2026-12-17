const User = require('../models/User');
const BIETVerification = require('../models/BIETVerification');

// Browse/search mentors by skill, rating, and simple filters
// query params: skill, minRating, limit, page, campus, campusDomain
exports.browseMentors = async (req, res, next) => {
  try {
    const { skill, minRating, limit = 12, page = 1, campus, campusDomain } = req.query;
    const skip = (page - 1) * limit;
    const filterRating = Number(minRating || 0);

    const filter = { rating: { $gte: filterRating } };
    if (skill) {
      // Search in teaches skill names (simple rule-based match)
      filter['teaches.name'] = { $regex: skill, $options: 'i' };
    }

    if (campus === 'BIET') {
      const activeBietVerifications = await BIETVerification.find({
        status: 'verified',
        $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: new Date() } }]
      }).select('userId').lean();
      const bietUserIds = activeBietVerifications.map(v => v.userId);
      filter._id = req.user && req.user.id
        ? { $in: bietUserIds, $ne: req.user.id }
        : { $in: bietUserIds };
    } else if (campusDomain) {
      // Filter by verified college email domain
      filter.collegeEmail = { $regex: `@${campusDomain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' };
      filter.isVerified = true;
      if (req.user && req.user.id) {
        filter._id = { $ne: req.user.id };
      }
    } else if (req.user && req.user.id) {
      // EXCLUDE SELF: A user should not see themselves in the mentor list
      filter._id = { $ne: req.user.id };
    }

    const mentors = await User.find(filter)
      .select('name email avatarUrl rating reviewsCount teaches learns badges credits title collegeEmail isVerified bietProfile')
      .limit(Number(limit))
      .skip(skip)
      .sort({ rating: -1, reviewsCount: -1 });

    const mentorIds = mentors.map(m => m._id);
    const verifications = await BIETVerification.find({
      userId: { $in: mentorIds },
      status: 'verified',
      $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: new Date() } }]
    }).select('userId').lean();

    const verifiedUserIds = new Set(verifications.map(v => v.userId.toString()));
    const mentorsWithBIET = mentors.map(m => {
      const mentorObj = m.toObject();
      const isBietVerified = verifiedUserIds.has(m._id.toString());
      mentorObj.bietVerificationStatus = isBietVerified ? 'verified' : null;
      if (isBietVerified && mentorObj.bietProfile) {
        mentorObj.bietProfile = {
          branch: mentorObj.bietProfile.branch,
          year: mentorObj.bietProfile.year
        };
      } else {
        delete mentorObj.bietProfile;
      }
      return mentorObj;
    });

    const total = await User.countDocuments(filter);

    res.json({ mentors: mentorsWithBIET, total, page: Number(page), limit: Number(limit) });
  } catch (err) {
    next(err);
  }
};

// Get a mentor's profile details (public)
exports.getMentorProfile = async (req, res, next) => {
  try {
    const { mentorId } = req.params;
    const mentor = await User.findById(mentorId).select('-passwordHash -__v');
    if (!mentor) return res.status(404).json({ message: 'Mentor not found' });

    const bietVerification = await BIETVerification.findOne({
      userId: mentorId,
      status: 'verified',
      $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: new Date() } }]
    }).select('status expiresAt').lean();

    const isBietVerified = Boolean(bietVerification && bietVerification.status === 'verified');

    res.json({
      mentor: {
        id: mentor._id,
        name: mentor.name,
        email: mentor.email,
        avatarUrl: mentor.avatarUrl,
        rating: mentor.rating,
        reviewsCount: mentor.reviewsCount,
        teaches: mentor.teaches || [],
        learns: mentor.learns || [],
        badges: mentor.badges || [],
        bio: mentor.bio,
        github: mentor.github,
        linkedin: mentor.linkedin,
        twitter: mentor.twitter,
        website: mentor.website,
        title: mentor.title,
        location: mentor.location,
        yearsOfExperience: mentor.yearsOfExperience,
        isVerified: mentor.isVerified,
        bietVerificationStatus: isBietVerified ? 'verified' : null,
        bietProfile: isBietVerified && mentor.bietProfile ? {
          branch: mentor.bietProfile.branch,
          year: mentor.bietProfile.year
        } : undefined,
        demoVideos: mentor.demoVideos || [],
        projectFiles: mentor.projectFiles || [],
        credits: mentor.points
      }
    });
  } catch (err) {
    next(err);
  }
};

// Get paginated reviews for a mentor
exports.getMentorReviews = async (req, res, next) => {
  try {
    const { mentorId } = req.params;
    const { page = 1, limit = 5 } = req.query;
    const Review = require('../models/Review'); // Load dynamically or top-level

    // Query the new Scalable Collection
    const reviews = await Review.find({ mentor: mentorId })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit))
      .select('rating feedback createdAt');
    // We do NOT populate learner name to keep anonymity/lightweight as per requirements ("Show... Rating, Feedback, Date... Do NOT show reviewer identity beyond 'Learner'")

    const total = await Review.countDocuments({ mentor: mentorId });

    res.json({
      reviews: reviews.map(r => ({
        id: r._id,
        rating: r.rating,
        feedback: r.feedback,
        createdAt: r.createdAt,
        reviewerName: 'Learner' // Constant anonymized name
      })),
      total,
      page: Number(page),
      pages: Math.ceil(total / limit)
    });
  } catch (err) {
    next(err);
  }
};
