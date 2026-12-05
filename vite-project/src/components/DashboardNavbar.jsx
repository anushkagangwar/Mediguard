
import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import axios from "axios";
import { FaHeart } from "react-icons/fa";
import socket, {
  connectSocket,
  disconnectSocket,
} from "../services/socket";

import {
  FaHome,
  FaPills,
  FaUserNurse,
  FaChartBar,
  FaBell,
} from "react-icons/fa";

const API = "https://mediguard-vgkt.onrender.com/api";

export default function DashboardNavbar() {
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);

  const handleLogout = () => {
    disconnectSocket();
    localStorage.clear();
    navigate("/login");
  };

  const fetchUnreadCount = async () => {
    try {
      const token = localStorage.getItem("token");
      const user = JSON.parse(localStorage.getItem("user") || "{}");

      let patientId = user.id || localStorage.getItem("userId");

      if (user.role === "caregiver") {
        const selectedPatient = JSON.parse(
          localStorage.getItem("selectedPatient") || "null"
        );

        patientId = selectedPatient?._id;
      }

      if (!token || !patientId) {
        setUnreadCount(0);
        return;
      }

      const res = await axios.get(
        `${API}/notification/unread/${patientId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setUnreadCount(res.data.count);
    } catch (err) {
      console.error(
        "Unread notification error:",
        err.response?.data || err.message
      );
    }
  };

  useEffect(() => {
    const token = localStorage.getItem("token");

    connectSocket(token);
    fetchUnreadCount();

    const interval = setInterval(fetchUnreadCount, 5000);

    const handleNewNotification = () => {
      fetchUnreadCount();
    };

    socket.on("newNotification", handleNewNotification);

    return () => {
      clearInterval(interval);
      socket.off("newNotification", handleNewNotification);
    };
  }, []);

  return (
    <nav className="dashboard-navbar">
      <div className="dashboard-logo">
        <div className="logo-icon">
          <FaHeart />
        </div>
        <span>MediGuard</span>
      </div>

      <div className="nav-links">
        <Link to="/dashboard">
          <FaHome />
          <span>Dashboard</span>
        </Link>

        <Link to="/addmedicine">
          <FaPills />
          <span>Medicines</span>
        </Link>

        <Link to="/caregiver">
          <FaUserNurse />
          <span>Caregiver</span>
        </Link>

        <Link to="/reports">
          <FaChartBar />
          <span>Reports</span>
        </Link>

        <Link to="/alerts">
          <FaBell />
          <span>Alerts</span>
        </Link>

        <Link to="/notifications" className="notifications-link">
          <FaBell />
          <span>Notifications</span>

          {unreadCount > 0 && (
            <span className="notification-badge">
              {unreadCount}
            </span>
          )}
        </Link>
      </div>

      <button
        className="logout-btn"
        onClick={handleLogout}
      >
        Sign Out
      </button>
    </nav>
  );
}
