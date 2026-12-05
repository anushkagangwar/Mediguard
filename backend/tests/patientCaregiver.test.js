
const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const request = require("supertest");
const proxyquire = require("proxyquire").noCallThru();

const PATIENT_ID = "507f1f77bcf86cd799439011";
const CAREGIVER_ID = "507f1f77bcf86cd799439012";

function createTestApp(
  userMock = {},
  patientCaregiverMock = {},
  authenticatedUser = {
    _id: PATIENT_ID,
    role: "patient",
  }
) {
  const User = {
    findOne: async () => null,
    ...userMock,
  };

  const PatientCaregiver = {
    find: async () => [],
    findOne: async () => null,
    findOneAndUpdate: async () => null,
    ...patientCaregiverMock,
  };

  const controller = proxyquire(
    "../controllers/patientCaregiverController",
    {
      "../models/User": User,
      "../models/PatientCaregiver": PatientCaregiver,
    }
  );

  const authMiddleware = (req, res, next) => {
    req.user = authenticatedUser;
    next();
  };

  const routes = proxyquire(
    "../routes/patientCaregiverRoutes",
    {
      "../controllers/patientCaregiverController": controller,
      "../middleware/authMiddleware": authMiddleware,
    }
  );

  const app = express();
  app.use(express.json());
  app.use("/api/patient-caregiver", routes);

  return app;
}

// POST LINK CAREGIVER

test("POST /link successfully links authenticated patient to caregiver", async () => {
  const caregiver = {
    _id: CAREGIVER_ID,
    role: "caregiver",
  };

  const createdLink = {
    _id: "link123",
    patientId: PATIENT_ID,
    caregiverId: CAREGIVER_ID,
  };

  let receivedQuery;
  let receivedUpdate;
  let receivedOptions;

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
      findOneAndUpdate: async (query, update, options) => {
        receivedQuery = query;
        receivedUpdate = update;
        receivedOptions = options;
        return createdLink;
      },
    }
  );

  const response = await request(app)
    .post("/api/patient-caregiver/link")
    .send({
      patientId: "fake-patient-id",
      caregiverEmail: "caregiver@example.com",
    });

  assert.equal(response.status, 200);
  assert.equal(
    response.body.message,
    "Caregiver linked successfully"
  );

  assert.deepEqual(receivedQuery, {
    patientId: PATIENT_ID,
    caregiverId: CAREGIVER_ID,
  });

  assert.deepEqual(receivedUpdate, {
    $setOnInsert: {
      patientId: PATIENT_ID,
      caregiverId: CAREGIVER_ID,
    },
  });

  assert.deepEqual(receivedOptions, {
    upsert: true,
    new: true,
  });

  assert.deepEqual(response.body.link, createdLink);
});

test("POST /link normalizes caregiver email", async () => {
  let receivedQuery;

  const app = createTestApp(
    {
      findOne: async (query) => {
        receivedQuery = query;
        return { _id: CAREGIVER_ID, role: "caregiver" };
      },
    },
    {
      findOneAndUpdate: async () => ({
        patientId: PATIENT_ID,
        caregiverId: CAREGIVER_ID,
      }),
    }
  );

  const response = await request(app)
    .post("/api/patient-caregiver/link")
    .send({
      caregiverEmail: "  CAREGIVER@EXAMPLE.COM ",
    });

  assert.equal(response.status, 200);
  assert.deepEqual(receivedQuery, {
    email: "caregiver@example.com",
    role: "caregiver",
  });
});

test("POST /link rejects missing caregiver email", async () => {
  const app = createTestApp();

  const response = await request(app)
    .post("/api/patient-caregiver/link")
    .send({});

  assert.equal(response.status, 400);
  assert.equal(
    response.body.message,
    "Caregiver email is required"
  );
});

test("POST /link returns 404 when caregiver account is not found", async () => {
  const app = createTestApp(
    { findOne: async () => null },
    {
      findOneAndUpdate: async () => {
        assert.fail("Link should not be created");
      },
    }
  );

  const response = await request(app)
    .post("/api/patient-caregiver/link")
    .send({
      caregiverEmail: "unknown@example.com",
    });

  assert.equal(response.status, 404);
  assert.equal(response.body.message, "Caregiver account not found");
});

test("POST /link rejects caregiver role", async () => {
  const app = createTestApp(
    {},
    {},
    {
      _id: CAREGIVER_ID,
      role: "caregiver",
    }
  );

  const response = await request(app)
    .post("/api/patient-caregiver/link")
    .send({
      caregiverEmail: "caregiver@example.com",
    });

  assert.equal(response.status, 403);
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
      caregiverEmail: "caregiver@example.com",
    });

  assert.equal(response.status, 500);
  assert.equal(response.body.message, "Unable to link caregiver");
});

test("POST /link handles link database errors", async () => {
  const app = createTestApp(
    {
      findOne: async () => ({
        _id: CAREGIVER_ID,
        role: "caregiver",
      }),
    },
    {
      findOneAndUpdate: async () => {
        throw new Error("Link database failed");
      },
    }
  );

  const response = await request(app)
    .post("/api/patient-caregiver/link")
    .send({
      caregiverEmail: "caregiver@example.com",
    });

  assert.equal(response.status, 500);
  assert.equal(response.body.message, "Unable to link caregiver");
});

// GET LINKED PATIENTS

test("GET /caregiver returns linked patients for authenticated caregiver", async () => {
  const links = [
    { patientId: "patient1", caregiverId: CAREGIVER_ID },
    { patientId: "patient2", caregiverId: CAREGIVER_ID },
  ];

  let receivedQuery;

  const app = createTestApp(
    {},
    {
      find: async (query) => {
        receivedQuery = query;
        return links;
      },
    },
    {
      _id: CAREGIVER_ID,
      role: "caregiver",
    }
  );

  const response = await request(app)
    .get("/api/patient-caregiver/caregiver/fake-caregiver-id");

  assert.equal(response.status, 200);
  assert.deepEqual(receivedQuery, {
    caregiverId: CAREGIVER_ID,
  });
  assert.deepEqual(response.body, links);
});

test("GET /caregiver rejects patient role", async () => {
  const app = createTestApp();

  const response = await request(app)
    .get("/api/patient-caregiver/caregiver/some-id");

  assert.equal(response.status, 403);
});

test("GET /caregiver handles database errors", async () => {
  const app = createTestApp(
    {},
    {
      find: async () => {
        throw new Error("Links fetch failed");
      },
    },
    {
      _id: CAREGIVER_ID,
      role: "caregiver",
    }
  );

  const response = await request(app)
    .get("/api/patient-caregiver/caregiver/some-id");

  assert.equal(response.status, 500);
  assert.equal(
    response.body.message,
    "Unable to fetch linked patients"
  );
});

// GET DASHBOARD PATIENT

test("GET /dashboard returns populated patient with safe fields", async () => {
  const patient = {
    _id: PATIENT_ID,
    name: "Test Patient",
    email: "patient@example.com",
    role: "patient",
  };

  let receivedQuery;
  let populateField;

  const app = createTestApp(
    {},
    {
      findOne: (query) => {
        receivedQuery = query;

        return {
          populate: async (field, projection) => {
            populateField = { field, projection };
            return { patientId: patient };
          },
        };
      },
    },
    {
      _id: CAREGIVER_ID,
      role: "caregiver",
    }
  );

  const response = await request(app)
    .get("/api/patient-caregiver/dashboard/fake-caregiver-id");

  assert.equal(response.status, 200);
  assert.deepEqual(receivedQuery, {
    caregiverId: CAREGIVER_ID,
  });
  assert.deepEqual(populateField, {
    field: "patientId",
    projection: "name email role",
  });
  assert.deepEqual(response.body, patient);
});

test("GET /dashboard rejects patient role", async () => {
  const app = createTestApp();

  const response = await request(app)
    .get("/api/patient-caregiver/dashboard/some-id");

  assert.equal(response.status, 403);
});

test("GET /dashboard returns 404 when no patient is linked", async () => {
  const app = createTestApp(
    {},
    {
      findOne: () => ({
        populate: async () => null,
      }),
    },
    {
      _id: CAREGIVER_ID,
      role: "caregiver",
    }
  );

  const response = await request(app)
    .get("/api/patient-caregiver/dashboard/some-id");

  assert.equal(response.status, 404);
  assert.equal(response.body.message, "No linked patient found");
});

test("GET /dashboard handles database errors", async () => {
  const app = createTestApp(
    {},
    {
      findOne: () => ({
        populate: async () => {
          throw new Error("Dashboard lookup failed");
        },
      }),
    },
    {
      _id: CAREGIVER_ID,
      role: "caregiver",
    }
  );

  const response = await request(app)
    .get("/api/patient-caregiver/dashboard/some-id");

  assert.equal(response.status, 500);
  assert.equal(
    response.body.message,
    "Unable to fetch dashboard patient"
  );
});

// TEST ROUTE

test("GET /test confirms authenticated route is working", async () => {
  const app = createTestApp();

  const response = await request(app)
    .get("/api/patient-caregiver/test");

  assert.equal(response.status, 200);
  assert.equal(response.text, "Patient Caregiver Route Working");
});
