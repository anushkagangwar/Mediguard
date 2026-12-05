
const jwt = require("jsonwebtoken");
const User = require("./models/User");
const PatientCaregiver = require("./models/PatientCaregiver");

let io;

const patientRoom = (patientId) => `patient:${patientId}`;

const setIO = (socketIO) => {
  io = socketIO;
};

const getIO = () => {
  if (!io) {
    throw new Error("Socket.IO is not initialized");
  }

  return io;
};

const emitToPatient = (patientId, event, data) => {
  if (!patientId) return;

  getIO()
    .to(patientRoom(patientId))
    .emit(event, data);
};

const configureSocketAuth = (socketIO) => {
  socketIO.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;

      if (!token) {
        return next(new Error("Authentication required"));
      }

      if (!process.env.JWT_SECRET) {
        return next(new Error("Authentication service unavailable"));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      if (!decoded.id) {
        return next(new Error("Invalid authentication token"));
      }

      const user = await User.findById(decoded.id).select("-password");

      if (!user) {
        return next(new Error("User not found"));
      }

      socket.user = user;
      next();
    } catch (error) {
      next(new Error("Invalid or expired token"));
    }
  });

  socketIO.on("connection", async (socket) => {
    try {
      const user = socket.user;

      if (user.role === "patient") {
        await socket.join(patientRoom(user._id));
      }

      if (user.role === "caregiver") {
        const links = await PatientCaregiver.find({
          caregiverId: user._id,
        }).select("patientId");

        const rooms = links.map((link) =>
          patientRoom(link.patientId)
        );

        if (rooms.length) {
          await socket.join(rooms);
        }
      }

      console.log("Authenticated socket connected:", user._id.toString());
    } catch (error) {
      console.error("Socket room assignment error:", error.message);
      socket.disconnect(true);
    }

    socket.on("disconnect", () => {
      console.log("Socket disconnected:", socket.id);
    });
  });
};

module.exports = {
  setIO,
  getIO,
  emitToPatient,
  configureSocketAuth,
};
