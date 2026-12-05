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
    create: async () => ({}),
    find: async () => [],
    findByIdAndUpdate: async () => null,
    findByIdAndDelete: async () => null,
    ...medicineMock,
  };

  const PatientCaregiver = {
    find: async () => [],
    ...patientCaregiverMock,
  };

  const medicineRoutes = proxyquire("../routes/medicineRoutes", {
    "../models/Medicine": Medicine,
    "../models/PatientCaregiver": PatientCaregiver,
  });

  const app = express();
  app.use(express.json());
  app.use("/api/medicine", medicineRoutes);

  return app;
}

// CREATE MEDICINE
test("POST /api/medicine creates a medicine", async () => {
  const medicine = {
    _id: "medicine123",
    name: "Paracetamol",
    dosage: "500mg",
    time: "09:00",
  };

  const app = createTestApp({
    medicineMock: {
      create: async (data) => ({ _id: "medicine123", ...data }),
    },
  });

  const response = await request(app)
    .post("/api/medicine")
    .send({
      name: "Paracetamol",
      dosage: "500mg",
      time: "09:00",
    });

  assert.equal(response.status, 201);
  assert.deepEqual(response.body, medicine);
});

test("POST /api/medicine returns 500 when creation fails", async () => {
  const app = createTestApp({
    medicineMock: {
      create: async () => {
        throw new Error("Database error");
      },
    },
  });

  const response = await request(app)
    .post("/api/medicine")
    .send({
      name: "Paracetamol",
      dosage: "500mg",
      time: "09:00",
    });

  assert.equal(response.status, 500);
  assert.equal(response.body.error, "Database error");
});

// GET ALL MEDICINES
test("GET /api/medicine returns all medicines", async () => {
  const medicines = [
    { _id: "1", name: "Paracetamol" },
    { _id: "2", name: "Vitamin C" },
  ];

  const app = createTestApp({
    medicineMock: {
      find: async () => medicines,
    },
  });

  const response = await request(app).get("/api/medicine");

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, medicines);
});

test("GET /api/medicine returns 500 when fetching medicines fails", async () => {
  const app = createTestApp({
    medicineMock: {
      find: async () => {
        throw new Error("Fetch failed");
      },
    },
  });

  const response = await request(app).get("/api/medicine");

  assert.equal(response.status, 500);
  assert.equal(response.body.error, "Fetch failed");
});

// GET PATIENT MEDICINES
test("GET /api/medicine/patient/:patientId returns patient medicines", async () => {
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

  const response = await request(app).get(
    "/api/medicine/patient/patient123"
  );

  assert.equal(response.status, 200);
  assert.deepEqual(receivedQuery, { patientId: "patient123" });
  assert.deepEqual(response.body, medicines);
});

test("GET /api/medicine/patient/:patientId handles database errors", async () => {
  const app = createTestApp({
    medicineMock: {
      find: async () => {
        throw new Error("Patient medicines unavailable");
      },
    },
  });

  const response = await request(app).get(
    "/api/medicine/patient/patient123"
  );

  assert.equal(response.status, 500);
  assert.equal(response.body.error, "Patient medicines unavailable");
});

// GET CAREGIVER MEDICINES
test("GET /api/medicine/caregiver/:caregiverId returns linked patients' medicines", async () => {
  const links = [
    { patientId: "patient1" },
    { patientId: "patient2" },
  ];

  const medicines = [
    { _id: "1", patientId: "patient1", name: "Medicine A" },
    { _id: "2", patientId: "patient2", name: "Medicine B" },
  ];

  let receivedQuery;

  const app = createTestApp({
    patientCaregiverMock: {
      find: async (query) => {
        assert.deepEqual(query, { caregiverId: "caregiver123" });
        return links;
      },
    },
    medicineMock: {
      find: async (query) => {
        receivedQuery = query;
        return medicines;
      },
    },
  });

  const response = await request(app).get(
    "/api/medicine/caregiver/caregiver123"
  );

  assert.equal(response.status, 200);
  assert.deepEqual(receivedQuery, {
    patientId: { $in: ["patient1", "patient2"] },
  });
  assert.deepEqual(response.body, medicines);
});

test("GET /api/medicine/caregiver/:caregiverId handles database errors", async () => {
  const app = createTestApp({
    patientCaregiverMock: {
      find: async () => {
        throw new Error("Caregiver lookup failed");
      },
    },
  });

  const response = await request(app).get(
    "/api/medicine/caregiver/caregiver123"
  );

  assert.equal(response.status, 500);
  assert.equal(response.body.error, "Caregiver lookup failed");
});

// UPDATE MISSED MEDICINES
test("PUT /api/medicine/check-missed returns success when no medicines are pending", async () => {
  let receivedQuery;

  const app = createTestApp({
    medicineMock: {
      find: async (query) => {
        receivedQuery = query;
        return [];
      },
    },
  });

  const response = await request(app).put(
    "/api/medicine/check-missed"
  );

  assert.equal(response.status, 200);
  assert.deepEqual(receivedQuery, { status: "Pending" });
  assert.equal(response.body.message, "Missed medicines updated");
});

test("PUT /api/medicine/check-missed marks past medicines as missed", async (t) => {
  const now = new Date();
  const currentTime =
    now.getHours().toString().padStart(2, "0") +
    ":" +
    now.getMinutes().toString().padStart(2, "0");

  // At midnight, no earlier HH:mm value can be tested reliably.
  if (currentTime === "00:00") {
    t.skip("Cannot test a past HH:mm value at midnight");
    return;
  }

  const overdueMedicine = {
    time: "00:00",
    status: "Pending",
    save: async function () {
      this.saved = true;
    },
  };

  const futureMedicine = {
    time: "23:59",
    status: "Pending",
    save: async function () {
      this.saved = true;
    },
  };

  const app = createTestApp({
    medicineMock: {
      find: async () => [overdueMedicine, futureMedicine],
    },
  });

  const response = await request(app).put(
    "/api/medicine/check-missed"
  );

  assert.equal(response.status, 200);
  assert.equal(overdueMedicine.status, "Missed");
  assert.equal(overdueMedicine.saved, true);
  assert.equal(futureMedicine.status, "Pending");
  assert.equal(futureMedicine.saved, undefined);
});

test("PUT /api/medicine/check-missed handles database errors", async () => {
  const app = createTestApp({
    medicineMock: {
      find: async () => {
        throw new Error("Missed medicine check failed");
      },
    },
  });

  const response = await request(app).put(
    "/api/medicine/check-missed"
  );

  assert.equal(response.status, 500);
  assert.equal(response.body.error, "Missed medicine check failed");
});

// UPDATE MEDICINE
test("PUT /api/medicine/:id updates a medicine", async () => {
  const updatedMedicine = {
    _id: "medicine123",
    name: "Updated Medicine",
  };

  let receivedId;
  let receivedData;
  let receivedOptions;

  const app = createTestApp({
    medicineMock: {
      findByIdAndUpdate: async (id, data, options) => {
        receivedId = id;
        receivedData = data;
        receivedOptions = options;
        return updatedMedicine;
      },
    },
  });

  const response = await request(app)
    .put("/api/medicine/medicine123")
    .send({ name: "Updated Medicine" });

  assert.equal(response.status, 200);
  assert.equal(receivedId, "medicine123");
  assert.deepEqual(receivedData, { name: "Updated Medicine" });
  assert.deepEqual(receivedOptions, { new: true });
  assert.deepEqual(response.body, updatedMedicine);
});

test("PUT /api/medicine/:id handles database errors", async () => {
  const app = createTestApp({
    medicineMock: {
      findByIdAndUpdate: async () => {
        throw new Error("Update failed");
      },
    },
  });

  const response = await request(app)
    .put("/api/medicine/medicine123")
    .send({ name: "Updated Medicine" });

  assert.equal(response.status, 500);
  assert.equal(response.body.error, "Update failed");
});

// DELETE MEDICINE
test("DELETE /api/medicine/:id deletes a medicine", async () => {
  let receivedId;

  const app = createTestApp({
    medicineMock: {
      findByIdAndDelete: async (id) => {
        receivedId = id;
        return { _id: id };
      },
    },
  });

  const response = await request(app).delete(
    "/api/medicine/medicine123"
  );

  assert.equal(response.status, 200);
  assert.equal(receivedId, "medicine123");
  assert.equal(response.body.message, "Deleted successfully");
});

test("DELETE /api/medicine/:id handles database errors", async () => {
  const app = createTestApp({
    medicineMock: {
      findByIdAndDelete: async () => {
        throw new Error("Delete failed");
      },
    },
  });

  const response = await request(app).delete(
    "/api/medicine/medicine123"
  );

  assert.equal(response.status, 500);
  assert.equal(response.body.error, "Delete failed");
});
