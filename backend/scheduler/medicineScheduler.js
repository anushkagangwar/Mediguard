

const cron = require("node-cron");
const Medicine = require("../models/Medicine");
const User = require("../models/User");
const Notification = require("../models/Notification");
const PatientCaregiver = require("../models/PatientCaregiver");
const admin = require("../firebaseAdmin");
const { emitToPatient } = require("../socket");

const FRONTEND_URL = "https://phenomenal-truffle-d2521f.netlify.app/";

console.log("🚀 medicineScheduler loaded");

function getCurrentISTTime() {
  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());

  const hour = parts.find((p) => p.type === "hour").value;
  const minute = parts.find((p) => p.type === "minute").value;

  return `${hour}:${minute}`;
}

async function sendPushNotification(user, title, body) {
  if (!user?.fcmToken) {
    console.log(`No FCM token for ${user?.email || "user"}`);
    return;
  }

  try {
    await admin.messaging().send({
      token: user.fcmToken,
      notification: { title, body },
      webpush: {
        headers: { Urgency: "high" },
        notification: {
          title,
          body,
          icon: "/favicon.svg",
          requireInteraction: true,
        },
        fcmOptions: { link: FRONTEND_URL },
      },
    });

    console.log(`✅ Push sent to ${user.email}`);
  } catch (error) {
    console.error(
      `❌ Push failed for ${user.email}:`,
      error.code || error.message
    );

    if (
      error.code === "messaging/registration-token-not-registered" ||
      error.code === "messaging/invalid-registration-token"
    ) {
      await User.findByIdAndUpdate(user._id, {
        $set: { fcmToken: "" },
      });

      console.log("Invalid FCM token cleared");
    }
  }
}

async function createPatientNotification(
  patientId,
  medicine,
  title,
  body,
  type
) {
  const notification = await Notification.create({
    patientId: String(patientId),
    medicineId: medicine._id.toString(),
    title,
    body,
    type,
  });

  // Only the patient and verified linked caregivers join this room.
  emitToPatient(patientId, "newNotification", notification);

  return notification;
}

cron.schedule(
  "* * * * *",
  async () => {
    console.log("\n==============================");
    console.log("Checking medicines...");

    try {
      const currentTime = getCurrentISTTime();

      console.log("Current IST Time:", currentTime);

      const medicines = await Medicine.find({
        time: currentTime,
        status: "Pending",
        notificationSent: false,
      });

      console.log("Medicines Found:", medicines.length);

      for (const item of medicines) {
        try {
          const medicine = await Medicine.findOneAndUpdate(
            {
              _id: item._id,
              status: "Pending",
              notificationSent: false,
            },
            {
              $set: { notificationSent: true },
            },
            { new: true }
          );

          if (!medicine) {
            console.log("Already processed:", item._id);
            continue;
          }

          console.log("--------------------------------");
          console.log("Medicine:", medicine.name);

          const patient = await User.findById(medicine.patientId);

          if (!patient) {
            console.log("Patient not found:", medicine.patientId);
            continue;
          }

          const patientTitle = "💊 Time To Take Medicine";
          const patientBody = `Time to take ${medicine.name}`;

          // One patient-owned notification is shared with authorized
          // caregivers through the patient's private Socket.IO room.
          await createPatientNotification(
            patient._id,
            medicine,
            patientTitle,
            patientBody,
            "Medicine Reminder"
          );

          await sendPushNotification(
            patient,
            patientTitle,
            patientBody
          );

          console.log("✅ Patient reminder processed");

          const link = await PatientCaregiver.findOne({
            patientId: medicine.patientId,
          });

          if (link) {
            const caregiver = await User.findById(link.caregiverId);

            if (caregiver) {
              const caregiverTitle = "💊 Patient Medicine Reminder";
              const caregiverBody =
                `${patient.name} needs to take ${medicine.name}`;

              await sendPushNotification(
                caregiver,
                caregiverTitle,
                caregiverBody
              );

              console.log("✅ Caregiver push processed");
            } else {
              console.log("Linked caregiver account not found");
            }
          } else {
            console.log("No caregiver linked to this patient");
          }

          console.log("Medicine reminder completed:", medicine._id);
        } catch (medicineError) {
          console.error(
            "Medicine processing error:",
            item._id,
            medicineError.message
          );
        }
      }

      console.log("==============================\n");
    } catch (error) {
      console.error("Medicine scheduler error:", error);
    }
  },
  {
    timezone: "Asia/Kolkata",
  }
);
