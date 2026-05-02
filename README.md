# Notification System Design

<<<<<<< HEAD
## Stage 1: API Design
### 1. `GET /notifications`
* **Description**: Fetches a paginated list of notifications.
* **Query Params**: `studentId` (string), `type` (optional, string), `cursor` (optional, string for pagination)
* **Response**:
  ```json
  {
    "success": true,
    "data": [
      { "id": "uuid", "type": "alert", "message": "Notice", "isRead": false, "createdAt": "2023-10-01T12:00:00Z" }
    ],
    "nextCursor": "timestamp_val"
  }
  ```

### 2. `POST /notifications/read`
* **Description**: Marks a batch of notifications as read.
* **Request Body**:
  ```json
  { "notificationIds": ["uuid-1", "uuid-2"] }
  ```
* **Response**:
  ```json
  { "success": true, "data": { "markedRead": 2 } }
  ```

---

## Stage 2: DB Schema (PostgreSQL)
```sql
CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    studentId UUID NOT NULL,
    type VARCHAR(50) NOT NULL,
    message TEXT NOT NULL,
    priority INT DEFAULT 0,
=======
## Stage 1

### REST API Design
**Core Actions:**
1. Fetch all notifications for a user.
2. Mark notifications as read.
3. Real-time notification delivery.

#### 1. Fetch Notifications
**Endpoint:** `GET /api/v1/notifications`

**Headers:**
```json
{
  "Authorization": "Bearer <JWT_TOKEN>",
  "Accept": "application/json"
}
```
**Request Example:** `GET /api/v1/notifications?limit=50&cursor=12345`

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid-1234",
      "type": "Placement",
      "message": "You have been shortlisted for Google.",
      "isRead": false,
      "createdAt": "2023-10-25T10:00:00Z"
    }
  ],
  "meta": {
    "nextCursor": "uuid-1234"
  }
}
```

#### 2. Mark as Read
**Endpoint:** `POST /api/v1/notifications/read`

**Headers:**
```json
{
  "Authorization": "Bearer <JWT_TOKEN>",
  "Content-Type": "application/json"
}
```
**JSON Request:**
```json
{
  "notificationIds": ["uuid-1234", "uuid-5678"]
}
```
**JSON Response:**
```json
{
  "success": true,
  "message": "2 notifications marked as read."
}
```

### Real-Time Mechanism
For real-time notifications, a **WebSocket (e.g., Socket.io)** or **Server-Sent Events (SSE)** connection should be established upon user login. When a new notification is generated, the backend publishes it to a Redis Pub/Sub channel, which pushes the payload to the specific user's active WebSocket connection, instantly displaying an in-app banner without requiring a page refresh.

---

## Stage 2

**Persistent Storage (DB) Suggestion & Choice:**
I recommend a relational database like **PostgreSQL**.
*Explanation:* Notifications follow a strict, highly structured schema (Student ID, Type, Message, Boolean read status, Timestamps). We need ACID compliance to ensure notifications are reliably delivered and marked as read without data corruption, especially in concurrent environments (e.g., a user marking notifications as read from multiple devices simultaneously). PostgreSQL handles complex structured queries, filtering, and pagination excellently.

**DB Schema:**
```sql
CREATE TYPE notification_type AS ENUM ('Event', 'Result', 'Placement');

CREATE TABLE notifications (
    id SERIAL PRIMARY KEY,
    studentID INT NOT NULL,
    notificationType notification_type NOT NULL,
    message TEXT NOT NULL,
>>>>>>> 6258103 (Complete Backend Evaluation)
    isRead BOOLEAN DEFAULT false,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

<<<<<<< HEAD
---

## Stage 3: Indexing Strategy
**Query to optimize:**
`SELECT * FROM notifications WHERE studentId = ? AND isRead = false ORDER BY createdAt DESC`

**Accuracy**: The query is functionally correct for a student's unread inbox, but `SELECT *` should be avoided in production when the UI needs only summary fields. Fetching unnecessary payload makes I/O and network transfer heavier.

**Why it is slow**: Without a matching index, the database scans a large portion of the notifications table, filters by `studentId` and `isRead`, then sorts the matching rows by `createdAt DESC`. At millions of rows this tends toward `O(N)` scan cost plus sort cost over the matched rows.

**Strategy**: Composite B-Tree Index.
```sql
CREATE INDEX idx_student_unread_recent ON notifications (studentId, isRead, createdAt DESC);
```
**Why?** 
1. The database utilizes `studentId` and `isRead` for exact equality matching.
2. The results matching the equality filters are already sorted physically by `createdAt DESC`.
3. This completely prevents expensive in-memory "FileSorts".

**Likely cost after indexing**: `O(log N + K)`, where `K` is the number of unread rows returned for that student.

**Do not index every column**: Indexes speed up specific read patterns, but every index consumes storage and slows writes because each insert/update has to maintain more index structures. Add indexes only for important query patterns.

**Placement notifications in the last 7 days:**
```sql
SELECT DISTINCT studentId
FROM notifications
WHERE notificationType = 'Placement'
  AND createdAt >= NOW() - INTERVAL '7 days';
```

Supporting index:
```sql
CREATE INDEX idx_notification_type_recent_student
ON notifications (notificationType, createdAt DESC, studentId);
=======
**Problems with Data Volume Increase:**
1. **Slower Reads:** Fetching unread notifications will slow down drastically as full table scans occur over millions of rows.
2. **Slower Writes:** As indexes grow in size, inserting new notifications becomes heavier.
3. **Storage Exhaustion:** Storing years of old, read notifications consumes massive disk space.

**Solutions to Data Volume Problems:**
1. **Indexing:** Add composite indexes to cover the exact queries being run (e.g., filtering by `studentID` and `isRead`).
2. **Partitioning & Archiving:** Table partitioning based on `createdAt` (e.g., partitioning by month). Delete or archive notifications older than 60 days to cold storage, maintaining a lean "hot" table.
3. **Caching Layer:** Utilize Redis to cache unread counts so the database isn't queried on every single page load.

**Queries based on Stage 1 APIs:**
*   **GET /notifications:** 
    `SELECT * FROM notifications WHERE studentID = ? ORDER BY createdAt DESC LIMIT 50 OFFSET 0;`
*   **POST /notifications/read:**
    `UPDATE notifications SET isRead = true WHERE id IN (?, ?, ?) AND studentID = ?;`

---

## Stage 3

**Query Analysis:**
```sql
SELECT * FROM notifications 
WHERE studentID = 1042 AND isRead = false 
ORDER BY createdAt DESC;
```
**Is this query accurate?** Yes, the logical construct of the query correctly fetches the desired unread notifications sorted by recency.

**Why is it slow?**
Without an optimized index, the database engine executes a **Sequential Scan** (Full Table Scan) across all 5,000,000 rows to find matches for `studentID = 1042 AND isRead = false`. Following the scan, it performs an expensive in-memory sort (`FileSort`) to order the results by `createdAt DESC`.

**What to change and computation cost:**
Add a composite B-Tree Index:
```sql
CREATE INDEX idx_student_unread_recent ON notifications (studentID, isRead, createdAt DESC);
```
*Cost:* The query cost dramatically drops from $O(N)$ (where $N = 5,000,000$) to $O(\log N + K)$ (where $K$ is the specific student's unread notifications). Furthermore, the `ORDER BY` cost becomes $O(1)$ because the index is already physically sorted.

**Is adding indexes on every column effective?**
**No.** This is an anti-pattern.
*Why/Why not:* While it speeds up reads, it severely penalizes writes. For every `INSERT` or `UPDATE`, the database must recalculate and rewrite every single index on that table. Furthermore, unused indexes waste RAM and disk space. Indexes should strictly be reserved for columns used heavily in `WHERE`, `JOIN`, or `ORDER BY` clauses.

**Query to find all students who got a placement notification in the last 7 days:**
```sql
SELECT DISTINCT studentID 
FROM notifications 
WHERE notificationType = 'Placement' 
AND createdAt >= NOW() - INTERVAL '7 days';
>>>>>>> 6258103 (Complete Backend Evaluation)
```

---

<<<<<<< HEAD
## Stage 4: Scaling (Pagination, Caching, Replicas)
1. **Pagination**: We use **Cursor-based Pagination** (`?cursor=last_seen_timestamp`). Avoid `OFFSET` pagination, which scans preceding rows and becomes highly inefficient at scale.
2. **Caching**: Use **Redis** to store unread notification badges (`GET unread:studentId`). `INCR` on a new notification, `DECR` when read. Only hit the actual DB when the user opens the notification panel.
3. **Replicas**: Offload the `GET /notifications` query traffic to Asynchronous Read Replicas. Keep the Master DB strictly for writes (e.g., creating notifications or marking as read).

---

## Stage 5: Queue-Based Async System (Bulk Sending)
When sending a notification to 50,000 users, synchronous DB inserts will block the API and cause timeouts.
* **Producer**: API receives the request, publishes the payload `{"message": "Exam", "targetUsers": [...]}` to a **Kafka/RabbitMQ** topic (`bulk_notifications`), and immediately returns `202 Accepted`.
* **Consumer**: A background worker listens to the topic, chunks the 50,000 users into batches of 1,000, and performs Bulk Inserts `INSERT INTO notifications (...) VALUES (...),(...),(...);`.
* **Delivery**: The consumer can also push real-time events to a WebSocket cluster (like Socket.io/Redis PubSub) for instant delivery.

The original synchronous pseudocode is fragile because email, DB write, and real-time push are coupled in one loop. If email fails for 200 students halfway through, the system has ambiguous state: some students may have DB rows but no email, some may have email but failed in-app push, and retrying the whole batch may duplicate notifications.

Revised pseudocode:
```text
function notify_all(student_ids, message):
    campaign_id = create_campaign(message)
    for chunk in chunks(student_ids, 1000):
        enqueue("notification.bulk", { campaign_id, student_ids: chunk, message })
    return 202

worker notification_bulk_consumer(job):
    rows = build_notification_rows(job.campaign_id, job.student_ids, job.message)
    bulk_insert_notifications(rows, unique_key=(campaign_id, student_id))
    enqueue_email_jobs(job.campaign_id, job.student_ids, job.message)
    publish_realtime_events(job.student_ids, job.message)

worker email_consumer(job):
    try_send_email(job)
    retry_with_backoff_on_failure(job)
    move_to_dead_letter_queue_after_max_retries(job)
```

DB persistence should be decoupled from email delivery. The DB write is the source of truth for the in-app notification; email is a secondary delivery channel that can retry independently.

---

## Stage 6: Priority System Using Heap
**Problem**: Keep track of the top K most urgent priority notifications.
**Solution**: Use a **Min-Heap (Priority Queue)**.
* **Mechanism**: Maintain a Min-Heap of size K based on `priority`. As we stream millions of notifications, if a new notification has a higher priority than the root (the lowest in the heap), we extract the root and insert the new one.
* **Efficiency**: Finding the top K takes `O(N log K)` time and strictly `O(K)` memory space, vastly outperforming a full array sort `O(N log N)`.

Implemented in this repository at `notification-system/services/notification.service.js` and exposed through:

```http
GET /notifications/priority?limit=10
```

Priority combines notification type weight and recency:

```text
Placement > Result > Event
newer notifications win ties
```
=======
## Stage 4

**Problem:** The DB is getting overwhelmed by page-load queries.

**Solutions and Tradeoffs:**

1. **Caching Layer (Redis)**
    * **Strategy:** Store the unread notification count/payload in Redis (`GET unread_count:{studentID}`). Serve the initial page load directly from RAM. Only query the DB when the user actually opens the notification inbox.
    * **Tradeoffs:** High performance, massive DB offload. *Tradeoff:* Introduces cache invalidation complexity (cache staleness) and requires maintaining Redis infrastructure.
2. **Client-Side Storage (LocalStorage & HTTP Caching)**
    * **Strategy:** Cache notifications on the browser. The frontend sends the API request with a `?since=last_timestamp`. The backend checks if new notifications exist; if not, it returns a `304 Not Modified` without hitting the DB heavily.
    * **Tradeoffs:** Virtually zero infrastructure cost. *Tradeoff:* Doesn't sync across devices; if a user logs in on their phone, they start with an empty cache.
3. **WebSockets / Server-Sent Events (SSE)**
    * **Strategy:** Maintain a persistent TCP connection. Instead of polling on page load, push updates to the client exactly when a notification occurs.
    * **Tradeoffs:** True real-time user experience and completely eliminates DB polling. *Tradeoff:* Highly complex to scale. Stateful servers require significant memory for 50,000 concurrent sockets compared to stateless REST APIs.

**Recommendation:** A hybrid approach. Use **Redis** to serve the unread counter on page loads (Solution 1), and fetch the actual payload only when the user clicks the notification bell.

---

## Stage 5

**Shortcomings with the Pseudocode:**
1. **Synchronous & Blocking:** Iterating through 50,000 students in a `for` loop on the main thread will cause the API request to hang and eventually time out, resulting in a horrible UX for the HR.
2. **No Fault Tolerance:** If the `send_email` API crashes, rate-limits, or times out on the 200th student, the application throws an exception. The remaining 49,800 students get nothing, and there is no automatic retry mechanism.
3. **Partial Failures:** If `save_to_db` succeeds but `push_to_app` fails, the system state is corrupted (the user has a DB notification they were never alerted about).

**What now? (Logs indicate failure at 200):**
The process halted midway, leaving the system in an unknown partial state. We must reconcile the database to identify which students already received the notification (via DB presence) and manually trigger a script to resume the process for the remaining 49,800 students.

**Redesign for Reliability and Speed:**
We must transition to an **Event-Driven, Queue-Based Architecture** (e.g., Kafka, RabbitMQ, SQS).

**Should saving to DB and sending email happen together?**
**No.**
*Why/Why not:* Tying them together is an anti-pattern. External operations (Email APIs) are slow, unreliable, and subject to external network latency. Internal operations (Saving to DB) are fast and reliable. If the email provider experiences an outage, it shouldn't prevent your local database from successfully saving the notification record. Decoupling ensures durability: the record is saved to the DB instantly, and the email is dispatched entirely asynchronously.

**Revised Pseudocode:**

```python
# --- API Controller (Fast, Non-Blocking) ---
function notify_all(student_ids: array, message: string):
    # 1. Enqueue a single bulk job and return 202 Accepted immediately
    MessageQueue.push("bulk_notifications_topic", {
        "student_ids": student_ids,
        "message": message
    })
    return "Notification broadcast initiated."

# --- Background Worker 1: DB Durability & Task Fan-out ---
function process_bulk_job(job):
    # 2. Perform a fast Bulk SQL Insert for all students simultaneously
    bulk_save_to_db(job.student_ids, job.message)
    
    # 3. Fan-out independent tasks to external services
    for student_id in job.student_ids:
        MessageQueue.push("email_dispatch_topic", { "id": student_id, "msg": job.message })
        MessageQueue.push("push_dispatch_topic", { "id": student_id, "msg": job.message })

# --- Background Worker 2: Email Processor (Fault Tolerant) ---
function process_email_job(job):
    try:
        send_email(job.id, job.msg)
    except Exception as error:
        # 4. If email fails, push back to queue with Exponential Backoff
        #    This does NOT affect the database or push notifications.
        MessageQueue.retry_or_send_to_dead_letter_queue(job, error)

# --- Background Worker 3: Push Processor (Fault Tolerant) ---
function process_push_job(job):
    try:
        push_to_app(job.id, job.msg)
    except Exception as error:
        MessageQueue.retry_or_send_to_dead_letter_queue(job, error)
```

---

## Stage 6

**Approach for Priority Inbox:**
To efficiently maintain the top 10 most important notifications as new ones stream in, we use a **Min-Heap (Priority Queue)** of a fixed capacity `k = 10`.

**Priority Calculation:**
We assign a base weight to each type:
*   Placement: 300
*   Result: 200
*   Event: 100

Recency is added as a secondary factor. For example, `priorityScore = baseWeight + (timestamp_in_ms / 100000000)`. This ensures that between two "Placement" notifications, the newer one has a slightly higher score.

**Algorithm:**
1.  Maintain a Min-Heap of capacity 10.
2.  For each incoming notification, calculate its `priorityScore`.
3.  If the heap has fewer than 10 items, insert the notification.
4.  If the heap is full (10 items), compare the new notification's score with the root of the Min-Heap (which represents the 10th most important notification).
5.  If the new notification's score is higher than the root, extract the root and insert the new notification.
6.  This guarantees `O(log k)` insertion time, making it extremely fast (`O(1)` effectively since `k` is constant at 10) for continuous streams of new notifications.

*(Note: The actual implementation logic is in the source code. Screenshots of the Priority Inbox output and other outputs have been attached below.)*

---

## API Output Screenshots

Here are the outputs corresponding to the API execution:

### Depots API Output
![Depots API Output](depots.png)

### Vehicles API Output
![Vehicles API Output](vehicles.png)

### Schedule Optimization Output
![Schedule Output](schedule.png)
>>>>>>> 6258103 (Complete Backend Evaluation)
