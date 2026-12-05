
import { useEffect, useState, useCallback } from "react";
import axios from "axios";
import DashboardNavbar from "../components/DashboardNavbar";
import socket from "../services/socket";
import {
  FaBell,
  FaTrash,
  FaCheckCircle,
  FaRegCircle,
} from "react-icons/fa";

const API = "https://mediguard-vgkt.onrender.com/api";

export default function Notifications() {
  const [notifications, setNotifications] = useState([]);

  const patientId = localStorage.getItem("userId");
  const token = localStorage.getItem("token");

  const authHeaders = {
    Authorization: `Bearer ${token}`,
  };

  const fetchNotifications = useCallback(async () => {
    if (!patientId || !token) {
      console.error("Patient ID or authentication token missing.");
      return;
    }

    try {
      const res = await axios.get(
        `${API}/notification/patient/${patientId}`,
        { headers: authHeaders }
      );

      setNotifications(res.data);
    } catch (err) {
      console.error(
        "Error fetching notifications:",
        err.response?.data || err.message
      );
    }
  }, [patientId, token]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  useEffect(() => {
    const handleNewNotification = (notification) => {
      console.log("New Notification:", notification);
      setNotifications((prev) => [
        notification,
        ...prev,
      ]);
    };

    socket.on("newNotification", handleNewNotification);

    return () => {
      socket.off("newNotification", handleNewNotification);
    };
  }, []);

  const markAsRead = async (id) => {
    try {
      await axios.put(
        `${API}/notification/${id}/read`,
        {},
        { headers: authHeaders }
      );

      fetchNotifications();
    } catch (err) {
      console.error(
        "Mark as Read Error:",
        err.response?.data || err.message
      );
    }
  };

  const deleteNotification = async (id) => {
    try {
      await axios.delete(
        `${API}/notification/${id}`,
        { headers: authHeaders }
      );

      fetchNotifications();
    } catch (err) {
      console.error(
        "Delete Notification Error:",
        err.response?.data || err.message
      );
    }
  };

  return (
    <>
      <DashboardNavbar />

      <div className="notifications-container">
        <div className="notifications-header">
          <h1>
            <FaBell
              style={{
                color: "#FFC107",
                marginRight: "10px",
              }}
            />
            Notifications
          </h1>

          <p>
            View all medicine reminders and notification history.
          </p>
        </div>

        {notifications.length === 0 ? (
          <div className="empty-box">
            <FaBell
              style={{
                fontSize: "60px",
                color: "#bbb",
                marginBottom: "15px",
              }}
            />

            <h2>No Notifications Yet</h2>

            <p>
              All medicine reminders will appear here.
            </p>
          </div>
        ) : (
          notifications.map((notification) => (
            <div
              key={notification._id}
              className="notification-card"
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                }}
              >
                <div>
                  <h2 className="notification-title">
                    {notification.title}
                  </h2>

                  <p className="notification-body">
                    {notification.body}
                  </p>

                  <p className="notification-date">
                    {new Date(
                      notification.createdAt
                    ).toLocaleString()}
                  </p>
                </div>

                <div>
                  {notification.isRead ? (
                    <span className="read">
                      <FaCheckCircle /> Read
                    </span>
                  ) : (
                    <span className="unread">
                      <FaRegCircle /> Unread
                    </span>
                  )}
                </div>
              </div>

              <div className="notification-footer">
                <div></div>

                <div className="notification-buttons">
                  {!notification.isRead && (
                    <button
                      className="mark-btn"
                      onClick={() =>
                        markAsRead(notification._id)
                      }
                    >
                      Mark as Read
                    </button>
                  )}

                  <button
                    className="delete-btn"
                    onClick={() =>
                      deleteNotification(notification._id)
                    }
                  >
                    <FaTrash /> Delete
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </>
  );
}
