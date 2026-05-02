const express = require('express');
const evaluationApi = require('../../config/evaluationApi');
const { Log } = require('../../logging_middleware/utils/logger');

const router = express.Router();

router.get('/depots', async (req, res) => {
    try {
        await Log("backend", "info", "route", "Proxying depots request");
        const data = await evaluationApi.get('/depots');
        return res.status(200).json(data);
    } catch (error) {
        await Log("backend", "error", "route", `Depots proxy failed: ${error.message}`);
        return res.status(error.statusCode || error.response?.status || 502).json({
            success: false,
            error: error.message
        });
    }
});

router.get('/vehicles', async (req, res) => {
    try {
        await Log("backend", "info", "route", "Proxying vehicles request");
        const data = await evaluationApi.get('/vehicles');
        return res.status(200).json(data);
    } catch (error) {
        await Log("backend", "error", "route", `Vehicles proxy failed: ${error.message}`);
        return res.status(error.statusCode || error.response?.status || 502).json({
            success: false,
            error: error.message
        });
    }
});

module.exports = router;
