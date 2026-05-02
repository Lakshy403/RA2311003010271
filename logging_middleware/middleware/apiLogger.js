const { Log } = require('../utils/logger');

class LoggerMiddleware {
    static async apiLogger(req, res, next) {
        const start = Date.now();
        await Log("backend", "info", "route", `API Start: ${req.method} ${req.originalUrl}`);
        
        res.on('finish', async () => {
            const duration = Date.now() - start;
            let level = "info";
            if (res.statusCode >= 400 && res.statusCode < 500) level = "warn";
            if (res.statusCode >= 500) level = "error";

            await Log("backend", level, "route", `API End: ${req.method} ${req.originalUrl} - Status: ${res.statusCode} - ${duration}ms`);
        });

        res.on('error', async (err) => {
            await Log("backend", "error", "route", `API Error: ${req.method} ${req.originalUrl} - ${err.message}`);
        });
        
        next();
    }
}

module.exports = LoggerMiddleware;
