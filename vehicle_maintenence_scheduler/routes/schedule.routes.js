const ScheduleController = require('../controllers/schedule.controller');
const express = require('express');
const router = express.Router();

router.get('/', ScheduleController.getSchedule);

module.exports = router;
