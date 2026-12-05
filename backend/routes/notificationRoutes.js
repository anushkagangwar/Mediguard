
const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();

const User = require("../models/User");
const Notification = require("../models/Notification");
const PatientCaregiver = require("../models/PatientCaregiver");
const authMiddleware = require("../middleware/authMiddleware");

router.use(authMiddleware);

// Check whether the logged-in user can access a patient's notifications.
const canAccessPatient = async (req, patientId) => {
  if (!req.user || !patientId) return false;

  if (req.user.role === "patient") {
    return String(req.user._id) === String(patientId);
  }

  if (req.user.role === "caregiver") {
    const link = await PatientCaregiver.findOne({
      patientId,
      caregiverId: req.user._id,
    });

    return Boolean(link);
  }

  return false;
};

// SAVE FCM TOKEN FOR LOGGED-IN USER
router.post("/save-token", async (req, res) => {
  try {
    const { fcmToken } = req.body;

    if (
      typeof fcmToken !== "string" ||
      !fcmToken.trim()
    ) {
      return res.status(400).json({
        message: "A valid FCM token is required",
      });
    }

    await User.findByIdAndUpdate(
      req.user._id,
      { fcmToken: fcmToken.trim() },
      { new: true, runValidators: true }
    );

    return res.status(200).json({
      message: "FCM token saved successfully",
    });
  } catch (error) {
    console.error("Save FCM token error:", error.message);

    return res.status(500).json({
      message: "Unable to save notification token",
    });
  }
});

// GET PATIENT NOTIFICATIONS
router.get("/patient/:patientId", async (req, res) => {
  try {
    const { patientId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(patientId)) {
      return res.status(400).json({
        message: "Invalid patient ID",
      });
    }

    const allowed = await canAccessPatient(req, patientId);

    if (!allowed) {
      return res.status(403).json({
        message: "You cannot access these notifications",
      });
    }

    const notifications = await Notification.find({
      patientId: String(patientId),
    }).sort({ createdAt: -1 });

    return res.status(200).json(notifications);
  } catch (error) {
    console.error("Fetch notifications error:", error.message);

    return res.status(500).json({
      message: "Unable to fetch notifications",
    });
  }
});

// GET UNREAD NOTIFICATION COUNT
router.get("/unread/:patientId", async (req, res) => {
  try {
    const { patientId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(patientId)) {
      return res.status(400).json({
        message: "Invalid patient ID",
      });
    }

    const allowed = await canAccessPatient(req, patientId);

    if (!allowed) {
      return res.status(403).json({
        message: "You cannot access this notification count",
      });
    }

    const count = await Notification.countDocuments({
      patientId: String(patientId),
      isRead: false,
    });

    return res.status(200).json({ count });
  } catch (error) {
    console.error("Unread notification count error:", error.message);

    return res.status(500).json({
      message: "Unable to fetch unread notification count",
    });
  }
});

// MARK NOTIFICATION AS READ
router.put("/:id/read", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid notification ID",
      });
    }

    const notification = await Notification.findById(id);

    if (!notification) {
      return res.status(404).json({
        message: "Notification not found",
      });
    }

    const allowed = await canAccessPatient(
      req,
      notification.patientId
    );

    if (!allowed) {
      return res.status(403).json({
        message: "You cannot update this notification",
      });
    }

    notification.isRead = true;
    await notification.save();

    return res.status(200).json({
      message: "Notification marked as read",
      notification,
    });
  } catch (error) {
    console.error("Mark notification read error:", error.message);

    return res.status(500).json({
      message: "Unable to update notification",
    });
  }
});

// DELETE NOTIFICATION
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid notification ID",
      });
    }

    const notification = await Notification.findById(id);

    if (!notification) {
      return res.status(404).json({
        message: "Notification not found",
      });
    }

    const allowed = await canAccessPatient(
      req,
      notification.patientId
    );

    if (!allowed) {
      return res.status(403).json({
        message: "You cannot delete this notification",
      });
    }

    await notification.deleteOne();

    return res.status(200).json({
      message: "Notification deleted successfully",
    });
  } catch (error) {
    console.error("Delete notification error:", error.message);

    return res.status(500).json({
      message: "Unable to delete notification",
    });
  }
});

module.exports = router;
