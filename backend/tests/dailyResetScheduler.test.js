const { test } = require("node:test");
const assert = require("node:assert/strict");
const proxyquire = require("proxyquire")
  .noCallThru()
  .noPreserveCache();

function createScheduler({ updateMany } = {}) {
  let callback;
  let expression;
  let options;

  proxyquire("../scheduler/dailyResetScheduler", {
    "node-cron": {
      schedule: (cronExpression, cronCallback, cronOptions) => {
        expression = cronExpression;
        callback = cronCallback;
        options = cronOptions;
      },
    },
    "../models/Medicine": {
      updateMany: updateMany || (async () => ({ modifiedCount: 0 })),
    },
  });

  return {
    run: callback,
    expression,
    options,
  };
}

test("daily reset scheduler registers midnight cron job", () => {
  const scheduler = createScheduler();

  assert.equal(scheduler.expression, "0 0 * * *");
});

test("daily reset scheduler uses Asia/Kolkata timezone", () => {
  const scheduler = createScheduler();

  assert.deepEqual(scheduler.options, {
    timezone: "Asia/Kolkata",
  });
});

test("daily reset scheduler resets daily medicines", async () => {
  let query;
  let update;

  const scheduler = createScheduler({
    updateMany: async (filter, updateData) => {
      query = filter;
      update = updateData;
      return { modifiedCount: 5 };
    },
  });

  const originalLog = console.log;
  console.log = () => {};

  try {
    await scheduler.run();

    assert.deepEqual(query, {
      frequency: "Daily",
    });

    assert.deepEqual(update, {
      $set: {
        status: "Pending",
        notificationSent: false,
        missedNotificationSent: false,
      },
    });
  } finally {
    console.log = originalLog;
  }
});

test("daily reset scheduler handles database errors", async () => {
  const scheduler = createScheduler({
    updateMany: async () => {
      throw new Error("Database connection failed");
    },
  });

  const originalLog = console.log;
  let loggedError;

  console.log = (error) => {
    loggedError = error;
  };

  try {
    await scheduler.run();

    assert.equal(loggedError.message, "Database connection failed");
  } finally {
    console.log = originalLog;
  }
});
