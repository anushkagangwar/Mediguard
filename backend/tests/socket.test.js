const { test } = require("node:test");
const assert = require("node:assert/strict");

const { setIO, getIO } = require("../socket");

test("getIO throws when Socket.IO is not initialized", () => {
  assert.throws(
    () => getIO(),
    {
      message: "Socket.IO is not initialized",
    }
  );
});

test("setIO stores the Socket.IO instance", () => {
  const mockIO = {
    emit: () => {},
  };

  setIO(mockIO);

  assert.equal(getIO(), mockIO);
});

test("setIO replaces the previous Socket.IO instance", () => {
  const firstIO = { id: "first" };
  const secondIO = { id: "second" };

  setIO(firstIO);
  setIO(secondIO);

  assert.equal(getIO(), secondIO);
});
