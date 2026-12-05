const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const request = require("supertest");
const proxyquire = require("proxyquire").noCallThru();

function createTestApp({
  caregiverMock = {},
  userMock = {},
  patientCaregiverMock = {},
} = {}) {
  const Caregiver = {
    findOne: async () => null,
    create: async (data) => data,
    ...caregiverMock,
  };

  const User = {
    findOne: async () => null,
    ...userMock,
  };

  const PatientCaregiver = {
    findOneAndUpdate: async () => null,
    ...patientCaregiverMock,
  };

  const controller = proxyquire("../controllers/caregiverController", {
    "../models/caregiver": Caregiver,
    "../models/User": User,
    "../models/PatientCaregiver": PatientCaregiver,
  });

  const router = express.Router();
  router.post("/", controller.addCaregiver);
  router.get("/:patientId", controller.getCaregiver);

  const app = express();
  app.use(express.json());
  app.use("/api/caregiver", router);

  return app;
}

const caregiverData = {
  patientId: "patient123",
  name: "Anoop",
  relationship: "Father",
  phone: "9876543210",
  email: "caregiver@example.com",
};

// ADD CAREGIVER

test("POST /api/caregiver rejects missing required fields", async () => {
  const app = createTestApp();

  const response = await request(app)
    .post("/api/caregiver")
    .send({ name: "Anoop" });

  assert.equal(response.status, 400);
  assert.equal(
    response.body.message,
    "Patient ID, caregiver name and email are required"
  );
});

test("POST /api/caregiver creates new caregiver details", async () => {
  let createdData;

  const app = createTestApp({
    caregiverMock: {
      findOne: async () => null,
      create: async (data) => {
        createdData = data;
        return { _id: "caregiver123", ...data };
      },
    },
  });

  const response = await request(app)
    .post("/api/caregiver")
    .send(caregiverData);

  assert.equal(response.status, 200);
  assert.deepEqual(createdData, caregiverData);
  assert.equal(response.body.caregiver.name, "Anoop");
  assert.equal(response.body.linked, false);
  assert.equal(
    response.body.message,
    "Caregiver details saved. Caregiver account is not registered yet."
  );
});

test("POST /api/caregiver updates existing caregiver details", async () => {
  let saved = false;

  const existingCaregiver = {
    patientId: "patient123",
    name: "Old Name",
    relationship: "Friend",
    phone: "1111111111",
    email: "old@example.com",
    save: async function () {
      saved = true;
    },
  };

  const app = createTestApp({
    caregiverMock: {
      findOne: async () => existingCaregiver,
    },
  });

  const response = await request(app)
    .post("/api/caregiver")
    .send(caregiverData);

  assert.equal(response.status, 200);
  assert.equal(saved, true);
  assert.equal(existingCaregiver.name, "Anoop");
  assert.equal(existingCaregiver.relationship, "Father");
  assert.equal(existingCaregiver.phone, "9876543210");
  assert.equal(existingCaregiver.email, "caregiver@example.com");
  assert.equal(response.body.caregiver.name, "Anoop");
});

test("POST /api/caregiver links a registered caregiver account", async () => {
  let userQuery;
  let linkQuery;
  let linkUpdate;
  let linkOptions;

  const caregiverUser = {
    _id: "registered-caregiver123",
    role: "caregiver",
  };

  const app = createTestApp({
    caregiverMock: {
      findOne: async () => null,
      create: async (data) => ({ _id: "details123", ...data }),
    },
    userMock: {
      findOne: async (query) => {
        userQuery = query;
        return caregiverUser;
      },
    },
    patientCaregiverMock: {
      findOneAndUpdate: async (query, update, options) => {
        linkQuery = query;
        linkUpdate = update;
        linkOptions = options;
        return {};
      },
    },
  });

  const response = await request(app)
    .post("/api/caregiver")
    .send(caregiverData);

  assert.equal(response.status, 200);
  assert.deepEqual(userQuery, {
    email: "caregiver@example.com",
    role: "caregiver",
  });
  assert.deepEqual(linkQuery, {
    patientId: "patient123",
    caregiverId: "registered-caregiver123",
  });
  assert.deepEqual(linkUpdate, {
    $setOnInsert: {
      patientId: "patient123",
      caregiverId: "registered-caregiver123",
    },
  });
  assert.deepEqual(linkOptions, {
    upsert: true,
    new: true,
  });
  assert.equal(response.body.linked, true);
  assert.equal(
    response.body.message,
    "Caregiver saved and linked successfully"
  );
});

test("POST /api/caregiver handles database errors", async () => {
  const app = createTestApp({
    caregiverMock: {
      findOne: async () => {
        throw new Error("Caregiver database error");
      },
    },
  });

  const response = await request(app)
    .post("/api/caregiver")
    .send(caregiverData);

  assert.equal(response.status, 500);
  assert.equal(response.body.message, "Caregiver database error");
});

test("POST /api/caregiver handles caregiver linking errors", async () => {
  const app = createTestApp({
    userMock: {
      findOne: async () => {
        throw new Error("User lookup failed");
      },
    },
  });

  const response = await request(app)
    .post("/api/caregiver")
    .send(caregiverData);

  assert.equal(response.status, 500);
  assert.equal(response.body.message, "User lookup failed");
});

// GET CAREGIVER

test("GET /api/caregiver/:patientId returns caregiver details", async () => {
  let receivedQuery;

  const caregiver = {
    _id: "caregiver123",
    name: "Anoop",
    relationship: "Father",
  };

  const app = createTestApp({
    caregiverMock: {
      findOne: async (query) => {
        receivedQuery = query;
        return caregiver;
      },
    },
  });

  const response = await request(app).get(
    "/api/caregiver/patient123"
  );

  assert.equal(response.status, 200);
  assert.deepEqual(receivedQuery, { patientId: "patient123" });
  assert.deepEqual(response.body, caregiver);
});

test("GET /api/caregiver/:patientId returns null when caregiver is not found", async () => {
  const app = createTestApp({
    caregiverMock: {
      findOne: async () => null,
    },
  });

  const response = await request(app).get(
    "/api/caregiver/patient123"
  );

  assert.equal(response.status, 200);
  assert.equal(response.body, null);
});

test("GET /api/caregiver/:patientId handles database errors", async () => {
  const app = createTestApp({
    caregiverMock: {
      findOne: async () => {
        throw new Error("Caregiver fetch failed");
      },
    },
  });

  const response = await request(app).get(
    "/api/caregiver/patient123"
  );

  assert.equal(response.status, 500);
  assert.equal(response.body.message, "Caregiver fetch failed");
});
