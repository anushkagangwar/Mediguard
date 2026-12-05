
const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const request = require("supertest");
const proxyquire = require("proxyquire").noCallThru();

function createTestApp({
  userMock = {},
  notificationMock = {},
} = {}) {
  const User = {
    findOneAndUpdate: async () => null,
    ...userMock,
  };

  const Notification = {
    find: () => ({
      sort: async () => [],
    }),
    countDocuments: async () => 0,
    findByIdAndUpdate: async () => null,
    findByIdAndDelete: async () => null,
    ...notificationMock,
  };

  const notificationRoutes = proxyquire(
    "../routes/notificationRoutes",
    {
      "../models/User": User,
      "../models/Notification": Notification,
    }
  );

  const app = express();
  app.use(express.json());
  app.use("/api/notification", notificationRoutes);

  return app;
}

// SAVE FCM TOKEN
test("POST /api/notification/save-token saves FCM token", async () => {
  let receivedFilter;
  let receivedUpdate;
  let receivedOptions;

  const user = {
    _id: "user123",
    email: "test@example.com",
    fcmToken: "test-fcm-token",
  };

  const app = createTestApp({
    userMock: {
      findOneAndUpdate: async (filter, update, options) => {
        receivedFilter = filter;
        receivedUpdate = update;
        receivedOptions = options;
        return user;
      },
    },
  });

  const response = await request(app)
    .post("/api/notification/save-token")
    .send({
      email: "test@example.com",
      fcmToken: "test-fcm-token",
    });

  assert.equal(response.status, 200);
  assert.deepEqual(receivedFilter, { email: "test@example.com" });
  assert.deepEqual(receivedUpdate, { fcmToken: "test-fcm-token" });
  assert.deepEqual(receivedOptions, { new: true });
  assert.equal(response.body.message, "FCM Token Saved");
  assert.deepEqual(response.body.user, user);
});

test("POST /api/notification/save-token returns 404 when user does not exist", async () => {
  const app = createTestApp({
    userMock: {
      findOneAndUpdate: async () => null,
    },
  });

  const response = await request(app)
    .post("/api/notification/save-token")
    .send({
      email: "unknown@example.com",
      fcmToken: "test-token",
    });

  assert.equal(response.status, 404);
  assert.equal(response.body.message, "User not found");
});

test("POST /api/notification/save-token handles database errors", async () => {
  const app = createTestApp({
    userMock: {
      findOneAndUpdate: async () => {
        throw new Error("Token save failed");
      },
    },
  });

  const response = await request(app)
    .post("/api/notification/save-token")
    .send({
      email: "test@example.com",
      fcmToken: "test-token",
    });

  assert.equal(response.status, 500);
  assert.equal(response.body.message, "Token save failed");
});

// GET PATIENT NOTIFICATIONS
test("GET /api/notification/patient/:patientId returns sorted notifications", async () => {
  const notifications = [
    { _id: "2", message: "Latest notification" },
    { _id: "1", message: "Older notification" },
  ];

  let receivedQuery;
  let receivedSort;

  const app = createTestApp({
    notificationMock: {
      find: (query) => {
        receivedQuery = query;

        return {
          sort: async (sortOptions) => {
            receivedSort = sortOptions;
            return notifications;
          },
        };
      },
    },
  });

  const response = await request(app).get(
    "/api/notification/patient/patient123"
  );

  assert.equal(response.status, 200);
  assert.deepEqual(receivedQuery, { patientId: "patient123" });
  assert.deepEqual(receivedSort, { createdAt: -1 });
  assert.deepEqual(response.body, notifications);
});

test("GET /api/notification/patient/:patientId handles database errors", async () => {
  const app = createTestApp({
    notificationMock: {
      find: () => ({
        sort: async () => {
          throw new Error("Notification fetch failed");
        },
      }),
    },
  });

  const response = await request(app).get(
    "/api/notification/patient/patient123"
  );

  assert.equal(response.status, 500);
  assert.equal(response.body.error, "Notification fetch failed");
});

// GET UNREAD COUNT
test("GET /api/notification/unread/:patientId returns unread count", async () => {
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
    "/api/notification/unread/patient123"
  );

  assert.equal(response.status, 200);
  assert.deepEqual(receivedQuery, {
    patientId: "patient123",
    isRead: false,
  });
  assert.deepEqual(response.body, { count: 3 });
});

test("GET /api/notification/unread/:patientId handles database errors", async () => {
  const app = createTestApp({
    notificationMock: {
      countDocuments: async () => {
        throw new Error("Unread count failed");
      },
    },
  });

  const response = await request(app).get(
    "/api/notification/unread/patient123"
  );

  assert.equal(response.status, 500);
  assert.equal(response.body.message, "Unread count failed");
});

// MARK AS READ
test("PUT /api/notification/:id/read marks notification as read", async () => {
  let receivedId;
  let receivedUpdate;
  let receivedOptions;

  const notification = {
    _id: "notification123",
    isRead: true,
  };

  const app = createTestApp({
    notificationMock: {
      findByIdAndUpdate: async (id, update, options) => {
        receivedId = id;
        receivedUpdate = update;
        receivedOptions = options;
        return notification;
      },
    },
  });

  const response = await request(app).put(
    "/api/notification/notification123/read"
  );

  assert.equal(response.status, 200);
  assert.equal(receivedId, "notification123");
  assert.deepEqual(receivedUpdate, { isRead: true });
  assert.deepEqual(receivedOptions, { returnDocument: "after" });
  assert.deepEqual(response.body, notification);
});

test("PUT /api/notification/:id/read handles database errors", async () => {
  const app = createTestApp({
    notificationMock: {
      findByIdAndUpdate: async () => {
        throw new Error("Mark as read failed");
      },
    },
  });

  const response = await request(app).put(
    "/api/notification/notification123/read"
  );

  assert.equal(response.status, 500);
  assert.equal(response.body.error, "Mark as read failed");
});

// DELETE NOTIFICATION
test("DELETE /api/notification/:id deletes notification", async () => {
  let receivedId;

  const app = createTestApp({
    notificationMock: {
      findByIdAndDelete: async (id) => {
        receivedId = id;
        return { _id: id };
      },
    },
  });

  const response = await request(app).delete(
    "/api/notification/notification123"
  );

  assert.equal(response.status, 200);
  assert.equal(receivedId, "notification123");
  assert.equal(response.body.message, "Notification deleted");
});

test("DELETE /api/notification/:id handles database errors", async () => {
  const app = createTestApp({
    notificationMock: {
      findByIdAndDelete: async () => {
        throw new Error("Notification delete failed");
      },
    },
  });

  const response = await request(app).delete(
    "/api/notification/notification123"
  );

  assert.equal(response.status, 500);
  assert.equal(response.body.error, "Notification delete failed");
});

