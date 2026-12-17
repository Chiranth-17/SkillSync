const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');

const controller = require('../controllers/bietVerificationController');

router.post('/start', authMiddleware, controller.startVerification);
router.post('/verify-otp', authMiddleware, controller.verifyOTP);
router.get('/status', authMiddleware, controller.getStatus);
router.patch('/biet-profile', authMiddleware, controller.updateBIETProfile);

module.exports = router;
