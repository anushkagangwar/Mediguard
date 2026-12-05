
const mongoose = require("mongoose");
const Caregiver = require("../models/caregiver");
const User = require("../models/User");
const PatientCaregiver = require("../models/PatientCaregiver");

// ADD OR UPDATE CAREGIVER DETAILS
const addCaregiver = async (req, res) => {
  try {
    if (!req.user || req.user.role !== "patient") {
      return res.status(403).json({
        message: "Only patients can manage caregiver details",
      });
    }

    const { name, relationship, phone, email } = req.body;

    if (
      !name?.trim() ||
      !relationship?.trim() ||
      !phone?.trim() ||
      !email?.trim()
    ) {
      return res.status(400).json({
        message: "Name, relationship, phone and email are required",
      });
    }

    const patientId = req.user._id;
    const normalizedEmail = email.trim().toLowerCase();

    let caregiver = await Caregiver.findOne({ patientId });

    if (caregiver) {
      caregiver.name = name.trim();
      caregiver.relationship = relationship.trim();
      caregiver.phone = phone.trim();
      caregiver.email = normalizedEmail;

      await caregiver.save();
    } else {
      caregiver = await Caregiver.create({
        patientId,
        name: name.trim(),
        relationship: relationship.trim(),
        phone: phone.trim(),
        email: normalizedEmail,
      });
    }

    const caregiverUser = await User.findOne({
      email: normalizedEmail,
      role: "caregiver",
    });

    if (caregiverUser) {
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
    console.error("Add caregiver error:", error.message);

    return res.status(500).json({
      message: "Unable to save caregiver details",
    });
  }
};

// GET CAREGIVER DETAILS
const getCaregiver = async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    const { patientId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(patientId)) {
      return res.status(400).json({
        message: "Invalid patient ID",
      });
    }

    // Patient can access their own caregiver details.
    if (req.user.role === "patient") {
      if (String(req.user._id) !== String(patientId)) {
        return res.status(403).json({
          message: "You cannot access another patient's caregiver details",
        });
      }
    } else if (req.user.role === "caregiver") {
      // Caregiver can access details only for a linked patient.
      const link = await PatientCaregiver.findOne({
        patientId,
        caregiverId: req.user._id,
      });

      if (!link) {
        return res.status(403).json({
          message: "You are not linked to this patient",
        });
      }
    } else {
      return res.status(403).json({
        message: "Access denied",
      });
    }

    const caregiver = await Caregiver.findOne({ patientId });

    return res.status(200).json(caregiver);
  } catch (error) {
    console.error("Get caregiver error:", error.message);

    return res.status(500).json({
      message: "Unable to fetch caregiver details",
    });
  }
};

module.exports = {
  addCaregiver,
  getCaregiver,
};
