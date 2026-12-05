
const express = require("express");

const {
  addCaregiver,
  getCaregiver,
} = require("../controllers/caregiverController");

const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

router.use(authMiddleware);

router.post("/", addCaregiver);
router.get("/:patientId", getCaregiver);

module.exports = router;
