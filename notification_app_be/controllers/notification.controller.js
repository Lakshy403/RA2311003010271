const NotificationService = require('../services/notification.service');
const { Log } = require('../../logging_middleware/utils/logger');

class NotificationController {
    static async getRawNotifications(req, res) {
        try {
            await Log("backend", "info", "handler", "Received request to fetch raw notifications");
            const data = await NotificationService.fetchRawNotifications();

            return res.status(200).json(data);
        } catch (error) {
            await Log("backend", "error", "handler", `Error in getRawNotifications: ${error.message}`);
            return res.status(error.statusCode || error.response?.status || 502).json({ success: false, error: error.message });
        }
    }

    static async getNotifications(req, res) {
        try {
            await Log("backend", "info", "handler", "Received request to fetch notifications");
            
            const type = req.query.type;
            const data = await NotificationService.getNotifications(type);
            
            return res.status(200).json({ success: true, data });
        } catch (error) {
            await Log("backend", "error", "handler", `Error in getNotifications: ${error.message}`);
            return res.status(error.statusCode || error.response?.status || 502).json({ success: false, error: error.message });
        }
    }

    static async getPriorityNotifications(req, res) {
        try {
            await Log("backend", "info", "handler", "Received request to fetch priority notifications");
            const data = await NotificationService.getPriorityNotifications(req.query.limit);
            
            return res.status(200).json({ success: true, data });
        } catch (error) {
            await Log("backend", "error", "handler", `Error in getPriorityNotifications: ${error.message}`);
            return res.status(error.statusCode || error.response?.status || 502).json({ success: false, error: error.message });
        }
    }
}

module.exports = NotificationController;
