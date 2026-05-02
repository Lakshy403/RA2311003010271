const express = require('express');
const NotificationController = require('../controllers/notification.controller');
const router = express.Router();

router.get('/priority', NotificationController.getPriorityNotifications);
router.get('/raw', NotificationController.getRawNotifications);
router.get('/', NotificationController.getNotifications);

module.exports = router;
