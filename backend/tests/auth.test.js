const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const request = require("supertest");
const proxyquire = require("proxyquire").noCallThru();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = "test-secret-for-mediguard";

function createTestApp(userMock) {
  const authRoutes = proxyquire("../routes/authRoutes", {
    "../models/User": userMock,
  });

  const app = express();
  app.use(express.json());
  app.use("/api/auth", authRoutes);

  return app;
}

test("Registration should reject missing fields", async () => {
  const app = createTestApp({});
  const response = await request(app)
    .post("/api/auth/register")
    .send({});

  assert.equal(response.status, 400);
});

test("Registration should reject invalid email", async () => {
  const app = createTestApp({});
  const response = await request(app)
    .post("/api/auth/register")
    .send({
      name: "Test User",
      email: "invalid-email",
      password: "password123",
      role: "patient",
    });

  assert.equal(response.status, 400);
});

test("Registration should reject short passwords", async () => {
  const app = createTestApp({});
  const response = await request(app)
    .post("/api/auth/register")
    .send({
      name: "Test User",
      email: "test@example.com",
      password: "123",
      role: "patient",
    });

  assert.equal(response.status, 400);
});

test("Registration should reject invalid roles", async () => {
  const app = createTestApp({});
  const response = await request(app)
    .post("/api/auth/register")
    .send({
      name: "Test User",
      email: "test@example.com",
      password: "password123",
      role: "admin",
    });

  assert.equal(response.status, 400);
});

test("Login should reject missing credentials", async () => {
  const app = createTestApp({});
  const response = await request(app)
    .post("/api/auth/login")
    .send({});

  assert.equal(response.status, 400);
});

test("Registration should create a user with a hashed password", async () => {
  let savedUser;

  const userMock = {
    findOne: async () => null,
    create: async (data) => {
      savedUser = data;
      return data;
    },
  };

  const app = createTestApp(userMock);

  const response = await request(app)
    .post("/api/auth/register")
    .send({
      name: "Test User",
      email: "TEST@example.com",
      password: "password123",
      role: "patient",
    });

  assert.equal(response.status, 201);
  assert.equal(savedUser.email, "test@example.com");
  assert.notEqual(savedUser.password, "password123");
  assert.equal(
    await bcrypt.compare("password123", savedUser.password),
    true
  );
});

test("Registration should reject an existing user", async () => {
  const userMock = {
    findOne: async () => ({ email: "test@example.com" }),
  };

  const app = createTestApp(userMock);

  const response = await request(app)
    .post("/api/auth/register")
    .send({
      name: "Test User",
      email: "test@example.com",
      password: "password123",
      role: "patient",
    });

  assert.equal(response.status, 409);
});

test("Login should reject an incorrect password", async () => {
  const hashedPassword = await bcrypt.hash("correct123", 12);

  const userMock = {
    findOne: async () => ({
      _id: "507f1f77bcf86cd799439011",
      name: "Test User",
      email: "test@example.com",
      password: hashedPassword,
      role: "patient",
    }),
  };

  const app = createTestApp(userMock);

  const response = await request(app)
    .post("/api/auth/login")
    .send({
      email: "test@example.com",
      password: "wrong123",
    });

  assert.equal(response.status, 401);
});

test("Login should return a valid JWT token", async () => {
  const hashedPassword = await bcrypt.hash("password123", 12);

  const userMock = {
    findOne: async () => ({
      _id: "507f1f77bcf86cd799439011",
      name: "Test User",
      email: "test@example.com",
      password: hashedPassword,
      role: "patient",
    }),
  };

  const app = createTestApp(userMock);

  const response = await request(app)
    .post("/api/auth/login")
    .send({
      email: "test@example.com",
      password: "password123",
    });

  assert.equal(response.status, 200);
  assert.ok(response.body.token);

  const decoded = jwt.verify(
    response.body.token,
    process.env.JWT_SECRET
  );

  assert.equal(decoded.id, "507f1f77bcf86cd799439011");
  assert.equal(response.body.user.email, "test@example.com");
  assert.equal(response.body.user.role, "patient");
  assert.equal(response.body.user.password, undefined);
});
test("Registration should reject names shorter than 2 characters", async () => {
  const app = createTestApp({});

  const response = await request(app)
    .post("/api/auth/register")
    .send({
      name: "A",
      email: "test@example.com",
      password: "password123",
      role: "patient",
    });

  assert.equal(response.status, 400);
});

test("Login should reject invalid email format", async () => {
  const app = createTestApp({});

  const response = await request(app)
    .post("/api/auth/login")
    .send({
      email: "invalid-email",
      password: "password123",
    });

  assert.equal(response.status, 400);
});

test("Login should reject an unknown user", async () => {
  const userMock = {
    findOne: async () => null,
  };

  const app = createTestApp(userMock);

  const response = await request(app)
    .post("/api/auth/login")
    .send({
      email: "unknown@example.com",
      password: "password123",
    });

  assert.equal(response.status, 401);
});

test("Registration should handle database errors", async () => {
  const userMock = {
    findOne: async () => {
      throw new Error("Database unavailable");
    },
  };

  const app = createTestApp(userMock);

  const response = await request(app)
    .post("/api/auth/register")
    .send({
      name: "Test User",
      email: "test@example.com",
      password: "password123",
      role: "patient",
    });

  assert.equal(response.status, 500);
});

test("Registration should handle duplicate email race conditions", async () => {
  const duplicateError = new Error("Duplicate email");
  duplicateError.code = 11000;

  const userMock = {
    findOne: async () => null,
    create: async () => {
      throw duplicateError;
    },
  };

  const app = createTestApp(userMock);

  const response = await request(app)
    .post("/api/auth/register")
    .send({
      name: "Test User",
      email: "test@example.com",
      password: "password123",
      role: "patient",
    });

  assert.equal(response.status, 409);
});

test("Login should reject when JWT secret is missing", async () => {
  const hashedPassword = await bcrypt.hash("password123", 12);

  const userMock = {
    findOne: async () => ({
      _id: "507f1f77bcf86cd799439011",
      name: "Test User",
      email: "test@example.com",
      password: hashedPassword,
      role: "patient",
    }),
  };

  const app = createTestApp(userMock);
  const originalSecret = process.env.JWT_SECRET;

  try {
    delete process.env.JWT_SECRET;

    const response = await request(app)
      .post("/api/auth/login")
      .send({
        email: "test@example.com",
        password: "password123",
      });

    assert.equal(response.status, 500);
  } finally {
    if (originalSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalSecret;
    }
  }
});

test("Login should handle database errors", async () => {
  const userMock = {
    findOne: async () => {
      throw new Error("Database unavailable");
    },
  };

  const app = createTestApp(userMock);

  const response = await request(app)
    .post("/api/auth/login")
    .send({
      email: "test@example.com",
      password: "password123",
    });

  assert.equal(response.status, 500);
});
