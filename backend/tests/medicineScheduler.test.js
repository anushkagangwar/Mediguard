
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
  let scheduledCallback;
  let scheduledExpression;
  let scheduledOptions;

  const cronMock = {
    schedule: (expression, callback, options) => {
      scheduledExpression = expression;
      scheduledCallback = callback;
      scheduledOptions = options;
    },
  };

  proxyquire("../scheduler/medicineScheduler", {
    "node-cron": cronMock,

    "../models/Medicine": {
      find: async () => [],
      findOneAndUpdate: async () => null,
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
      emitToPatient: () => {},
      ...socket,
    },
  });

  return {
    run: scheduledCallback,
    expression: scheduledExpression,
    options: scheduledOptions,
  };
}

test("medicine scheduler registers a cron job every minute", () => {
  const scheduler = createScheduler();

  assert.equal(scheduler.expression, "* * * * *");
  assert.equal(typeof scheduler.run, "function");
});

test("medicine scheduler uses Asia/Kolkata timezone", () => {
  const scheduler = createScheduler();

  assert.equal(
    scheduler.options.timezone,
    "Asia/Kolkata"
  );
});

test("medicine scheduler handles database errors", async () => {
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

    await assert.doesNotReject(async () => {
      await scheduler.run();
    });
  } finally {
    console.error = originalError;
  }
});

test("medicine scheduler queries pending medicines for current time", async () => {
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

  assert.match(receivedQuery.time, /^\d{2}:\d{2}$/);
  assert.equal(receivedQuery.status, "Pending");
  assert.equal(receivedQuery.notificationSent, false);
});

test("medicine scheduler skips medicine already claimed", async () => {
  let notificationCreated = false;
  let userFetched = false;

  const scheduler = createScheduler({
    medicine: {
      find: async () => [
        {
          _id: "medicine123",
          name: "Test Medicine",
          patientId: "patient123",
        },
      ],
      findOneAndUpdate: async () => null,
    },
    user: {
      findById: async () => {
        userFetched = true;
        return null;
      },
    },
    notification: {
      create: async () => {
        notificationCreated = true;
      },
    },
  });

  await scheduler.run();

  assert.equal(notificationCreated, false);
  assert.equal(userFetched, false);
});

test("medicine scheduler creates patient notification and sends push", async () => {
  const createdNotifications = [];
  const sentPushes = [];
  const emittedEvents = [];

  const patient = {
    _id: "patient123",
    name: "Test Patient",
    email: "patient@example.com",
    fcmToken: "patient-token",
  };

  const medicine = {
    _id: "medicine123",
    name: "Test Medicine",
    patientId: "patient123",
  };

  const scheduler = createScheduler({
    medicine: {
      find: async () => [medicine],
      findOneAndUpdate: async () => ({
        ...medicine,
        notificationSent: true,
      }),
    },
    user: {
      findById: async (id) =>
        id === "patient123" ? patient : null,
    },
    notification: {
      create: async (data) => {
        createdNotifications.push(data);
        return { _id: "notification123", ...data };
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
      emitToPatient: (...args) => emittedEvents.push(args),
    },
  });

  await scheduler.run();

  assert.equal(createdNotifications.length, 1);
  assert.equal(createdNotifications[0].patientId, "patient123");
  assert.equal(createdNotifications[0].medicineId, "medicine123");
  assert.equal(createdNotifications[0].type, "Medicine Reminder");

  assert.equal(sentPushes.length, 1);
  assert.equal(sentPushes[0].token, "patient-token");

  assert.equal(emittedEvents.length, 1);
  assert.equal(emittedEvents[0][0], "patient123");
  assert.equal(emittedEvents[0][1], "newNotification");
});

test("medicine scheduler sends caregiver push when linked caregiver exists", async () => {
  const createdNotifications = [];
  const sentPushes = [];
  const emittedEvents = [];

  const medicine = {
    _id: "medicine123",
    name: "Test Medicine",
    patientId: "patient123",
  };

  const patient = {
    _id: "patient123",
    name: "Test Patient",
    fcmToken: "patient-token",
  };

  const caregiver = {
    _id: "caregiver123",
    name: "Test Caregiver",
    email: "caregiver@example.com",
    fcmToken: "caregiver-token",
  };

  const scheduler = createScheduler({
    medicine: {
      find: async () => [medicine],
      findOneAndUpdate: async () => medicine,
    },
    user: {
      findById: async (id) => {
        if (id === "patient123") return patient;
        if (id === "caregiver123") return caregiver;
        return null;
      },
    },
    notification: {
      create: async (data) => {
        createdNotifications.push(data);
        return data;
      },
    },
    patientCaregiver: {
      findOne: async () => ({
        patientId: "patient123",
        caregiverId: "caregiver123",
      }),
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
      emitToPatient: (...args) => emittedEvents.push(args),
    },
  });

  await scheduler.run();

  // Only one database notification belongs to the patient.
  assert.equal(createdNotifications.length, 1);
  assert.equal(createdNotifications[0].patientId, "patient123");
  assert.equal(createdNotifications[0].type, "Medicine Reminder");

  // Patient and linked caregiver both receive push notifications.
  assert.equal(sentPushes.length, 2);
  assert.equal(sentPushes[0].token, "patient-token");
  assert.equal(sentPushes[1].token, "caregiver-token");

  // Shared notification is emitted to the patient's authorized room.
  assert.equal(emittedEvents.length, 1);
  assert.equal(emittedEvents[0][0], "patient123");
  assert.equal(emittedEvents[0][1], "newNotification");
});

test("medicine scheduler skips notifications when patient does not exist", async () => {
  let notificationCreated = false;

  const originalLog = console.log;
  console.log = () => {};

  try {
    const medicine = {
      _id: "medicine123",
      name: "Test Medicine",
      patientId: "missing-patient",
    };

    const scheduler = createScheduler({
      medicine: {
        find: async () => [medicine],
        findOneAndUpdate: async () => medicine,
      },
      user: {
        findById: async () => null,
      },
      notification: {
        create: async () => {
          notificationCreated = true;
        },
      },
    });

    await scheduler.run();

    assert.equal(notificationCreated, false);
  } finally {
    console.log = originalLog;
  }
});

test("medicine scheduler clears invalid patient FCM token", async () => {
  let clearedUserId;
  let clearedTokenUpdate;

  const originalError = console.error;
  console.error = () => {};

  try {
    const medicine = {
      _id: "medicine123",
      name: "Test Medicine",
      patientId: "patient123",
    };

    const patient = {
      _id: "patient123",
      email: "patient@example.com",
      fcmToken: "invalid-token",
    };

    const scheduler = createScheduler({
      medicine: {
        find: async () => [medicine],
        findOneAndUpdate: async () => medicine,
      },
      user: {
        findById: async () => patient,
        findByIdAndUpdate: async (id, update) => {
          clearedUserId = id;
          clearedTokenUpdate = update;
        },
      },
      patientCaregiver: {
        findOne: async () => null,
      },
      admin: {
        messaging: () => ({
          send: async () => {
            const error = new Error("Invalid registration token");
            error.code = "messaging/invalid-registration-token";
            throw error;
          },
        }),
      },
    });

    await scheduler.run();

    assert.equal(clearedUserId, "patient123");
    assert.deepEqual(clearedTokenUpdate, {
      $set: { fcmToken: "" },
    });
  } finally {
    console.error = originalError;
  }
});
