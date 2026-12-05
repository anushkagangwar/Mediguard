
const express = require("express");

const {
  linkCaregiver,
  getPatientsByCaregiver,
  getDashboardPatient,
} = require("../controllers/patientCaregiverController");

const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

// All routes require authentication.
router.use(authMiddleware);

router.post("/link", linkCaregiver);

// Caregiver ID is taken from authenticated user.
router.get(
  "/caregiver/:caregiverId",
  getPatientsByCaregiver
);

// Keep existing test endpoint protected.
router.get("/test", (req, res) => {
  res.send("Patient Caregiver Route Working");
});

// Caregiver ID is taken from authenticated user.
router.get(
  "/dashboard/:caregiverId",
  getDashboardPatient
);

module.exports = router;
