const express = require('express');
const { loadEnv } = require('./config/loadEnv');
const LoggerMiddleware = require('./logging_middleware/middleware/apiLogger');
const scheduleRoutes = require('./vehicle_maintenence_scheduler/routes/schedule.routes');
const notificationRoutes = require('./notification_app_be/routes/notification.routes');
const evaluationRoutes = require('./evaluation_data/routes/evaluation.routes');
const { Log } = require('./logging_middleware/utils/logger');

loadEnv();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(LoggerMiddleware.apiLogger);
app.use(express.json());

app.use('/schedule', scheduleRoutes);
app.use('/notifications', notificationRoutes);
app.use('/', evaluationRoutes);

app.use(async (err, req, res, next) => {
    await Log("backend", "fatal", "handler", `Unhandled exception: ${err.message}`);
    res.status(500).json({ success: false, error: "Critical internal server error" });
});

app.listen(PORT, async () => {
    await Log("backend", "info", "service", `Server started and listening on port ${PORT}`);
});

module.exports = app;
