const ScheduleService = require('../services/schedule.service');
const { Log } = require('../../logging_middleware/utils/logger');

class ScheduleController {
    static async getSchedule(req, res) {
        try {
            await Log("backend", "info", "handler", "Received request to generate schedule");
            const schedule = await ScheduleService.computeSchedule(req.query.depotId);
            
            return res.status(200).json({
                success: true,
                data: {
                    depotId: schedule.depot.id,
                    mechanicHours: schedule.depot.mechanicHours,
                    vehiclesConsidered: schedule.vehiclesConsidered,
                    selectedVehicles: schedule.selectedItems.map(item => ({
                        taskId: item.id,
                        duration: item.duration,
                        impact: item.impact
                    })),
                    totalImpact: schedule.maxImpact,
                    totalDuration: schedule.totalDuration
                }
            });
        } catch (error) {
            await Log("backend", "error", "handler", `Error in getSchedule controller: ${error.message}`);
            return res.status(error.statusCode || error.response?.status || 502).json({ success: false, error: error.message });
        }
    }
}

module.exports = ScheduleController;
