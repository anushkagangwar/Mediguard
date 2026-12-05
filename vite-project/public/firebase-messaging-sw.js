
importScripts(
  "https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js"
);

importScripts(
  "https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-compat.js"
);

firebase.initializeApp({
  apiKey: "AIzaSyDep_aJNr7GVEH2CeAsNvEmuLN8NnB7UB0",
  authDomain: "mediguard-5a3d7.firebaseapp.com",
  projectId: "mediguard-5a3d7",
  storageBucket: "mediguard-5a3d7.firebasestorage.app",
  messagingSenderId: "165229131848",
  appId: "1:165229131848:web:2f03bd4da355d7c26b007d",
  measurementId: "G-SX69SSLJPL",
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log("Background message received:", payload);

  const title =
    payload.notification?.title ||
    payload.data?.title ||
    "MediGuard Reminder";

  const options = {
    body:
      payload.notification?.body ||
      payload.data?.body ||
      "You have a new medicine reminder.",
    icon: "/favicon.svg",
    badge: "/favicon.svg",
    data: { url: "/" },
  };

  return self.registration.showNotification(title, options);
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  event.waitUntil(
    clients.matchAll({
      type: "window",
      includeUncontrolled: true,
    }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          return client.focus();
        }
      }

      return clients.openWindow("/");
    })
  );
});
