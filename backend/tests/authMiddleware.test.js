
const test = require("node:test");
const assert = require("node:assert/strict");
const proxyquire = require("proxyquire");

function createTestEnvironment(options = {}) {
  const {
    decoded = { id: "user123" },
    user = {
      _id: "user123",
      name: "Test Patient",
      email: "patient@test.com",
      role: "patient",
    },
    verifyError = null,
    databaseError = null,
  } = options;

  const calls = {
    status: null,
    body: null,
    next: false,
    findById: null,
    select: null,
  };

  const jwt = {
    verify: () => {
      if (verifyError) throw verifyError;
      return decoded;
    },
  };

  const User = {
    findById: (id) => {
      calls.findById = id;

      return {
        select: async (fields) => {
          calls.select = fields;

          if (databaseError) throw databaseError;

          return user;
        },
      };
    },
  };

  const authMiddleware = proxyquire
    .noCallThru()
    .noPreserveCache()("../middleware/authMiddleware", {
      jsonwebtoken: jwt,
      "../models/User": User,
    });

  const req = {
    headers: {
      authorization: options.authorization,
    },
  };

  const res = {
    status(code) {
      calls.status = code;
      return this;
    },
    json(body) {
      calls.body = body;
      return this;
    },
  };

  const next = () => {
    calls.next = true;
  };

  return {
    authMiddleware,
    req,
    res,
    next,
    calls,
  };
}

test("returns 401 when authorization header is missing", async () => {
  const env = createTestEnvironment();

  await env.authMiddleware(env.req, env.res, env.next);

  assert.equal(env.calls.status, 401);
  assert.equal(env.calls.next, false);
});

test("returns 401 when authorization header is not Bearer", async () => {
  const env = createTestEnvironment({
    authorization: "Basic some-token",
  });

  await env.authMiddleware(env.req, env.res, env.next);

  assert.equal(env.calls.status, 401);
  assert.equal(env.calls.next, false);
});

test("returns 401 when Bearer token is empty", async () => {
  const env = createTestEnvironment({
    authorization: "Bearer ",
  });

  await env.authMiddleware(env.req, env.res, env.next);

  assert.equal(env.calls.status, 401);
});

test("returns 500 when JWT_SECRET is missing", async () => {
  const previousSecret = process.env.JWT_SECRET;
  delete process.env.JWT_SECRET;

  try {
    const env = createTestEnvironment({
      authorization: "Bearer valid-token",
    });

    await env.authMiddleware(env.req, env.res, env.next);

    assert.equal(env.calls.status, 500);
    assert.equal(env.calls.next, false);
  } finally {
    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  }
});

test("returns 401 when JWT verification fails", async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "test-secret";

  try {
    const env = createTestEnvironment({
      authorization: "Bearer invalid-token",
      verifyError: {
        name: "JsonWebTokenError",
      },
    });

    await env.authMiddleware(env.req, env.res, env.next);

    assert.equal(env.calls.status, 401);
    assert.equal(env.calls.next, false);
  } finally {
    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  }
});

test("returns 401 when token has expired", async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "test-secret";

  try {
    const env = createTestEnvironment({
      authorization: "Bearer expired-token",
      verifyError: {
        name: "TokenExpiredError",
      },
    });

    await env.authMiddleware(env.req, env.res, env.next);

    assert.equal(env.calls.status, 401);
  } finally {
    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  }
});

test("returns 401 when decoded token has no user ID", async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "test-secret";

  try {
    const env = createTestEnvironment({
      authorization: "Bearer valid-token",
      decoded: {},
    });

    await env.authMiddleware(env.req, env.res, env.next);

    assert.equal(env.calls.status, 401);
    assert.equal(env.calls.findById, null);
  } finally {
    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  }
});

test("returns 401 when user no longer exists", async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "test-secret";

  try {
    const env = createTestEnvironment({
      authorization: "Bearer valid-token",
      user: null,
    });

    await env.authMiddleware(env.req, env.res, env.next);

    assert.equal(env.calls.status, 401);
    assert.equal(env.calls.next, false);
  } finally {
    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  }
});

test("sets authenticated user and calls next for valid token", async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "test-secret";

  try {
    const env = createTestEnvironment({
      authorization: "Bearer valid-token",
    });

    await env.authMiddleware(env.req, env.res, env.next);

    assert.equal(env.calls.next, true);
    assert.equal(env.calls.status, null);
    assert.equal(env.req.user._id, "user123");
    assert.equal(env.calls.findById, "user123");
    assert.equal(env.calls.select, "-password");
  } finally {
    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  }
});

test("returns 500 when database lookup fails", async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "test-secret";

  try {
    const env = createTestEnvironment({
      authorization: "Bearer valid-token",
      databaseError: new Error("Database unavailable"),
    });

    await env.authMiddleware(env.req, env.res, env.next);

    assert.equal(env.calls.status, 500);
    assert.equal(env.calls.next, false);
  } finally {
    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  }
});
