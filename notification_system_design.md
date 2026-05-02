# Notification System Design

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
    isRead BOOLEAN DEFAULT false,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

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
```

---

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
