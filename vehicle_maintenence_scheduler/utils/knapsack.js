function solveKnapsack(maxCapacity, items) {
    if (!items || items.length === 0 || maxCapacity <= 0) {
        return { maxImpact: 0, selectedItems: [], totalDuration: 0 };
    }

    const n = items.length;
    const dp = Array.from({ length: n + 1 }, () => new Array(maxCapacity + 1).fill(0));

    for (let i = 1; i <= n; i++) {
        const item = items[i - 1];

        for (let w = 0; w <= maxCapacity; w++) {
            dp[i][w] = dp[i - 1][w];
            if (item.duration > 0 && item.duration <= w) {
                dp[i][w] = Math.max(dp[i][w], dp[i - 1][w - item.duration] + item.impact);
            }
        }
    }

    const selectedItems = [];
    let w = maxCapacity;
    let totalDuration = 0;
    
    for (let i = n; i > 0; i--) {
        if (dp[i][w] !== dp[i - 1][w]) {
            const item = items[i - 1];
            selectedItems.push(item);
            w -= item.duration;
            totalDuration += item.duration;
        }
    }

    return {
        maxImpact: dp[n][maxCapacity],
        selectedItems: selectedItems.reverse(),
        totalDuration
    };
}

module.exports = { solveKnapsack };
