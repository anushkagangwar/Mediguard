
const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const request = require("supertest");
const proxyquire = require("proxyquire").noCallThru();

const CAREGIVER_ID = "507f1f77bcf86cd799439012";
const PATIENT_ID = "507f1f77bcf86cd799439011";

function createTestApp(
  patientCaregiverMock,
  userMock,
  authUser = {
    _id: CAREGIVER_ID,
    role: "caregiver",
  }
) {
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
      linkCaregiver: (req, res) =>
        res.status(200).json({ message: "Link route works" }),
    },
    "../middleware/authMiddleware": (req, res, next) => {
      if (!authUser) {
        return res.status(401).json({
          message: "Authentication required",
        });
      }

      req.user = authUser;
      next();
    },
  });

  const app = express();
  app.use(express.json());
  app.use("/api/link", routes);

  return app;
}

test("GET /patient/:caregiverId returns linked patient details safely", async () => {
  const patient = {
    _id: PATIENT_ID,
    name: "Test Patient",
    email: "patient@example.com",
    role: "patient",
  };

  const app = createTestApp(
    {
      findOne: async (query) => {
        assert.deepEqual(query, {
          caregiverId: CAREGIVER_ID,
        });

        return { patientId: PATIENT_ID };
      },
    },
    {
      findById: (id) => {
        assert.equal(id, PATIENT_ID);

        return {
          select: async (fields) => {
            assert.equal(fields, "name email role");
            return patient;
          },
        };
      },
    }
  );

  const response = await request(app)
    .get("/api/link/patient/fake-caregiver-id");

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.patient, patient);
  assert.equal(response.body.patient.password, undefined);
  assert.equal(response.body.patient.fcmToken, undefined);
});

test("GET /patient/:caregiverId rejects unauthenticated requests", async () => {
  const app = createTestApp({}, {}, null);

  const response = await request(app)
    .get("/api/link/patient/fake-caregiver-id");

  assert.equal(response.status, 401);
  assert.equal(response.body.message, "Authentication required");
});

test("GET /patient/:caregiverId rejects non-caregiver users", async () => {
  const app = createTestApp(
    {
      findOne: () => assert.fail("Database should not be queried"),
    },
    {},
    {
      _id: PATIENT_ID,
      role: "patient",
    }
  );

  const response = await request(app)
    .get("/api/link/patient/fake-caregiver-id");

  assert.equal(response.status, 403);
  assert.equal(
    response.body.message,
    "Only caregivers can access patient details"
  );
});

test("GET /patient/:caregiverId returns 404 when no patient is linked", async () => {
  const app = createTestApp(
    {
      findOne: async (query) => {
        assert.deepEqual(query, {
          caregiverId: CAREGIVER_ID,
        });

        return null;
      },
    },
    {
      findById: () => assert.fail("Patient should not be fetched"),
    }
  );

  const response = await request(app)
    .get("/api/link/patient/fake-caregiver-id");

  assert.equal(response.status, 404);
  assert.equal(
    response.body.message,
    "No patient linked to this caregiver"
  );
});

test("GET /patient/:caregiverId returns 404 when linked patient account does not exist", async () => {
  const app = createTestApp(
    {
      findOne: async () => ({
        patientId: PATIENT_ID,
      }),
    },
    {
      findById: () => ({
        select: async (fields) => {
          assert.equal(fields, "name email role");
          return null;
        },
      }),
    }
  );

  const response = await request(app)
    .get("/api/link/patient/fake-caregiver-id");

  assert.equal(response.status, 404);
  assert.equal(
    response.body.message,
    "Linked patient account not found"
  );
});

test("GET /patient/:caregiverId handles link lookup errors safely", async () => {
  const app = createTestApp(
    {
      findOne: async () => {
        throw new Error("Sensitive database details");
      },
    },
    {}
  );

  const response = await request(app)
    .get("/api/link/patient/fake-caregiver-id");

  assert.equal(response.status, 500);
  assert.equal(
    response.body.message,
    "Unable to fetch patient details"
  );
});

test("GET /patient/:caregiverId handles patient lookup errors safely", async () => {
  const app = createTestApp(
    {
      findOne: async () => ({
        patientId: PATIENT_ID,
      }),
    },
    {
      findById: () => ({
        select: async () => {
          throw new Error("Sensitive patient lookup details");
        },
      }),
    }
  );

  const response = await request(app)
    .get("/api/link/patient/fake-caregiver-id");

  assert.equal(response.status, 500);
  assert.equal(
    response.body.message,
    "Unable to fetch patient details"
  );
});
