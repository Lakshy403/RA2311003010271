# Backend Evaluation

Node.js/Express backend solution for the backend track. The app uses the protected evaluation APIs for depots, vehicles, notifications, and logging.

## Setup

Create `.env` from `.env.example` and provide either a valid `EVALUATION_ACCESS_TOKEN` or the credentials required to refresh one.

```powershell
npm install
npm start
```

Default local URL:

```text
http://localhost:3000
```

## Logging Middleware

Reusable log function:

```js
Log(stack, level, package, message)
```

Location:

```text
logging_middleware/utils/logger.js
logging_middleware/middleware/apiLogger.js
```

The middleware sends logs to the protected `/logs` evaluation endpoint and is used across routes, services, and handlers.

## Vehicle Maintenance Scheduler

Source APIs are proxied locally for screenshot/reference purposes:

```text
GET /depots
GET /vehicles
```

Both preserve the evaluation API response shapes:

```json
{ "depots": [{ "ID": 1, "MechanicHours": 60 }] }
```

![Depot response](docs/screenshots/stage-vehicle-depots.png)

```json
{ "vehicles": [{ "TaskID": "uuid", "Duration": 1, "Impact": 5 }] }
```

![Vehicles response](docs/screenshots/stage-vehicle-vehicles.png)

Optimized scheduling endpoint:

```text
GET /schedule
GET /schedule?depotId=1
```

The scheduler fetches depots and vehicles from the evaluation APIs, then applies 0/1 knapsack dynamic programming to maximize total impact within the selected depot's mechanic-hour budget.

![Schedule response](docs/screenshots/stage-vehicle-schedule.png)

## Notification System Stages

Design responses for Stage 1 through Stage 6 are in:

```text
notification_system_design.md
```

### Stage 1

Defines REST API contracts for fetching notifications, filtering, pagination, and marking notifications as read.

![Raw notifications response](docs/screenshots/stage-notifications-raw.png)

![Normalized notifications response](docs/screenshots/stage-notifications-list.png)

### Stage 2

Defines PostgreSQL schema for notification persistence.

### Stage 3

Explains query correctness, slow-query cause, composite index strategy, why not to index every column, query cost, and the placement-notifications query for the last 7 days.

### Stage 4

Explains scaling strategies: cursor pagination, Redis counters/cache, read replicas, and tradeoffs.

### Stage 5

Explains reliable bulk notification delivery using a producer/consumer queue, batching, idempotency, retries, and separating DB persistence from email delivery.

### Stage 6

Implemented endpoint:

```text
GET /notifications/priority?limit=10
```

It fetches notifications from the evaluation API and uses a size-limited min-heap to maintain the top `n` priority notifications efficiently. Priority is based on type weight and recency:

```text
Placement > Result > Event
```

![Priority notifications response](docs/screenshots/stage-notifications-priority.png)

Raw notification source endpoint for screenshot/reference:

```text
GET /notifications/raw
```

It preserves the evaluation API response shape:

```json
{
  "notifications": [
    {
      "ID": "uuid",
      "Type": "Result",
      "Message": "mid-sem",
      "Timestamp": "2026-04-22 17:51:30"
    }
  ]
}
```

Normalized helper endpoint:

```text
GET /notifications
```

Import the included Postman collection JSON to exercise the local endpoints.
