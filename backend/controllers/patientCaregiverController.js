
const User = require("../models/User");
const PatientCaregiver = require("../models/PatientCaregiver");

// LINK CAREGIVER TO AUTHENTICATED PATIENT
const linkCaregiver = async (req, res) => {
  try {
    if (!req.user || req.user.role !== "patient") {
      return res.status(403).json({
        message: "Only patients can link a caregiver",
      });
    }

    const { caregiverEmail } = req.body;

    if (
      typeof caregiverEmail !== "string" ||
      !caregiverEmail.trim()
    ) {
      return res.status(400).json({
        message: "Caregiver email is required",
      });
    }

    const normalizedEmail = caregiverEmail.trim().toLowerCase();

    const caregiver = await User.findOne({
      email: normalizedEmail,
      role: "caregiver",
    });

    if (!caregiver) {
      return res.status(404).json({
        message: "Caregiver account not found",
      });
    }

    const patientId = req.user._id;

    // Upsert prevents duplicate patient-caregiver links.
    const link = await PatientCaregiver.findOneAndUpdate(
      {
        patientId,
        caregiverId: caregiver._id,
      },
      {
        $setOnInsert: {
          patientId,
          caregiverId: caregiver._id,
        },
      },
      {
        upsert: true,
        new: true,
      }
    );

    return res.status(200).json({
      message: "Caregiver linked successfully",
      link,
    });
  } catch (error) {
    console.error("Link caregiver error:", error.message);

    return res.status(500).json({
      message: "Unable to link caregiver",
    });
  }
};

// GET PATIENT LINKS FOR AUTHENTICATED CAREGIVER
const getPatientsByCaregiver = async (req, res) => {
  try {
    if (!req.user || req.user.role !== "caregiver") {
      return res.status(403).json({
        message: "Only caregivers can access linked patients",
      });
    }

    const links = await PatientCaregiver.find({
      caregiverId: req.user._id,
    });

    return res.status(200).json(links);
  } catch (error) {
    console.error("Get caregiver patients error:", error.message);

    return res.status(500).json({
      message: "Unable to fetch linked patients",
    });
  }
};

// GET DASHBOARD PATIENT FOR AUTHENTICATED CAREGIVER
const getDashboardPatient = async (req, res) => {
  try {
    if (!req.user || req.user.role !== "caregiver") {
      return res.status(403).json({
        message: "Only caregivers can access this dashboard",
      });
    }

    const link = await PatientCaregiver.findOne({
      caregiverId: req.user._id,
    }).populate("patientId", "name email role");

    if (!link || !link.patientId) {
      return res.status(404).json({
        message: "No linked patient found",
      });
    }

    return res.status(200).json(link.patientId);
  } catch (error) {
    console.error("Get dashboard patient error:", error.message);

    return res.status(500).json({
      message: "Unable to fetch dashboard patient",
    });
  }
};

module.exports = {
  linkCaregiver,
  getPatientsByCaregiver,
  getDashboardPatient,
};
