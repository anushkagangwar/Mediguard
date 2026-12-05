
const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const request = require("supertest");
const proxyquire = require("proxyquire").noCallThru();

function createTestApp({
  medicineMock = {},
  patientCaregiverMock = {},
} = {}) {
  const Medicine = {
    create: async (data) => ({ _id: "medicine123", ...data }),
    find: async () => [],
    findById: async () => null,
    ...medicineMock,
  };

  const PatientCaregiver = {
    find: async () => [],
    findOne: async () => null,
    ...patientCaregiverMock,
  };

  const authMiddleware = (req, res, next) => {
    const token = req.headers.authorization;

    if (!token || !token.startsWith("Bearer ")) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    req.user = {
      _id: req.headers["x-user-id"] || "patient123",
      role: req.headers["x-role"] || "patient",
    };

    next();
  };

  const medicineRoutes = proxyquire("../routes/medicineRoutes", {
    "../models/Medicine": Medicine,
    "../models/PatientCaregiver": PatientCaregiver,
    "../middleware/authMiddleware": authMiddleware,
  });

  const app = express();
  app.use(express.json());
  app.use("/api/medicine", medicineRoutes);

  return app;
}

const auth = (role = "patient", id = "patient123") => ({
  Authorization: "Bearer test-token",
  "x-role": role,
  "x-user-id": id,
});

// AUTHENTICATION

test("rejects unauthenticated medicine requests", async () => {
  const app = createTestApp();

  const response = await request(app).get("/api/medicine");

  assert.equal(response.status, 401);
});

// CREATE MEDICINE

test("patient can create their own medicine", async () => {
  let receivedData;

  const app = createTestApp({
    medicineMock: {
      create: async (data) => {
        receivedData = data;
        return { _id: "medicine123", ...data };
      },
    },
  });

  const response = await request(app)
    .post("/api/medicine")
    .set(auth())
    .send({
      name: "Paracetamol",
      dosage: "500mg",
      time: "09:00",
      patientId: "fake-patient",
      caregiverId: "fake-caregiver",
    });

  assert.equal(response.status, 201);
  assert.equal(receivedData.patientId, "patient123");
  assert.equal(receivedData.caregiverId, undefined);
});

test("caregiver cannot create medicines", async () => {
  const app = createTestApp();

  const response = await request(app)
    .post("/api/medicine")
    .set(auth("caregiver", "caregiver123"))
    .send({
      name: "Paracetamol",
      dosage: "500mg",
      time: "09:00",
    });

  assert.equal(response.status, 403);
});

test("creation failure returns a safe error", async () => {
  const app = createTestApp({
    medicineMock: {
      create: async () => {
        throw new Error("Database error");
      },
    },
  });

  const response = await request(app)
    .post("/api/medicine")
    .set(auth())
    .send({
      name: "Paracetamol",
      dosage: "500mg",
      time: "09:00",
    });

  assert.equal(response.status, 400);
  assert.equal(response.body.message.includes("Database error"), false);
});

// GET ALL MEDICINES

test("patient can view only their own medicines", async () => {
  let receivedQuery;

  const medicines = [{ _id: "1", name: "Paracetamol" }];

  const app = createTestApp({
    medicineMock: {
      find: async (query) => {
        receivedQuery = query;
        return medicines;
      },
    },
  });

  const response = await request(app)
    .get("/api/medicine")
    .set(auth());

  assert.equal(response.status, 200);
  assert.deepEqual(receivedQuery, {
    patientId: { $in: ["patient123"] },
  });
  assert.deepEqual(response.body, medicines);
});

test("caregiver can view medicines of linked patients only", async () => {
  let receivedQuery;

  const app = createTestApp({
    patientCaregiverMock: {
      find: async (query) => {
        assert.deepEqual(query, {
          caregiverId: "caregiver123",
        });

        return [
          { patientId: "patient1" },
          { patientId: "patient2" },
        ];
      },
    },
    medicineMock: {
      find: async (query) => {
        receivedQuery = query;
        return [];
      },
    },
  });

  const response = await request(app)
    .get("/api/medicine")
    .set(auth("caregiver", "caregiver123"));

  assert.equal(response.status, 200);
  assert.deepEqual(receivedQuery, {
    patientId: { $in: ["patient1", "patient2"] },
  });
});

test("unsupported roles cannot view medicines", async () => {
  const app = createTestApp();

  const response = await request(app)
    .get("/api/medicine")
    .set(auth("admin", "admin123"));

  assert.equal(response.status, 403);
});

// GET PATIENT MEDICINES

test("patient can view their own medicines", async () => {
  const medicines = [{ _id: "1", name: "Paracetamol" }];

  let receivedQuery;

  const app = createTestApp({
    medicineMock: {
      find: async (query) => {
        receivedQuery = query;
        return medicines;
      },
    },
  });

  const response = await request(app)
    .get("/api/medicine/patient/patient123")
    .set(auth());

  assert.equal(response.status, 200);
  assert.deepEqual(receivedQuery, {
    patientId: "patient123",
  });
  assert.deepEqual(response.body, medicines);
});

test("patient cannot view another patient's medicines", async () => {
  const app = createTestApp();

  const response = await request(app)
    .get("/api/medicine/patient/otherPatient")
    .set(auth());

  assert.equal(response.status, 403);
});

test("caregiver can view linked patient's medicines", async () => {
  const app = createTestApp({
    patientCaregiverMock: {
      findOne: async (query) => {
        assert.deepEqual(query, {
          patientId: "patient123",
          caregiverId: "caregiver123",
        });

        return { patientId: "patient123" };
      },
    },
    medicineMock: {
      find: async () => [{ name: "Medicine A" }],
    },
  });

  const response = await request(app)
    .get("/api/medicine/patient/patient123")
    .set(auth("caregiver", "caregiver123"));

  assert.equal(response.status, 200);
  assert.equal(response.body.length, 1);
});

test("caregiver cannot view unlinked patient's medicines", async () => {
  const app = createTestApp({
    patientCaregiverMock: {
      findOne: async () => null,
    },
  });

  const response = await request(app)
    .get("/api/medicine/patient/otherPatient")
    .set(auth("caregiver", "caregiver123"));

  assert.equal(response.status, 403);
});

// GET CAREGIVER MEDICINES

test("caregiver can view their linked patients' medicines", async () => {
  let receivedQuery;

  const app = createTestApp({
    patientCaregiverMock: {
      find: async (query) => {
        assert.deepEqual(query, {
          caregiverId: "caregiver123",
        });

        return [{ patientId: "patient1" }];
      },
    },
    medicineMock: {
      find: async (query) => {
        receivedQuery = query;
        return [];
      },
    },
  });

  const response = await request(app)
    .get("/api/medicine/caregiver/fakeCaregiver")
    .set(auth("caregiver", "caregiver123"));

  assert.equal(response.status, 200);
  assert.deepEqual(receivedQuery, {
    patientId: { $in: ["patient1"] },
  });
});

test("patient cannot use caregiver medicines endpoint", async () => {
  const app = createTestApp();

  const response = await request(app)
    .get("/api/medicine/caregiver/caregiver123")
    .set(auth());

  assert.equal(response.status, 403);
});

// CHECK MISSED MEDICINES

test("check-missed does not update medicines from a user request", async () => {
  let databaseCalled = false;

  const app = createTestApp({
    medicineMock: {
      find: async () => {
        databaseCalled = true;
        return [];
      },
    },
  });

  const response = await request(app)
    .put("/api/medicine/check-missed")
    .set(auth());

  assert.equal(response.status, 200);
  assert.equal(databaseCalled, false);
  assert.match(response.body.message, /automatically/i);
});

// UPDATE MEDICINE

test("patient can update their own medicine", async () => {
  const medicine = {
    _id: "medicine123",
    patientId: "patient123",
    name: "Old Medicine",
    save: async function () {},
  };

  const app = createTestApp({
    medicineMock: {
      findById: async () => medicine,
    },
  });

  const response = await request(app)
    .put("/api/medicine/medicine123")
    .set(auth())
    .send({
      name: "Updated Medicine",
      patientId: "anotherPatient",
      caregiverId: "fakeCaregiver",
    });

  assert.equal(response.status, 200);
  assert.equal(medicine.name, "Updated Medicine");
  assert.equal(medicine.patientId, "patient123");
  assert.equal(medicine.caregiverId, undefined);
});

test("caregiver cannot update medicines", async () => {
  const app = createTestApp();

  const response = await request(app)
    .put("/api/medicine/medicine123")
    .set(auth("caregiver", "caregiver123"))
    .send({ status: "Taken" });

  assert.equal(response.status, 403);
});

test("patient cannot update another patient's medicine", async () => {
  const app = createTestApp({
    medicineMock: {
      findById: async () => ({
        patientId: "anotherPatient",
        save: async () => {},
      }),
    },
  });

  const response = await request(app)
    .put("/api/medicine/medicine123")
    .set(auth())
    .send({ name: "Changed" });

  assert.equal(response.status, 403);
});

test("updating a missing medicine returns 404", async () => {
  const app = createTestApp();

  const response = await request(app)
    .put("/api/medicine/missing")
    .set(auth())
    .send({ name: "Changed" });

  assert.equal(response.status, 404);
});

// DELETE MEDICINE

test("patient can delete their own medicine", async () => {
  let deleted = false;

  const app = createTestApp({
    medicineMock: {
      findById: async () => ({
        patientId: "patient123",
        deleteOne: async () => {
          deleted = true;
        },
      }),
    },
  });

  const response = await request(app)
    .delete("/api/medicine/medicine123")
    .set(auth());

  assert.equal(response.status, 200);
  assert.equal(deleted, true);
});

test("caregiver cannot delete medicines", async () => {
  const app = createTestApp();

  const response = await request(app)
    .delete("/api/medicine/medicine123")
    .set(auth("caregiver", "caregiver123"));

  assert.equal(response.status, 403);
});

test("patient cannot delete another patient's medicine", async () => {
  const app = createTestApp({
    medicineMock: {
      findById: async () => ({
        patientId: "anotherPatient",
        deleteOne: async () => {},
      }),
    },
  });

  const response = await request(app)
    .delete("/api/medicine/medicine123")
    .set(auth());

  assert.equal(response.status, 403);
});

test("deleting a missing medicine returns 404", async () => {
  const app = createTestApp();

  const response = await request(app)
    .delete("/api/medicine/missing")
    .set(auth());

  assert.equal(response.status, 404);
});
