
const User = require("../models/User");
const PatientCaregiver = require("../models/PatientCaregiver");

const getPatientForCaregiver = async (req, res) => {
  try {
    if (!req.user || req.user.role !== "caregiver") {
      return res.status(403).json({
        message: "Only caregivers can access patient details",
      });
    }

    const link = await PatientCaregiver.findOne({
      caregiverId: req.user._id,
    });

    if (!link) {
      return res.status(404).json({
        message: "No patient linked to this caregiver",
      });
    }

    const patient = await User.findById(
      link.patientId
    ).select("name email role");

    if (!patient) {
      return res.status(404).json({
        message: "Linked patient account not found",
      });
    }

    return res.status(200).json({
      patient,
    });
  } catch (error) {
    console.error("Get patient for caregiver error:", error.message);

    return res.status(500).json({
      message: "Unable to fetch patient details",
    });
  }
};

module.exports = {
  getPatientForCaregiver,
};
