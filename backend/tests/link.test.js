const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const request = require("supertest");
const proxyquire = require("proxyquire").noCallThru();

function createTestApp(patientCaregiverMock, userMock) {
  const controller = proxyquire(
    "../controllers/linkController",
    {
      "../models/User": userMock,
      "../models/PatientCaregiver": patientCaregiverMock,
    }
  );

  const routes = proxyquire("../routes/linkRoutes", {
    "../controllers/linkController": controller,
    "../controllers/patientCaregiverController": {
      linkCaregiver: (req, res) => res.status(200).json({ message: "Link route works" }),
    },
  });

  const app = express();
  app.use(express.json());
  app.use("/api/link", routes);

  return app;
}

test("GET /patient/:caregiverId returns patient details", async () => {
  const patient = {
    _id: "patient123",
    name: "Test Patient",
    email: "patient@example.com",
  };

  const app = createTestApp(
    {
      findOne: async (query) => {
        assert.deepEqual(query, { caregiverId: "caregiver123" });
        return { patientId: "patient123" };
      },
    },
    {
      findById: (id) => {
        assert.equal(id, "patient123");

        return {
          select: async (fields) => {
            assert.equal(fields, "-password");
            return patient;
          },
        };
      },
    }
  );

  const response = await request(app)
    .get("/api/link/patient/caregiver123");

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.patient, patient);
  assert.equal(response.body.patient.password, undefined);
});

test("GET /patient/:caregiverId returns 404 when no patient is linked", async () => {
  const app = createTestApp(
    { findOne: async () => null },
    { findById: () => assert.fail("Patient should not be fetched") }
  );

  const response = await request(app)
    .get("/api/link/patient/caregiver123");

  assert.equal(response.status, 404);
  assert.equal(
    response.body.message,
    "No patient linked to this caregiver"
  );
});

test("GET /patient/:caregiverId handles database errors", async () => {
  const app = createTestApp(
    {
      findOne: async () => {
        throw new Error("Patient link lookup failed");
      },
    },
    {}
  );

  const response = await request(app)
    .get("/api/link/patient/caregiver123");

  assert.equal(response.status, 500);
  assert.equal(response.body.message, "Patient link lookup failed");
});

test("GET /patient/:caregiverId handles patient lookup errors", async () => {
  const app = createTestApp(
    {
      findOne: async () => ({ patientId: "patient123" }),
    },
    {
      findById: () => ({
        select: async () => {
          throw new Error("Patient lookup failed");
        },
      }),
    }
  );

  const response = await request(app)
    .get("/api/link/patient/caregiver123");

  assert.equal(response.status, 500);
  assert.equal(response.body.message, "Patient lookup failed");
});
