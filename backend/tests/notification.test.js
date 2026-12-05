
const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const request = require("supertest");
const proxyquire = require("proxyquire").noCallThru();

const PATIENT_ID = "aaaaaaaaaaaaaaaaaaaaaaaa";
const OTHER_PATIENT_ID = "bbbbbbbbbbbbbbbbbbbbbbbb";
const CAREGIVER_ID = "cccccccccccccccccccccccc";
const NOTIFICATION_ID = "dddddddddddddddddddddddd";

function createTestApp({
  user = {
    _id: PATIENT_ID,
    role: "patient",
  },
  userMock = {},
  notificationMock = {},
  patientCaregiverMock = {},
} = {}) {
  const User = {
    findByIdAndUpdate: async () => null,
    ...userMock,
  };

  const Notification = {
    find: () => ({
      sort: async () => [],
    }),
    countDocuments: async () => 0,
    findById: async () => null,
    ...notificationMock,
  };

  const PatientCaregiver = {
    findOne: async () => null,
    ...patientCaregiverMock,
  };

  const authMiddleware = (req, res, next) => {
    if (!user) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    req.user = user;
    next();
  };

  const notificationRoutes = proxyquire(
    "../routes/notificationRoutes",
    {
      "../models/User": User,
      "../models/Notification": Notification,
      "../models/PatientCaregiver": PatientCaregiver,
      "../middleware/authMiddleware": authMiddleware,
    }
  );

  const app = express();
  app.use(express.json());
  app.use("/api/notification", notificationRoutes);

  return app;
}

// AUTHENTICATION
test("rejects unauthenticated notification requests", async () => {
  const app = createTestApp({
    user: null,
  });

  const response = await request(app).get(
    `/api/notification/patient/${PATIENT_ID}`
  );

  assert.equal(response.status, 401);
});

// SAVE FCM TOKEN
test("saves FCM token for authenticated user only", async () => {
  let receivedId;
  let receivedUpdate;
  let receivedOptions;

  const app = createTestApp({
    user: {
      _id: PATIENT_ID,
      role: "patient",
    },
    userMock: {
      findByIdAndUpdate: async (id, update, options) => {
        receivedId = id;
        receivedUpdate = update;
        receivedOptions = options;
        return { _id: id };
      },
    },
  });

  const response = await request(app)
    .post("/api/notification/save-token")
    .send({
      email: "someone-else@example.com",
      fcmToken: "test-fcm-token",
    });

  assert.equal(response.status, 200);
  assert.equal(receivedId, PATIENT_ID);
  assert.deepEqual(receivedUpdate, {
    fcmToken: "test-fcm-token",
  });
  assert.equal(receivedOptions.new, true);
  assert.equal(response.body.message, "FCM token saved successfully");
  assert.equal(response.body.user, undefined);
});

test("rejects missing FCM token", async () => {
  const app = createTestApp();

  const response = await request(app)
    .post("/api/notification/save-token")
    .send({});

  assert.equal(response.status, 400);
});

test("rejects empty FCM token", async () => {
  const app = createTestApp();

  const response = await request(app)
    .post("/api/notification/save-token")
    .send({
      fcmToken: "   ",
    });

  assert.equal(response.status, 400);
});

test("handles FCM token database errors safely", async () => {
  const app = createTestApp({
    userMock: {
      findByIdAndUpdate: async () => {
        throw new Error("Sensitive database details");
      },
    },
  });

  const response = await request(app)
    .post("/api/notification/save-token")
    .send({
      fcmToken: "test-token",
    });

  assert.equal(response.status, 500);
  assert.equal(
    response.body.message,
    "Unable to save notification token"
  );
});

// GET PATIENT NOTIFICATIONS
test("patient can fetch their own sorted notifications", async () => {
  const notifications = [
    { _id: "2", title: "Latest notification" },
    { _id: "1", title: "Older notification" },
  ];

  let receivedQuery;
  let receivedSort;

  const app = createTestApp({
    notificationMock: {
      find: (query) => {
        receivedQuery = query;

        return {
          sort: async (options) => {
            receivedSort = options;
            return notifications;
          },
        };
      },
    },
  });

  const response = await request(app).get(
    `/api/notification/patient/${PATIENT_ID}`
  );

  assert.equal(response.status, 200);
  assert.deepEqual(receivedQuery, {
    patientId: PATIENT_ID,
  });
  assert.deepEqual(receivedSort, {
    createdAt: -1,
  });
  assert.deepEqual(response.body, notifications);
});

test("patient cannot fetch another patient's notifications", async () => {
  const app = createTestApp();

  const response = await request(app).get(
    `/api/notification/patient/${OTHER_PATIENT_ID}`
  );

  assert.equal(response.status, 403);
});

test("rejects invalid patient ID", async () => {
  const app = createTestApp();

  const response = await request(app).get(
    "/api/notification/patient/invalid-id"
  );

  assert.equal(response.status, 400);
});

test("linked caregiver can fetch patient's notifications", async () => {
  const notifications = [
    { _id: "1", title: "Medicine reminder" },
  ];

  let receivedLinkQuery;

  const app = createTestApp({
    user: {
      _id: CAREGIVER_ID,
      role: "caregiver",
    },
    patientCaregiverMock: {
      findOne: async (query) => {
        receivedLinkQuery = query;
        return { patientId: PATIENT_ID };
      },
    },
    notificationMock: {
      find: () => ({
        sort: async () => notifications,
      }),
    },
  });

  const response = await request(app).get(
    `/api/notification/patient/${PATIENT_ID}`
  );

  assert.equal(response.status, 200);
  assert.deepEqual(receivedLinkQuery, {
    patientId: PATIENT_ID,
    caregiverId: CAREGIVER_ID,
  });
  assert.deepEqual(response.body, notifications);
});

test("unlinked caregiver cannot fetch patient notifications", async () => {
  const app = createTestApp({
    user: {
      _id: CAREGIVER_ID,
      role: "caregiver",
    },
  });

  const response = await request(app).get(
    `/api/notification/patient/${PATIENT_ID}`
  );

  assert.equal(response.status, 403);
});

test("handles notification fetch database errors safely", async () => {
  const app = createTestApp({
    notificationMock: {
      find: () => ({
        sort: async () => {
          throw new Error("Sensitive database details");
        },
      }),
    },
  });

  const response = await request(app).get(
    `/api/notification/patient/${PATIENT_ID}`
  );

  assert.equal(response.status, 500);
  assert.equal(
    response.body.message,
    "Unable to fetch notifications"
  );
});

// GET UNREAD COUNT
test("patient can fetch their own unread count", async () => {
  let receivedQuery;

  const app = createTestApp({
    notificationMock: {
      countDocuments: async (query) => {
        receivedQuery = query;
        return 3;
      },
    },
  });

  const response = await request(app).get(
    `/api/notification/unread/${PATIENT_ID}`
  );

  assert.equal(response.status, 200);
  assert.deepEqual(receivedQuery, {
    patientId: PATIENT_ID,
    isRead: false,
  });
  assert.deepEqual(response.body, {
    count: 3,
  });
});

test("patient cannot fetch another patient's unread count", async () => {
  const app = createTestApp();

  const response = await request(app).get(
    `/api/notification/unread/${OTHER_PATIENT_ID}`
  );

  assert.equal(response.status, 403);
});

test("linked caregiver can fetch patient's unread count", async () => {
  const app = createTestApp({
    user: {
      _id: CAREGIVER_ID,
      role: "caregiver",
    },
    patientCaregiverMock: {
      findOne: async () => ({
        patientId: PATIENT_ID,
      }),
    },
    notificationMock: {
      countDocuments: async () => 5,
    },
  });

  const response = await request(app).get(
    `/api/notification/unread/${PATIENT_ID}`
  );

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, {
    count: 5,
  });
});

test("handles unread count database errors safely", async () => {
  const app = createTestApp({
    notificationMock: {
      countDocuments: async () => {
        throw new Error("Sensitive database details");
      },
    },
  });

  const response = await request(app).get(
    `/api/notification/unread/${PATIENT_ID}`
  );

  assert.equal(response.status, 500);
  assert.equal(
    response.body.message,
    "Unable to fetch unread notification count"
  );
});

// MARK AS READ
test("patient can mark their own notification as read", async () => {
  let saved = false;

  const notification = {
    _id: NOTIFICATION_ID,
    patientId: PATIENT_ID,
    isRead: false,
    save: async function () {
      saved = true;
      return this;
    },
  };

  const app = createTestApp({
    notificationMock: {
      findById: async () => notification,
    },
  });

  const response = await request(app).put(
    `/api/notification/${NOTIFICATION_ID}/read`
  );

  assert.equal(response.status, 200);
  assert.equal(saved, true);
  assert.equal(notification.isRead, true);
  assert.equal(
    response.body.message,
    "Notification marked as read"
  );
});

test("patient cannot mark another patient's notification as read", async () => {
  const notification = {
    _id: NOTIFICATION_ID,
    patientId: OTHER_PATIENT_ID,
    isRead: false,
    save: async () => {
      assert.fail("Unauthorized notification must not be saved");
    },
  };

  const app = createTestApp({
    notificationMock: {
      findById: async () => notification,
    },
  });

  const response = await request(app).put(
    `/api/notification/${NOTIFICATION_ID}/read`
  );

  assert.equal(response.status, 403);
});

test("returns 404 when notification does not exist", async () => {
  const app = createTestApp({
    notificationMock: {
      findById: async () => null,
    },
  });

  const response = await request(app).put(
    `/api/notification/${NOTIFICATION_ID}/read`
  );

  assert.equal(response.status, 404);
});

test("rejects invalid notification ID when marking as read", async () => {
  const app = createTestApp();

  const response = await request(app).put(
    "/api/notification/invalid-id/read"
  );

  assert.equal(response.status, 400);
});

test("linked caregiver can mark linked patient's notification as read", async () => {
  const notification = {
    _id: NOTIFICATION_ID,
    patientId: PATIENT_ID,
    isRead: false,
    save: async function () {
      return this;
    },
  };

  const app = createTestApp({
    user: {
      _id: CAREGIVER_ID,
      role: "caregiver",
    },
    patientCaregiverMock: {
      findOne: async () => ({
        patientId: PATIENT_ID,
      }),
    },
    notificationMock: {
      findById: async () => notification,
    },
  });

  const response = await request(app).put(
    `/api/notification/${NOTIFICATION_ID}/read`
  );

  assert.equal(response.status, 200);
  assert.equal(notification.isRead, true);
});

// DELETE NOTIFICATION
test("patient can delete their own notification", async () => {
  let deleted = false;

  const notification = {
    _id: NOTIFICATION_ID,
    patientId: PATIENT_ID,
    deleteOne: async () => {
      deleted = true;
    },
  };

  const app = createTestApp({
    notificationMock: {
      findById: async () => notification,
    },
  });

  const response = await request(app).delete(
    `/api/notification/${NOTIFICATION_ID}`
  );

  assert.equal(response.status, 200);
  assert.equal(deleted, true);
  assert.equal(
    response.body.message,
    "Notification deleted successfully"
  );
});

test("patient cannot delete another patient's notification", async () => {
  const notification = {
    _id: NOTIFICATION_ID,
    patientId: OTHER_PATIENT_ID,
    deleteOne: async () => {
      assert.fail("Unauthorized notification must not be deleted");
    },
  };

  const app = createTestApp({
    notificationMock: {
      findById: async () => notification,
    },
  });

  const response = await request(app).delete(
    `/api/notification/${NOTIFICATION_ID}`
  );

  assert.equal(response.status, 403);
});

test("returns 404 when deleting a missing notification", async () => {
  const app = createTestApp({
    notificationMock: {
      findById: async () => null,
    },
  });

  const response = await request(app).delete(
    `/api/notification/${NOTIFICATION_ID}`
  );

  assert.equal(response.status, 404);
});

test("rejects invalid notification ID when deleting", async () => {
  const app = createTestApp();

  const response = await request(app).delete(
    "/api/notification/invalid-id"
  );

  assert.equal(response.status, 400);
});

test("linked caregiver can delete linked patient's notification", async () => {
  let deleted = false;

  const notification = {
    _id: NOTIFICATION_ID,
    patientId: PATIENT_ID,
    deleteOne: async () => {
      deleted = true;
    },
  };

  const app = createTestApp({
    user: {
      _id: CAREGIVER_ID,
      role: "caregiver",
    },
    patientCaregiverMock: {
      findOne: async () => ({
        patientId: PATIENT_ID,
      }),
    },
    notificationMock: {
      findById: async () => notification,
    },
  });

  const response = await request(app).delete(
    `/api/notification/${NOTIFICATION_ID}`
  );

  assert.equal(response.status, 200);
  assert.equal(deleted, true);
});

test("handles notification delete database errors safely", async () => {
  const app = createTestApp({
    notificationMock: {
      findById: async () => ({
        _id: NOTIFICATION_ID,
        patientId: PATIENT_ID,
        deleteOne: async () => {
          throw new Error("Sensitive database details");
        },
      }),
    },
  });

  const response = await request(app).delete(
    `/api/notification/${NOTIFICATION_ID}`
  );

  assert.equal(response.status, 500);
  assert.equal(
    response.body.message,
    "Unable to delete notification"
  );
});
