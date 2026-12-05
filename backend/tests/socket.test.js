
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const proxyquire = require("proxyquire")
  .noCallThru()
  .noPreserveCache();

const originalJwtSecret = process.env.JWT_SECRET;
process.env.JWT_SECRET = "socket-test-secret";

function createSocketTest({
  token = "valid-token",
  decoded = { id: "patient123" },
  user = {
    _id: "patient123",
    role: "patient",
  },
  links = [],
  verifyError = null,
  userError = null,
  linksError = null,
} = {}) {
  let middleware;
  let connectionHandler;

  const joinedRooms = [];
  const emitted = [];
  let disconnected = false;

  const mockIO = {
    use: (handler) => {
      middleware = handler;
    },

    on: (event, handler) => {
      if (event === "connection") {
        connectionHandler = handler;
      }
    },

    to: (room) => ({
      emit: (event, data) => {
        emitted.push({ room, event, data });
      },
    }),
  };

  const mockSocket = {
    handshake: {
      auth: token ? { token } : {},
    },

    join: async (room) => {
      if (Array.isArray(room)) {
        joinedRooms.push(...room);
      } else {
        joinedRooms.push(room);
      }
    },

    disconnect: () => {
      disconnected = true;
    },

    on: () => {},
  };

  const socketModule = proxyquire("../socket", {
    jsonwebtoken: {
      verify: () => {
        if (verifyError) {
          throw verifyError;
        }

        return decoded;
      },
    },

    "./models/User": {
      findById: () => ({
        select: async () => {
          if (userError) {
            throw userError;
          }

          return user;
        },
      }),
    },

    "./models/PatientCaregiver": {
      find: () => ({
        select: async () => {
          if (linksError) {
            throw linksError;
          }

          return links;
        },
      }),
    },
  });

  socketModule.configureSocketAuth(mockIO);

  return {
    socketModule,
    middleware,
    connectionHandler,
    mockSocket,
    joinedRooms,
    emitted,
    mockIO,
    wasDisconnected: () => disconnected,
  };
}

async function runMiddleware(context) {
  return new Promise((resolve) => {
    context.middleware(
      context.mockSocket,
      (error) => {
        resolve(error || null);
      }
    );
  });
}

// ========================================
// getIO and setIO tests
// ========================================

test("getIO throws when Socket.IO is not initialized", () => {
  const { getIO } = require("../socket");

  assert.throws(
    () => getIO(),
    {
      message: "Socket.IO is not initialized",
    }
  );
});

test("setIO stores the Socket.IO instance", () => {
  const { setIO, getIO } = require("../socket");

  const mockIO = {
    id: "socket-instance",
  };

  setIO(mockIO);

  assert.equal(getIO(), mockIO);
});

test("setIO replaces the previous Socket.IO instance", () => {
  const { setIO, getIO } = require("../socket");

  const firstIO = {
    id: "first",
  };

  const secondIO = {
    id: "second",
  };

  setIO(firstIO);
  setIO(secondIO);

  assert.equal(getIO(), secondIO);
});

// ========================================
// Socket authentication tests
// ========================================

test("socket rejects missing authentication token", async () => {
  const context = createSocketTest({
    token: null,
  });

  const error = await runMiddleware(context);

  assert.ok(error);
  assert.equal(
    error.message,
    "Authentication required"
  );
});

test("socket rejects invalid JWT", async () => {
  const context = createSocketTest({
    verifyError: new Error("Invalid token"),
  });

  const error = await runMiddleware(context);

  assert.ok(error);
  assert.equal(
    error.message,
    "Invalid or expired token"
  );
});

test("socket rejects token without user ID", async () => {
  const context = createSocketTest({
    decoded: {},
  });

  const error = await runMiddleware(context);

  assert.ok(error);
  assert.equal(
    error.message,
    "Invalid authentication token"
  );
});

test("socket rejects when user does not exist", async () => {
  const context = createSocketTest({
    user: null,
  });

  const error = await runMiddleware(context);

  assert.ok(error);
  assert.equal(
    error.message,
    "User not found"
  );
});

test("socket rejects when user lookup fails", async () => {
  const context = createSocketTest({
    userError: new Error("Database unavailable"),
  });

  const error = await runMiddleware(context);

  assert.ok(error);
  assert.equal(
    error.message,
    "Invalid or expired token"
  );
});

test("socket rejects when JWT_SECRET is missing", async () => {
  const previousSecret = process.env.JWT_SECRET;

  delete process.env.JWT_SECRET;

  try {
    const context = createSocketTest();

    const error = await runMiddleware(context);

    assert.ok(error);
    assert.equal(
      error.message,
      "Authentication service unavailable"
    );
  } finally {
    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  }
});

test("socket middleware authenticates a valid patient", async () => {
  const context = createSocketTest();

  const error = await runMiddleware(context);

  assert.equal(error, null);
  assert.equal(
    context.mockSocket.user._id,
    "patient123"
  );
  assert.equal(
    context.mockSocket.user.role,
    "patient"
  );
});

// ========================================
// Private room authorization tests
// ========================================

test("patient joins only their own room", async () => {
  const context = createSocketTest();

  const error = await runMiddleware(context);

  assert.equal(error, null);

  await context.connectionHandler(
    context.mockSocket
  );

  assert.deepEqual(context.joinedRooms, [
    "patient:patient123",
  ]);

  assert.equal(
    context.wasDisconnected(),
    false
  );
});

test("caregiver joins only linked patient rooms", async () => {
  const context = createSocketTest({
    user: {
      _id: "caregiver123",
      role: "caregiver",
    },

    links: [
      {
        patientId: "patient123",
      },
      {
        patientId: "patient456",
      },
    ],
  });

  const error = await runMiddleware(context);

  assert.equal(error, null);

  await context.connectionHandler(
    context.mockSocket
  );

  assert.deepEqual(context.joinedRooms, [
    "patient:patient123",
    "patient:patient456",
  ]);

  assert.equal(
    context.wasDisconnected(),
    false
  );
});

test("caregiver with no linked patients joins no patient rooms", async () => {
  const context = createSocketTest({
    user: {
      _id: "caregiver123",
      role: "caregiver",
    },

    links: [],
  });

  const error = await runMiddleware(context);

  assert.equal(error, null);

  await context.connectionHandler(
    context.mockSocket
  );

  assert.deepEqual(context.joinedRooms, []);
});

test("socket disconnects when room assignment fails", async () => {
  const context = createSocketTest({
    user: {
      _id: "caregiver123",
      role: "caregiver",
    },

    // Important: at least one link is needed
    // so socket.join() actually executes.
    links: [
      {
        patientId: "patient123",
      },
    ],
  });

  const error = await runMiddleware(context);

  assert.equal(error, null);

  const originalError = console.error;

  console.error = () => {};

  try {
    context.mockSocket.join = async () => {
      throw new Error("Room assignment failed");
    };

    await context.connectionHandler(
      context.mockSocket
    );

    assert.equal(
      context.wasDisconnected(),
      true
    );
  } finally {
    console.error = originalError;
  }
});

// ========================================
// Patient notification emission tests
// ========================================

test("emitToPatient emits only to the specified patient room", () => {
  const context = createSocketTest();

  context.socketModule.setIO(context.mockIO);

  const notification = {
    _id: "notification123",
    title: "Medicine reminder",
  };

  context.socketModule.emitToPatient(
    "patient123",
    "newNotification",
    notification
  );

  assert.deepEqual(context.emitted, [
    {
      room: "patient:patient123",
      event: "newNotification",
      data: notification,
    },
  ]);
});

test("emitToPatient ignores an empty patient ID", () => {
  const context = createSocketTest();

  context.socketModule.setIO(context.mockIO);

  context.socketModule.emitToPatient(
    null,
    "newNotification",
    {}
  );

  assert.deepEqual(context.emitted, []);
});

// ========================================
// Restore environment after tests
// ========================================

after(() => {
  if (originalJwtSecret === undefined) {
    delete process.env.JWT_SECRET;
  } else {
    process.env.JWT_SECRET = originalJwtSecret;
  }
});
