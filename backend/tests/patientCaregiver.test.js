const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const request = require("supertest");
const proxyquire = require("proxyquire").noCallThru();

function createTestApp(userMock = {}, patientCaregiverMock = {}) {
  const controller = proxyquire(
    "../controllers/patientCaregiverController",
    {
      "../models/User": userMock,
      "../models/PatientCaregiver": patientCaregiverMock,
    }
  );

  const routes = proxyquire(
    "../routes/patientCaregiverRoutes",
    {
      "../controllers/patientCaregiverController": controller,
    }
  );

  const app = express();
  app.use(express.json());
  app.use("/api/patient-caregiver", routes);

  return app;
}

test("POST /link successfully links a caregiver", async () => {
  const caregiver = { _id: "caregiver123", role: "caregiver" };
  const createdLink = {
    _id: "link123",
    patientId: "patient123",
    caregiverId: "caregiver123",
  };

  const app = createTestApp(
    {
      findOne: async (query) => {
        assert.deepEqual(query, {
          email: "caregiver@example.com",
          role: "caregiver",
        });
        return caregiver;
      },
    },
    {
      create: async (data) => {
        assert.deepEqual(data, {
          patientId: "patient123",
          caregiverId: "caregiver123",
        });
        return createdLink;
      },
    }
  );

  const response = await request(app)
    .post("/api/patient-caregiver/link")
    .send({
      patientId: "patient123",
      caregiverEmail: "caregiver@example.com",
    });

  assert.equal(response.status, 201);
  assert.deepEqual(response.body, createdLink);
});

test("POST /link returns 404 when caregiver account is not found", async () => {
  const app = createTestApp(
    { findOne: async () => null },
    { create: async () => assert.fail("Create should not run") }
  );

  const response = await request(app)
    .post("/api/patient-caregiver/link")
    .send({
      patientId: "patient123",
      caregiverEmail: "unknown@example.com",
    });

  assert.equal(response.status, 404);
  assert.equal(response.body.message, "Caregiver account not found");
});

test("POST /link handles database errors", async () => {
  const app = createTestApp({
    findOne: async () => {
      throw new Error("Caregiver lookup failed");
    },
  });

  const response = await request(app)
    .post("/api/patient-caregiver/link")
    .send({
      patientId: "patient123",
      caregiverEmail: "caregiver@example.com",
    });

  assert.equal(response.status, 500);
  assert.equal(response.body.message, "Caregiver lookup failed");
});

test("GET /caregiver/:caregiverId returns linked patients", async () => {
  const links = [
    { patientId: "patient1", caregiverId: "caregiver123" },
    { patientId: "patient2", caregiverId: "caregiver123" },
  ];

  const app = createTestApp(
    {},
    {
      find: async (query) => {
        assert.deepEqual(query, { caregiverId: "caregiver123" });
        return links;
      },
    }
  );

  const response = await request(app)
    .get("/api/patient-caregiver/caregiver/caregiver123");

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, links);
});

test("GET /caregiver/:caregiverId handles database errors", async () => {
  const app = createTestApp(
    {},
    {
      find: async () => {
        throw new Error("Links fetch failed");
      },
    }
  );

  const response = await request(app)
    .get("/api/patient-caregiver/caregiver/caregiver123");

  assert.equal(response.status, 500);
  assert.equal(response.body.message, "Links fetch failed");
});

test("GET /dashboard/:caregiverId returns populated patient", async () => {
  const patient = {
    _id: "patient123",
    name: "Test Patient",
    email: "patient@example.com",
  };

  const app = createTestApp(
    {},
    {
      findOne: (query) => {
        assert.deepEqual(query, { caregiverId: "caregiver123" });

        return {
          populate: async (field) => {
            assert.equal(field, "patientId");
            return { patientId: patient };
          },
        };
      },
    }
  );

  const response = await request(app)
    .get("/api/patient-caregiver/dashboard/caregiver123");

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, patient);
});

test("GET /dashboard/:caregiverId returns 404 when no patient is linked", async () => {
  const app = createTestApp(
    {},
    {
      findOne: () => ({
        populate: async () => null,
      }),
    }
  );

  const response = await request(app)
    .get("/api/patient-caregiver/dashboard/caregiver123");

  assert.equal(response.status, 404);
  assert.equal(response.body.message, "No linked patient found");
});

test("GET /dashboard/:caregiverId handles database errors", async () => {
  const app = createTestApp(
    {},
    {
      findOne: () => ({
        populate: async () => {
          throw new Error("Dashboard lookup failed");
        },
      }),
    }
  );

  const response = await request(app)
    .get("/api/patient-caregiver/dashboard/caregiver123");

  assert.equal(response.status, 500);
  assert.equal(response.body.message, "Dashboard lookup failed");
});

test("GET /test confirms patient caregiver route is working", async () => {
  const app = createTestApp();

  const response = await request(app)
    .get("/api/patient-caregiver/test");

  assert.equal(response.status, 200);
  assert.equal(response.text, "Patient Caregiver Route Working");
});
