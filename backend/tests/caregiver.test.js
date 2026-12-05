
const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const request = require("supertest");
const proxyquire = require("proxyquire").noCallThru();

const PATIENT_ID = "507f1f77bcf86cd799439011";
const CAREGIVER_ID = "507f1f77bcf86cd799439012";

function createTestApp({
  caregiverMock = {},
  userMock = {},
  patientCaregiverMock = {},
  authenticatedUser = {
    _id: PATIENT_ID,
    role: "patient",
  },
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
    findOne: async () => null,
    findOneAndUpdate: async () => null,
    ...patientCaregiverMock,
  };

  const controller = proxyquire(
    "../controllers/caregiverController",
    {
      "../models/caregiver": Caregiver,
      "../models/User": User,
      "../models/PatientCaregiver": PatientCaregiver,
    }
  );

  const router = express.Router();

  router.use((req, res, next) => {
    req.user = authenticatedUser;
    next();
  });

  router.post("/", controller.addCaregiver);
  router.get("/:patientId", controller.getCaregiver);

  const app = express();
  app.use(express.json());
  app.use("/api/caregiver", router);

  return app;
}

const caregiverData = {
  name: "Anoop",
  relationship: "Father",
  phone: "9876543210",
  email: "caregiver@example.com",
};

// ADD CAREGIVER

test("POST rejects missing required fields", async () => {
  const app = createTestApp();

  const response = await request(app)
    .post("/api/caregiver")
    .send({ name: "Anoop" });

  assert.equal(response.status, 400);
  assert.equal(
    response.body.message,
    "Name, relationship, phone and email are required"
  );
});

test("POST creates new caregiver details using authenticated patient ID", async () => {
  let createdData;

  const app = createTestApp({
    caregiverMock: {
      findOne: async (query) => {
        assert.deepEqual(query, { patientId: PATIENT_ID });
        return null;
      },
      create: async (data) => {
        createdData = data;
        return { _id: "caregiver123", ...data };
      },
    },
  });

  const response = await request(app)
    .post("/api/caregiver")
    .send({
      ...caregiverData,
      patientId: "fake-patient-id",
    });

  assert.equal(response.status, 200);
  assert.deepEqual(createdData, {
    patientId: PATIENT_ID,
    ...caregiverData,
  });
  assert.equal(response.body.caregiver.name, "Anoop");
  assert.equal(response.body.linked, false);
});

test("POST updates existing caregiver details", async () => {
  let saved = false;

  const existingCaregiver = {
    patientId: PATIENT_ID,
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
});

test("POST links a registered caregiver account", async () => {
  let userQuery;
  let linkQuery;
  let linkUpdate;
  let linkOptions;

  const caregiverUser = {
    _id: CAREGIVER_ID,
    role: "caregiver",
  };

  const app = createTestApp({
    caregiverMock: {
      create: async (data) => ({
        _id: "details123",
        ...data,
      }),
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
    patientId: PATIENT_ID,
    caregiverId: CAREGIVER_ID,
  });

  assert.deepEqual(linkUpdate, {
    $setOnInsert: {
      patientId: PATIENT_ID,
      caregiverId: CAREGIVER_ID,
    },
  });

  assert.deepEqual(linkOptions, {
    upsert: true,
    new: true,
  });

  assert.equal(response.body.linked, true);
});

test("POST rejects caregiver role", async () => {
  const app = createTestApp({
    authenticatedUser: {
      _id: CAREGIVER_ID,
      role: "caregiver",
    },
  });

  const response = await request(app)
    .post("/api/caregiver")
    .send(caregiverData);

  assert.equal(response.status, 403);
});

test("POST handles database errors", async () => {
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
  assert.equal(
    response.body.message,
    "Unable to save caregiver details"
  );
});

test("POST handles caregiver linking errors", async () => {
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
  assert.equal(
    response.body.message,
    "Unable to save caregiver details"
  );
});

// GET CAREGIVER

test("GET returns caregiver details for authenticated patient", async () => {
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

  const response = await request(app)
    .get(`/api/caregiver/${PATIENT_ID}`);

  assert.equal(response.status, 200);
  assert.deepEqual(receivedQuery, {
    patientId: PATIENT_ID,
  });
  assert.deepEqual(response.body, caregiver);
});

test("GET rejects patient accessing another patient's details", async () => {
  const app = createTestApp();

  const response = await request(app)
    .get(`/api/caregiver/${CAREGIVER_ID}`);

  assert.equal(response.status, 403);
});

test("GET returns null when caregiver details are not found", async () => {
  const app = createTestApp({
    caregiverMock: {
      findOne: async () => null,
    },
  });

  const response = await request(app)
    .get(`/api/caregiver/${PATIENT_ID}`);

  assert.equal(response.status, 200);
  assert.equal(response.body, null);
});

test("GET rejects invalid patient ID", async () => {
  const app = createTestApp();

  const response = await request(app)
    .get("/api/caregiver/invalid-id");

  assert.equal(response.status, 400);
});

test("GET handles database errors", async () => {
  const app = createTestApp({
    caregiverMock: {
      findOne: async () => {
        throw new Error("Caregiver fetch failed");
      },
    },
  });

  const response = await request(app)
    .get(`/api/caregiver/${PATIENT_ID}`);

  assert.equal(response.status, 500);
  assert.equal(
    response.body.message,
    "Unable to fetch caregiver details"
  );
});

test("GET allows caregiver to access linked patient's details", async () => {
  let linkQuery;
  let caregiverQuery;

  const app = createTestApp({
    authenticatedUser: {
      _id: CAREGIVER_ID,
      role: "caregiver",
    },
    patientCaregiverMock: {
      findOne: async (query) => {
        linkQuery = query;
        return { patientId: PATIENT_ID, caregiverId: CAREGIVER_ID };
      },
    },
    caregiverMock: {
      findOne: async (query) => {
        caregiverQuery = query;
        return { name: "Anoop" };
      },
    },
  });

  const response = await request(app)
    .get(`/api/caregiver/${PATIENT_ID}`);

  assert.equal(response.status, 200);
  assert.deepEqual(linkQuery, {
    patientId: PATIENT_ID,
    caregiverId: CAREGIVER_ID,
  });
  assert.deepEqual(caregiverQuery, {
    patientId: PATIENT_ID,
  });
  assert.equal(response.body.name, "Anoop");
});

test("GET rejects caregiver who is not linked to the patient", async () => {
  const app = createTestApp({
    authenticatedUser: {
      _id: CAREGIVER_ID,
      role: "caregiver",
    },
    patientCaregiverMock: {
      findOne: async () => null,
    },
  });

  const response = await request(app)
    .get(`/api/caregiver/${PATIENT_ID}`);

  assert.equal(response.status, 403);
});
