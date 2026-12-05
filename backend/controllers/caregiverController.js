
const Caregiver = require("../models/caregiver");
const User = require("../models/User");
const PatientCaregiver = require("../models/PatientCaregiver");

const addCaregiver = async (req, res) => {
  try {
    const { patientId, name, relationship, phone, email } = req.body;

    if (!patientId || !name || !email) {
      return res.status(400).json({
        message: "Patient ID, caregiver name and email are required",
      });
    }

    // Find existing caregiver details
    let caregiver = await Caregiver.findOne({ patientId });

    if (caregiver) {
      caregiver.name = name;
      caregiver.relationship = relationship;
      caregiver.phone = phone;
      caregiver.email = email;
      await caregiver.save();
    } else {
      caregiver = await Caregiver.create({
        patientId,
        name,
        relationship,
        phone,
        email,
      });
    }

    // Find registered caregiver account
    const caregiverUser = await User.findOne({
      email: email.trim().toLowerCase(),
      role: "caregiver",
    });

    if (caregiverUser) {
      // Avoid duplicate links
      await PatientCaregiver.findOneAndUpdate(
        {
          patientId,
          caregiverId: caregiverUser._id,
        },
        {
          $setOnInsert: {
            patientId,
            caregiverId: caregiverUser._id,
          },
        },
        {
          upsert: true,
          new: true,
        }
      );
    }

    return res.status(200).json({
      message: caregiverUser
        ? "Caregiver saved and linked successfully"
        : "Caregiver details saved. Caregiver account is not registered yet.",
      caregiver,
      linked: Boolean(caregiverUser),
    });

  } catch (error) {
    console.error("Add caregiver error:", error);

    return res.status(500).json({
      message: error.message,
    });
  }
};

const getCaregiver = async (req, res) => {
  try {
    const caregiver = await Caregiver.findOne({
      patientId: req.params.patientId,
    });

    return res.json(caregiver);

  } catch (error) {
    console.error("Get caregiver error:", error);

    return res.status(500).json({
      message: error.message,
    });
  }
};

module.exports = {
  addCaregiver,
  getCaregiver,
};
