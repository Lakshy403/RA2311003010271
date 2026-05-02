const { post } = require('../../config/evaluationApi');

async function Log(stack, level, pkg, message) {
    const allowedStacks = ["backend"];
    const allowedLevels = ["debug", "info", "warn", "error", "fatal"];
    const allowedPackages = [
        "cache",
        "controller",
        "cron_job",
        "db",
        "domain",
        "handler",
        "repository",
        "route",
        "service"
    ];

    if (!allowedStacks.includes(stack)) stack = "backend";
    if (!allowedLevels.includes(level)) level = "info";
    if (!allowedPackages.includes(pkg)) pkg = "service";

    const payload = {
        stack,
        level,
        package: pkg,
        message: String(message).slice(0, 500)
    };

    try {
        await post('/logs', payload);
    } catch (err) {
    }
}

module.exports = { Log };
