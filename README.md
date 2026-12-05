# 💊 MediGuard — Smart Medication Management

MediGuard is a full-stack medication management application that helps patients organize their medicines, track doses, and stay connected with linked caregivers. It combines scheduled reminders, push notifications, and real-time updates to support better medication adherence.

**Live Application:** https://phenomenal-truffle-d2521f.netlify.app/  
**Backend API:** https://mediguard-vgkt.onrender.com  
**GitHub Repository:** https://github.com/anushkagangwar/Mediguard

## 🎯 Why MediGuard?

Remembering medicines and keeping caregivers informed can be difficult, especially when a patient follows a recurring medication schedule. MediGuard brings medicine schedules, dose status, reminders, and caregiver visibility into one application.

## 🚀 Features

### 🔐 Authentication and Roles
- Patient and caregiver registration and login.
- Password hashing with bcrypt.
- JWT-based authentication for protected API routes.
- Role-aware access to patient and caregiver functionality.

### 💊 Medicine Management
- Add, edit, and delete medicines.
- Store dosage, frequency, reminder time, start date, end date, and notes.
- Search and view medicine schedules.
- Track doses as Pending, Taken, or Missed.

### 👨‍⚕️ Patient and Caregiver Connection
- Link a caregiver to a patient.
- Caregivers can view medication information for patients linked to their account.
- Backend authorization checks prevent access to unrelated patients.

### 🔔 Reminders and Notifications
- Scheduled medicine-time checks run on the backend.
- Missed-dose checks run automatically.
- Firebase Cloud Messaging supports browser push notifications.
- Socket.IO delivers real-time notification events to authenticated patient and linked-caregiver sessions.
- Daily medicine status reset runs at midnight using the Asia/Kolkata timezone.

### 📊 Dashboard and Reports
- Overview of medicine activity and dose status.
- Upcoming dose and adherence-related information.
- Notification view and unread notification count.
- Reports and caregiver status.

## 🛠️ Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, Vite, JavaScript, CSS |
| Routing and HTTP | React Router, Axios |
| Backend | Node.js, Express 5 |
| Database | MongoDB, Mongoose |
| Authentication | JWT, bcryptjs |
| Real-time Communication | Socket.IO |
| Push Notifications | Firebase Cloud Messaging, Firebase Admin SDK |
| Scheduling | node-cron |
| Backend Testing | Node.js Test Runner, Supertest, Proxyquire |

## 🏗️ Architecture

~~~text
MediGuard/
├── vite-project/
│   ├── public/
│   │   └── firebase-messaging-sw.js
│   └── src/
│       ├── components/
│       ├── pages/
│       ├── services/
│       ├── App.jsx
│       └── main.jsx
│
└── backend/
    ├── config/
    ├── controllers/
    ├── middleware/
    ├── models/
    ├── routes/
    ├── scheduler/
    ├── tests/
    ├── firebaseAdmin.js
    ├── socket.js
    └── server.js
~~~

The React frontend communicates with the Express API. MongoDB stores users, medicines, patient-caregiver links, and notifications. JWT middleware protects API routes, while Socket.IO authenticates connections before joining patient-specific rooms. Backend cron jobs check scheduled and missed doses and trigger notification workflows.

## ⚙️ Getting Started

### Prerequisites
- Node.js (current LTS release recommended)
- npm
- MongoDB connection string
- Firebase project configured for Cloud Messaging (for push notifications)

### 1. Clone the Repository

~~~bash
git clone https://github.com/anushkagangwar/Mediguard.git
cd Mediguard
~~~

### 2. Configure the Backend

Create a `.env` file inside the `backend/` directory:

~~~env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_long_random_secret
FIREBASE_PROJECT_ID=your_firebase_project_id
FIREBASE_CLIENT_EMAIL=your_firebase_service_account_email
FIREBASE_PRIVATE_KEY="your_firebase_private_key"
~~~

Use your own MongoDB database and Firebase service-account credentials. Keep the private key and JWT secret out of source control. Preserve private-key newline characters as escaped `\n` if required by your hosting platform.

Install dependencies and start the backend:

~~~bash
cd backend
npm install
npm run dev
~~~

The API runs on the configured port (5000 by default).

### 3. Configure and Start the Frontend

Open a second terminal:

~~~bash
cd vite-project
npm install
npm run dev
~~~

Vite normally serves the frontend at `http://localhost:5173`.

The current frontend service configuration uses the deployed MediGuard API URL. If you are running a separate local backend, update the API base URLs in the frontend service/page files to point to your local backend.

### 4. Firebase Browser Notifications

To enable browser push notifications in your own deployment:

1. Create or select a Firebase project and enable Firebase Cloud Messaging.
2. Configure the Firebase Web App settings used by the frontend and service worker.
3. Generate a Web Push certificate key pair (VAPID key) and configure it in the frontend notification service.
4. Configure the Firebase Admin service-account values in the backend environment.
5. Serve the frontend over HTTPS (or localhost during development) and allow notification permission in the browser.

Push notifications depend on valid Firebase configuration, browser permission, and a registered service worker.

## 🧪 Running Tests

Backend tests use Node's built-in test runner:

~~~bash
cd backend
npm test
~~~

This runs the backend test suite with coverage reporting enabled.

Check the frontend production build:

~~~bash
cd vite-project
npm run build
~~~

## 🔗 Main API Routes

All API routes are prefixed with `/api`. Protected routes require a valid JWT in the request header:

~~~http
Authorization: Bearer <token>
~~~

| Area | Base Route | Purpose |
|---|---|---|
| Authentication | `/api/auth` | Register and log in |
| Medicines | `/api/medicine` | Create, view, update, and delete medicines |
| Caregiver | `/api/caregiver` | Add and view caregiver details |
| Patient-Caregiver | `/api/patient-caregiver` | Link caregiver and retrieve linked patient information |
| Notifications | `/api/notification` | Save FCM token, retrieve notifications, mark as read, and delete |

Authorization is enforced by the backend. A patient can access their own medication information, while a caregiver's access is limited to linked patients.

## 🔒 Security Notes

- Passwords are hashed before storage.
- Protected HTTP routes use JWT authentication.
- Socket.IO connections are authenticated using a JWT.
- Patient and caregiver access is checked against stored relationships.
- Firebase service-account credentials and the JWT signing secret must be supplied through environment variables and must never be committed.
- Do not use real patient or medical information when demonstrating the application.

## 🌐 Current Deployment

- **Frontend:** Netlify — https://phenomenal-truffle-d2521f.netlify.app/
- **Backend:** Render — https://mediguard-vgkt.onrender.com

The deployed services may take a short time to respond after inactivity, depending on the hosting plan.

## Testing & Quality Assurance

MediGuard includes a comprehensive automated backend test suite using Node.js's built-in test runner, Supertest, and Proxyquire.

### Test Coverage

The test suite covers:

- **Authentication:** JWT validation, login, registration, and protected routes.
- **Medicine Management:** Medicine APIs, CRUD operations, and dose status handling.
- **Caregiver Management:** Patient-caregiver linking, authorization, and access control.
- **Notifications:** Notification APIs and delivery-related functionality.
- **Medicine Scheduler:** Scheduled reminders and notification creation.
- **Missed Medicine Scheduler:** Missed-dose detection and notification handling.
- **Daily Reset Scheduler:** Daily medicine status reset functionality.
- **Socket.IO:** Authenticated connections, room assignment, and targeted patient communication.

### Latest Backend Coverage Report

| Coverage Metric | Result |
|---|---:|
| Statement Coverage | **97.98%** |
| Branch Coverage | **94.27%** |
| Function Coverage | **91.03%** |

### Testing Tools

- Node.js Native Test Runner
- Supertest
- Proxyquire
- Node.js Experimental Test Coverage

### Run Tests

```bash
cd backend
npm test
```

### Frontend Production Build

```bash
cd vite-project
npm run build
```

The backend test suite and frontend production build help verify application functionality and deployment readiness.

## 🔮 Future Improvements

- Expand accessibility support, including keyboard navigation and screen-reader testing.
- Add stronger API rate limiting and centralized request validation.
- Improve integration and end-to-end test coverage.
- Add richer adherence history and exportable reports.
- Improve notification delivery observability and retry handling.

## 👩‍💻 Project

MediGuard is a full-stack project built to explore practical healthcare workflow problems through web development, secure APIs, scheduled background jobs, and real-time communication.

