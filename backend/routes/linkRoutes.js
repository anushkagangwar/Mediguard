
const express = require("express");

const {
  linkCaregiver,
} = require("../controllers/patientCaregiverController");

const {
  getPatientForCaregiver,
} = require("../controllers/linkController");

const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

// Protect all link routes.
router.use(authMiddleware);

router.post("/link", linkCaregiver);

router.get(
  "/patient/:caregiverId",
  getPatientForCaregiver
);

module.exports = router;
