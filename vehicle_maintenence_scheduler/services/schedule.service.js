const { Log } = require('../../logging_middleware/utils/logger');
const evaluationApi = require('../../config/evaluationApi');
const { solveKnapsack } = require('../utils/knapsack');

class ScheduleService {
    static normalizeDepot(depot) {
        return {
            id: depot.ID ?? depot.id,
            mechanicHours: Number(depot.MechanicHours ?? depot.mechanicHours ?? depot.mechanic_hours)
        };
    }

    static async getVehicles() {
        await Log("backend", "debug", "service", "Fetching vehicles from evaluation API");
        const data = await evaluationApi.get('/vehicles');
        return (data.vehicles || []).map(this.normalizeVehicle).filter(vehicle => {
            return vehicle.id && vehicle.duration > 0 && vehicle.impact >= 0;
        });
    }

    static normalizeVehicle(vehicle) {
        return {
            id: vehicle.TaskID ?? vehicle.ID ?? vehicle.id,
            duration: Number(vehicle.Duration ?? vehicle.duration),
            impact: Number(vehicle.Impact ?? vehicle.impact)
        };
    }

    static async getDepots() {
        await Log("backend", "debug", "service", "Fetching depots from evaluation API");
        const data = await evaluationApi.get('/depots');
        return (data.depots || []).map(this.normalizeDepot).filter(depot => {
            return depot.id && depot.mechanicHours > 0;
        });
    }

    static async computeSchedule(depotId) {
        await Log("backend", "info", "service", "Starting schedule computation");
        
        try {
            const [depots, vehicles] = await Promise.all([
                this.getDepots(),
                this.getVehicles()
            ]);

            if (!depots.length) {
                throw new Error("Depot API returned no usable depots");
            }

            if (!vehicles.length) {
                throw new Error("Vehicles API returned no usable vehicles");
            }

            const requestedDepot = depotId ? String(depotId) : null;
            const depot = requestedDepot
                ? depots.find(item => String(item.id) === requestedDepot)
                : depots[0];

            if (!depot) {
                throw new Error(`Depot ${depotId} was not found`);
            }

            const result = solveKnapsack(depot.mechanicHours, vehicles);
            await Log("backend", "info", "service", `Schedule computed for depot ${depot.id}. Max Impact: ${result.maxImpact}`);
            return { depot, vehiclesConsidered: vehicles.length, ...result };
        } catch (error) {
            await Log("backend", "error", "service", `Computation failed: ${error.message}`);
            throw error;
        }
    }
}

module.exports = ScheduleService;
