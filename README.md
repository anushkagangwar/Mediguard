# 💊 MediGuard – Smart Medication Management System

MediGuard is a smart medication management web application designed to help patients organize their medicines, track medication adherence, and stay connected with caregivers.

The application provides a simple dashboard where users can add medicines, set dosage and reminder times, track medicine status, view upcoming doses, and monitor missed or taken medicines.

---

## 🚀 Features

### 👤 User Authentication
- User Login
- User Registration
- Patient and Caregiver roles
- Secure authentication structure
- Protected dashboard access

### 💊 Medicine Management
- Add new medicines
- Edit existing medicines
- Delete medicines
- Search medicines
- Set dosage
- Set medicine frequency
- Set medicine time
- Set start and end dates
- Add additional medicine notes

### 📊 Medication Dashboard
The dashboard provides an overview of the user's medication activity.

- Total Medicines
- Pending Medicines
- Taken Medicines
- Missed Medicines
- Medication Adherence %
- Today's Medicines
- Upcoming Dose
- Alerts
- Caregiver Status
- Reports
- Quick Actions

### ✅ Medicine Status Tracking
Each medicine can have a status such as:

- Pending
- Taken
- Missed

Users can mark a medicine as **Taken**, and the dashboard automatically reflects the updated count.

### 🔎 Medicine Search
Users can search their medicine list by medicine name.

### 💾 Local Storage
Medicine information is currently stored using browser `localStorage`.

This allows medicine data to remain available after refreshing the page on the same browser/device.

### 👨‍⚕️ Caregiver Support
MediGuard includes caregiver functionality for monitoring a patient's medication activity.

Planned/extended functionality includes:
- Caregiver linking
- Medication monitoring
- Missed-dose alerts
- Patient medication tracking

### 🔔 Notification System
A notification system is planned for medicine reminders.

The future notification system will support:
- Medicine-time reminders
- Patient notifications
- Caregiver notifications
- Missed medicine alerts

---

# 🛠️ Tech Stack

## Frontend

- React.js
- Vite
- JavaScript
- HTML5
- CSS3
- React Router
- React Icons

## Backend

- Node.js
- Express.js
- MongoDB
- Mongoose

## Authentication

- JWT
- bcrypt

## Data Storage

- MongoDB
- Browser LocalStorage

---

# 📁 Project Structure

```text
MediGuard/
│
├── vite-project/
│   │
│   ├── src/
│   │   │
│   │   ├── components/
│   │   │   ├── Navbar.jsx
│   │   │   └── DashboardNavbar.jsx
│   │   │
│   │   ├── pages/
│   │   │   ├── Home.jsx
│   │   │   ├── Login.jsx
│   │   │   ├── Register.jsx
│   │   │   ├── Dashboard.jsx
│   │   │   ├── AddMedicine.jsx
│   │   │   ├── Caregiver.jsx
│   │   │   └── Reports.jsx
│   │   │
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   │
│   ├── package.json
│   └── vite.config.js
│
└── backend/
    │
    ├── models/
    ├── routes/
    ├── controllers/
    ├── middleware/
    ├── server.js
    └── package.json
