
const cron = require("node-cron");
const Medicine = require("../models/Medicine");
const User = require("../models/User");
const Notification = require("../models/Notification");
const PatientCaregiver = require("../models/PatientCaregiver");
const admin = require("../firebaseAdmin");
const { getIO } = require("../socket");

const FRONTEND_URL = "https://phenomenal-truffle-d2521f.netlify.app/";

console.log("🚀 missedMedicineScheduler loaded");

// Get current time in IST
function getCurrentISTMinutes() {
  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());

  const hour = Number(parts.find(p => p.type === "hour").value);
  const minute = Number(parts.find(p => p.type === "minute").value);

  return hour * 60 + minute;
}

// Send FCM notification safely
async function sendPushNotification(user, payload) {
  if (!user?.fcmToken) {
    console.log(`No FCM token available for ${user?.email || "user"}`);
    return false;
  }

  try {
    await admin.messaging().send({
      token: user.fcmToken,
      notification: {
        title: payload.title,
        body: payload.body,
      },
      webpush: {
        headers: {
          Urgency: "high",
        },
        notification: {
          title: payload.title,
          body: payload.body,
          icon: "/favicon.svg",
          requireInteraction: true,
        },
        fcmOptions: {
          link: FRONTEND_URL,
        },
      },
    });

    console.log(`✅ Firebase notification sent to ${user.email}`);
    return true;

  } catch (error) {
    console.error(
      `❌ Firebase notification failed for ${user.email}:`,
      error.code || error.message
    );

    // Remove invalid or expired FCM token
    if (
      error.code === "messaging/registration-token-not-registered" ||
      error.code === "messaging/invalid-registration-token"
    ) {
      await User.findByIdAndUpdate(user._id, {
        $set: { fcmToken: "" },
      });

      console.log(`🧹 Invalid FCM token cleared for ${user.email}`);
    }

    return false;
  }
}

cron.schedule(
  "* * * * *",
  async () => {
    console.log("\n==============================");
    console.log("Checking missed medicines...");

    try {
      const currentMinutes = getCurrentISTMinutes();

      console.log(
        "Current IST:",
        `${Math.floor(currentMinutes / 60)}:${String(
          currentMinutes % 60
        ).padStart(2, "0")}`
      );

      const medicines = await Medicine.find({
        status: "Pending",
        missedNotificationSent: false,
      });

      console.log("Pending Medicines:", medicines.length);

      for (const medicine of medicines) {
        try {
          if (!medicine.time || !medicine.time.includes(":")) {
            console.log("Invalid medicine time:", medicine._id);
            continue;
          }

          const [hour, minute] = medicine.time.split(":").map(Number);
          const medicineMinutes = hour * 60 + minute;
          const difference = currentMinutes - medicineMinutes;

          // Wait at least one minute after scheduled time
          if (difference < 1) {
            continue;
          }

          console.log("--------------------------------");
          console.log("Missed Medicine:", medicine.name);

          const patient = await User.findById(medicine.patientId);

          if (!patient) {
            console.log("Patient not found:", medicine.patientId);
            continue;
          }

          // Update medicine status
          medicine.status = "Missed";
          medicine.missedNotificationSent = true;
          await medicine.save();

          console.log("Medicine status updated to Missed");

          // Save patient notification
          const notification = await Notification.create({
            patientId: medicine.patientId,
            medicineId: medicine._id.toString(),
            title: "⚠️ Medicine Missed",
            body: `You missed your medicine: ${medicine.name}`,
            type: "Missed Medicine",
          });

          console.log("Patient notification saved");

          // Patient Firebase notification
          await sendPushNotification(patient, {
            title: "⚠️ Medicine Missed",
            body: `You missed your medicine: ${medicine.name}`,
          });

          // Patient Socket notification
          const io = getIO();
          io.emit("newNotification", notification);

          console.log("Patient Socket notification emitted");

          // Find linked caregiver
          const link = await PatientCaregiver.findOne({
            patientId: medicine.patientId,
          });

          if (link) {
            const caregiver = await User.findById(link.caregiverId);

            if (caregiver) {
              const caregiverNotification = await Notification.create({
                patientId: caregiver._id,
                medicineId: medicine._id.toString(),
                title: "⚠️ Patient Missed Medicine",
                body: `${patient.name} missed ${medicine.name}`,
                type: "Caregiver Alert",
              });

              console.log("Caregiver notification saved");

              // Caregiver Firebase notification
              await sendPushNotification(caregiver, {
                title: "⚠️ Patient Missed Medicine",
                body: `${patient.name} missed ${medicine.name}`,
              });

              // Caregiver Socket notification
              io.emit("newNotification", caregiverNotification);

              console.log("Caregiver Socket notification emitted");
            }
          }

          console.log(`Missed notification processed for ${patient.email}`);

        } catch (medicineError) {
          console.error(
            "Medicine processing error:",
            medicine._id,
            medicineError.message
          );
        }
      }

      console.log("==============================\n");

    } catch (error) {
      console.error("Missed medicine scheduler error:", error);
    }
  },
  {
    timezone: "Asia/Kolkata",
  }
);
