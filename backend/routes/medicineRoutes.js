
const express = require("express");
const router = express.Router();

const Medicine = require("../models/Medicine");
const PatientCaregiver = require("../models/PatientCaregiver");
const authMiddleware = require("../middleware/authMiddleware");

// Every medicine API requires authentication.
router.use(authMiddleware);

// Check whether a caregiver is linked to a patient.
const isLinkedCaregiver = async (patientId, caregiverId) => {
  const link = await PatientCaregiver.findOne({
    patientId,
    caregiverId,
  });

  return Boolean(link);
};

// GET MEDICINES
// Patients see their own medicines.
// Caregivers see medicines of their linked patients only.
router.get("/", async (req, res) => {
  try {
    let patientIds = [];

    if (req.user.role === "patient") {
      patientIds = [String(req.user._id)];
    } else if (req.user.role === "caregiver") {
      const links = await PatientCaregiver.find({
        caregiverId: req.user._id,
      });

      patientIds = links.map((link) =>
        String(link.patientId)
      );
    } else {
      return res.status(403).json({
        message: "Access denied",
      });
    }

    const medicines = await Medicine.find({
      patientId: { $in: patientIds },
    });

    return res.json(medicines);
  } catch (error) {
    console.error("Fetch medicines error:", error.message);
    return res.status(500).json({
      message: "Unable to fetch medicines",
    });
  }
});

// UPDATE MISSED MEDICINES
// The backend scheduler handles missed medicine updates.
router.put("/check-missed", (req, res) => {
  return res.status(200).json({
    message: "Missed medicine status is managed automatically",
  });
});

// GET PATIENT MEDICINES
router.get("/patient/:patientId", async (req, res) => {
  try {
    const { patientId } = req.params;

    if (req.user.role === "patient") {
      if (String(req.user._id) !== String(patientId)) {
        return res.status(403).json({
          message: "You cannot access another patient's medicines",
        });
      }
    } else if (req.user.role === "caregiver") {
      const linked = await isLinkedCaregiver(
        patientId,
        req.user._id
      );

      if (!linked) {
        return res.status(403).json({
          message: "You are not linked to this patient",
        });
      }
    } else {
      return res.status(403).json({
        message: "Access denied",
      });
    }

    const medicines = await Medicine.find({ patientId });

    return res.json(medicines);
  } catch (error) {
    console.error("Patient medicines error:", error.message);
    return res.status(500).json({
      message: "Unable to fetch medicines",
    });
  }
});

// GET CAREGIVER'S LINKED PATIENT MEDICINES
// Ignore caregiverId from URL; use authenticated identity.
router.get("/caregiver/:caregiverId", async (req, res) => {
  try {
    if (req.user.role !== "caregiver") {
      return res.status(403).json({
        message: "Only caregivers can access this endpoint",
      });
    }

    const links = await PatientCaregiver.find({
      caregiverId: req.user._id,
    });

    const patientIds = links.map((link) =>
      String(link.patientId)
    );

    const medicines = await Medicine.find({
      patientId: { $in: patientIds },
    });

    return res.json(medicines);
  } catch (error) {
    console.error("Caregiver medicines error:", error.message);
    return res.status(500).json({
      message: "Unable to fetch medicines",
    });
  }
});

// ADD MEDICINE — PATIENT ONLY
router.post("/", async (req, res) => {
  try {
    if (req.user.role !== "patient") {
      return res.status(403).json({
        message: "Only patients can add medicines",
      });
    }

    const {
      name,
      dosage,
      frequency,
      time,
      startDate,
      endDate,
      notes,
    } = req.body;

    const medicine = await Medicine.create({
      name,
      dosage,
      frequency,
      time,
      startDate,
      endDate,
      notes,
      patientId: String(req.user._id),
    });

    return res.status(201).json(medicine);
  } catch (error) {
    console.error("Create medicine error:", error.message);
    return res.status(400).json({
      message: "Unable to create medicine. Check the supplied details.",
    });
  }
});

// UPDATE MEDICINE — PATIENT OWNER ONLY
router.put("/:id", async (req, res) => {
  try {
    if (req.user.role !== "patient") {
      return res.status(403).json({
        message: "Only patients can update medicines",
      });
    }

    const medicine = await Medicine.findById(req.params.id);

    if (!medicine) {
      return res.status(404).json({
        message: "Medicine not found",
      });
    }

    if (String(medicine.patientId) !== String(req.user._id)) {
      return res.status(403).json({
        message: "You cannot update this medicine",
      });
    }

    const allowedFields = [
      "name",
      "dosage",
      "frequency",
      "time",
      "startDate",
      "endDate",
      "notes",
      "status",
    ];

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        medicine[field] = req.body[field];
      }
    });

    await medicine.save();

    return res.json(medicine);
  } catch (error) {
    console.error("Update medicine error:", error.message);
    return res.status(400).json({
      message: "Unable to update medicine",
    });
  }
});

// DELETE MEDICINE — PATIENT OWNER ONLY
router.delete("/:id", async (req, res) => {
  try {
    if (req.user.role !== "patient") {
      return res.status(403).json({
        message: "Only patients can delete medicines",
      });
    }

    const medicine = await Medicine.findById(req.params.id);

    if (!medicine) {
      return res.status(404).json({
        message: "Medicine not found",
      });
    }

    if (String(medicine.patientId) !== String(req.user._id)) {
      return res.status(403).json({
        message: "You cannot delete this medicine",
      });
    }

    await medicine.deleteOne();

    return res.json({
      message: "Medicine deleted successfully",
    });
  } catch (error) {
    console.error("Delete medicine error:", error.message);
    return res.status(500).json({
      message: "Unable to delete medicine",
    });
  }
});

module.exports = router;
