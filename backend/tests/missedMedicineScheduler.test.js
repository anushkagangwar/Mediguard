const { test } = require("node:test");
const assert = require("node:assert/strict");
const proxyquire = require("proxyquire")
  .noCallThru()
  .noPreserveCache();

function createScheduler({
  medicine = {},
  user = {},
  notification = {},
  patientCaregiver = {},
  admin = {},
  socket = {},
} = {}) {
  let callback;
  let expression;
  let options;

  proxyquire("../scheduler/missedMedicineScheduler", {
    "node-cron": {
      schedule: (cronExpression, cronCallback, cronOptions) => {
        expression = cronExpression;
        callback = cronCallback;
        options = cronOptions;
      },
    },
    "../models/Medicine": {
      find: async () => [],
      ...medicine,
    },
    "../models/User": {
      findById: async () => null,
      findByIdAndUpdate: async () => null,
      ...user,
    },
    "../models/Notification": {
      create: async (data) => data,
      ...notification,
    },
    "../models/PatientCaregiver": {
      findOne: async () => null,
      ...patientCaregiver,
    },
    "../firebaseAdmin": {
      messaging: () => ({
        send: async () => "mock-message-id",
      }),
      ...admin,
    },
    "../socket": {
      getIO: () => ({
        emit: () => {},
      }),
      ...socket,
    },
  });

  return { run: callback, expression, options };
}

function getCurrentISTMinutes() {
  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());

  const hour = Number(parts.find(p => p.type === "hour").value);
  const minute = Number(parts.find(p => p.type === "minute").value);

  return hour * 60 + minute;
}

function getPastMedicineTime() {
  const previous = getCurrentISTMinutes() - 2;
  const hour = Math.floor(previous / 60);
  const minute = previous % 60;

  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

test("missed medicine scheduler registers every-minute cron job", () => {
  const scheduler = createScheduler();

  assert.equal(scheduler.expression, "* * * * *");
  assert.equal(typeof scheduler.run, "function");
});

test("missed medicine scheduler uses Asia/Kolkata timezone", () => {
  const scheduler = createScheduler();

  assert.equal(scheduler.options.timezone, "Asia/Kolkata");
});

test("missed medicine scheduler handles database errors", async () => {
  const originalError = console.error;
  console.error = () => {};

  try {
    const scheduler = createScheduler({
      medicine: {
        find: async () => {
          throw new Error("Database unavailable");
        },
      },
    });

    await assert.doesNotReject(() => scheduler.run());
  } finally {
    console.error = originalError;
  }
});

test("missed medicine scheduler queries pending medicines", async () => {
  let receivedQuery;

  const scheduler = createScheduler({
    medicine: {
      find: async (query) => {
        receivedQuery = query;
        return [];
      },
    },
  });

  await scheduler.run();

  assert.deepEqual(receivedQuery, {
    status: "Pending",
    missedNotificationSent: false,
  });
});

test("missed medicine scheduler ignores invalid medicine time", async () => {
  let patientFetched = false;

  const originalLog = console.log;
  console.log = () => {};

  try {
    const scheduler = createScheduler({
      medicine: {
        find: async () => [
          {
            _id: "medicine123",
            name: "Test Medicine",
            time: "invalid",
            patientId: "patient123",
          },
        ],
      },
      user: {
        findById: async () => {
          patientFetched = true;
          return null;
        },
      },
    });

    await scheduler.run();

    assert.equal(patientFetched, false);
  } finally {
    console.log = originalLog;
  }
});

test("missed medicine scheduler skips medicines scheduled in the future", async () => {
  let patientFetched = false;

  const scheduler = createScheduler({
    medicine: {
      find: async () => [
        {
          _id: "medicine123",
          name: "Test Medicine",
          time: "23:59",
          patientId: "patient123",
        },
      ],
    },
    user: {
      findById: async () => {
        patientFetched = true;
        return null;
      },
    },
  });

  await scheduler.run();

  assert.equal(patientFetched, false);
});

test("missed medicine scheduler marks overdue medicine as missed", async (t) => {
  const currentMinutes = getCurrentISTMinutes();

  if (currentMinutes < 2) {
    t.skip("Cannot safely test previous minutes across midnight");
    return;
  }

  let saved = false;
  const createdNotifications = [];
  const emittedEvents = [];
  const sentPushes = [];

  const medicine = {
    _id: "medicine123",
    name: "Test Medicine",
    time: getPastMedicineTime(),
    patientId: "patient123",
    status: "Pending",
    missedNotificationSent: false,
    save: async function () {
      saved = true;
    },
  };

  const patient = {
    _id: "patient123",
    name: "Test Patient",
    email: "patient@example.com",
    fcmToken: "patient-token",
  };

  const originalLog = console.log;
  console.log = () => {};

  try {
    const scheduler = createScheduler({
      medicine: {
        find: async () => [medicine],
      },
      user: {
        findById: async () => patient,
      },
      notification: {
        create: async (data) => {
          createdNotifications.push(data);
          return {
            _id: "notification123",
            ...data,
          };
        },
      },
      patientCaregiver: {
        findOne: async () => null,
      },
      admin: {
        messaging: () => ({
          send: async (payload) => {
            sentPushes.push(payload);
            return "mock-message-id";
          },
        }),
      },
      socket: {
        getIO: () => ({
          emit: (...args) => emittedEvents.push(args),
        }),
      },
    });

    await scheduler.run();

    assert.equal(saved, true);
    assert.equal(medicine.status, "Missed");
    assert.equal(medicine.missedNotificationSent, true);

    assert.equal(createdNotifications.length, 1);
    assert.equal(createdNotifications[0].patientId, "patient123");
    assert.equal(createdNotifications[0].type, "Missed Medicine");

    assert.equal(sentPushes.length, 1);
    assert.equal(sentPushes[0].token, "patient-token");

    assert.equal(emittedEvents.length, 1);
    assert.equal(emittedEvents[0][0], "newNotification");
  } finally {
    console.log = originalLog;
  }
});
test("missed scheduler sends caregiver notification", async (t) => {
  if (getCurrentISTMinutes() < 2) {
    t.skip("Cannot safely test previous minutes across midnight");
    return;
  }

  const notifications = [];
  const pushes = [];
  const events = [];

  const medicine = {
    _id: "medicine123",
    name: "Test Medicine",
    time: getPastMedicineTime(),
    patientId: "patient123",
    save: async () => {},
  };

  const patient = {
    _id: "patient123",
    name: "Test Patient",
    email: "patient@example.com",
    fcmToken: "patient-token",
  };

  const caregiver = {
    _id: "caregiver123",
    email: "caregiver@example.com",
    fcmToken: "caregiver-token",
  };

  const originalLog = console.log;
  console.log = () => {};

  try {
    const scheduler = createScheduler({
      medicine: {
        find: async () => [medicine],
      },
      user: {
        findById: async (id) =>
          id === "patient123" ? patient : caregiver,
      },
      notification: {
        create: async (data) => {
          notifications.push(data);
          return data;
        },
      },
      patientCaregiver: {
        findOne: async () => ({
          caregiverId: "caregiver123",
        }),
      },
      admin: {
        messaging: () => ({
          send: async (payload) => {
            pushes.push(payload);
          },
        }),
      },
      socket: {
        getIO: () => ({
          emit: (...args) => events.push(args),
        }),
      },
    });

    await scheduler.run();

    assert.equal(notifications.length, 2);
    assert.equal(notifications[1].patientId, "caregiver123");
    assert.equal(notifications[1].type, "Caregiver Alert");

    assert.equal(pushes.length, 2);
    assert.equal(pushes[1].token, "caregiver-token");

    assert.equal(events.length, 2);
  } finally {
    console.log = originalLog;
  }
});

test("missed scheduler clears invalid FCM token", async (t) => {
  if (getCurrentISTMinutes() < 2) {
    t.skip("Cannot safely test previous minutes across midnight");
    return;
  }

  let clearedUserId;
  let clearedUpdate;

  const originalLog = console.log;
  const originalError = console.error;

  console.log = () => {};
  console.error = () => {};

  try {
    const medicine = {
      _id: "medicine123",
      name: "Test Medicine",
      time: getPastMedicineTime(),
      patientId: "patient123",
      save: async () => {},
    };

    const patient = {
      _id: "patient123",
      email: "patient@example.com",
      fcmToken: "invalid-token",
    };

    const scheduler = createScheduler({
      medicine: {
        find: async () => [medicine],
      },
      user: {
        findById: async () => patient,
        findByIdAndUpdate: async (id, update) => {
          clearedUserId = id;
          clearedUpdate = update;
        },
      },
      patientCaregiver: {
        findOne: async () => null,
      },
      admin: {
        messaging: () => ({
          send: async () => {
            const error = new Error("Invalid token");
            error.code = "messaging/invalid-registration-token";
            throw error;
          },
        }),
      },
      socket: {
        getIO: () => ({
          emit: () => {},
        }),
      },
    });

    await scheduler.run();

    assert.equal(clearedUserId, "patient123");
    assert.deepEqual(clearedUpdate, {
      $set: { fcmToken: "" },
    });
  } finally {
    console.log = originalLog;
    console.error = originalError;
  }
});