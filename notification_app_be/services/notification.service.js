const { Log } = require('../../logging_middleware/utils/logger');
const evaluationApi = require('../../config/evaluationApi');

const TYPE_WEIGHT = {
    placement: 3,
    result: 2,
    event: 1
};

function normalizeNotification(notification) {
    const type = String(notification.Type ?? notification.type ?? '').toLowerCase();
    const timestamp = notification.Timestamp ?? notification.timestamp ?? notification.createdAt;

    return {
        id: notification.ID ?? notification.id,
        type,
        message: notification.Message ?? notification.message,
        timestamp,
        createdAt: new Date(timestamp).getTime()
    };
}

function priorityScore(notification) {
    const typeScore = TYPE_WEIGHT[notification.type] || 0;
    const recencyScore = Number.isFinite(notification.createdAt) ? notification.createdAt / 10000000000000 : 0;
    return typeScore + recencyScore;
}

class MinHeap {
    constructor(compare) {
        this.items = [];
        this.compare = compare;
    }

    get size() {
        return this.items.length;
    }

    peek() {
        return this.items[0];
    }

    push(item) {
        this.items.push(item);
        this.bubbleUp(this.items.length - 1);
    }

    replaceRoot(item) {
        this.items[0] = item;
        this.bubbleDown(0);
    }

    bubbleUp(index) {
        while (index > 0) {
            const parent = Math.floor((index - 1) / 2);
            if (this.compare(this.items[parent], this.items[index]) <= 0) break;
            [this.items[parent], this.items[index]] = [this.items[index], this.items[parent]];
            index = parent;
        }
    }

    bubbleDown(index) {
        while (true) {
            const left = index * 2 + 1;
            const right = index * 2 + 2;
            let smallest = index;

            if (left < this.items.length && this.compare(this.items[left], this.items[smallest]) < 0) {
                smallest = left;
            }

            if (right < this.items.length && this.compare(this.items[right], this.items[smallest]) < 0) {
                smallest = right;
            }

            if (smallest === index) break;
            [this.items[smallest], this.items[index]] = [this.items[index], this.items[smallest]];
            index = smallest;
        }
    }

    toSortedArrayDescending() {
        return [...this.items].sort((a, b) => b.score - a.score || b.createdAt - a.createdAt);
    }
}

class NotificationService {
    static async fetchRawNotifications() {
        await Log("backend", "debug", "service", "Fetching raw notifications from evaluation API");
        return evaluationApi.get('/notifications');
    }

    static async fetchNotifications() {
        await Log("backend", "debug", "service", "Fetching notifications from evaluation API");
        const data = await this.fetchRawNotifications();
        return (data.notifications || []).map(normalizeNotification).filter(notification => notification.id);
    }

    static async getNotifications(type) {
        let result = await this.fetchNotifications();
        if (type) {
            result = result.filter(notification => notification.type === String(type).toLowerCase());
        }
        
        result.sort((a, b) => b.createdAt - a.createdAt);
        return result;
    }

    static async getPriorityNotifications(limit = 10) {
        const boundedLimit = Math.max(1, Math.min(Number(limit) || 10, 100));
        const heap = new MinHeap((a, b) => a.score - b.score || a.createdAt - b.createdAt);

        const notifications = await this.fetchNotifications();
        for (const notification of notifications) {
            const item = {
                ...notification,
                priorityWeight: TYPE_WEIGHT[notification.type] || 0,
                score: priorityScore(notification)
            };

            if (heap.size < boundedLimit) {
                heap.push(item);
            } else if (heap.compare(item, heap.peek()) > 0) {
                heap.replaceRoot(item);
            }
        }

        await Log("backend", "info", "service", `Computed top ${boundedLimit} priority notifications`);
        return heap.toSortedArrayDescending();
    }
}

module.exports = NotificationService;
