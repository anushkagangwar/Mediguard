
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");

const connectDB = require("./config/db");

const authRoutes = require("./routes/authRoutes");
const linkRoutes = require("./routes/linkRoutes");
const caregiverRoutes = require("./routes/caregiverRoutes");
const patientCaregiverRoutes = require("./routes/patientCaregiverRoutes");
const medicineRoutes = require("./routes/medicineRoutes");
const notificationRoutes = require("./routes/notificationRoutes");

const {
  setIO,
  configureSocketAuth,
} = require("./socket");

connectDB();

const app = express();

const allowedOrigins = [
  "https://phenomenal-truffle-d2521f.netlify.app",
  "https://mediguard-pink.vercel.app",
];

app.use(cors({
  origin: allowedOrigins,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
}));
app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/caregiver", caregiverRoutes);
app.use("/api/link", linkRoutes);
app.use("/api/patient-caregiver", patientCaregiverRoutes);
app.use("/api/medicine", medicineRoutes);
app.use("/api/notification", notificationRoutes);

app.get("/", (req, res) => {
  res.send("MediGuard API Running");
});

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: [
      "https://mediguard-pink.vercel.app",
      "https://phenomenal-truffle-d2521f.netlify.app",
    ],
    methods: ["GET", "POST"],
  },
});

setIO(io);
configureSocketAuth(io);

console.log("Socket.IO authentication enabled");

// Start schedulers after Socket.IO initialization
require("./scheduler/medicineScheduler");
require("./scheduler/missedMedicineScheduler");
require("./scheduler/dailyResetScheduler");

app.set("io", io);

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
