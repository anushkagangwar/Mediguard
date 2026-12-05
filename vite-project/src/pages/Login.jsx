
import { requestNotificationPermission } from "../services/notification";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";

const API = "https://mediguard-vgkt.onrender.com/api";

export default function Login() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const handleLogin = async (e) => {
    e.preventDefault();

    try {
      const res = await axios.post(`${API}/auth/login`, {
        email,
        password,
      });

      const token = res.data.token;
      const user = res.data.user;

      localStorage.setItem("token", token);
      localStorage.setItem("user", JSON.stringify(user));
      localStorage.setItem("userId", user.id);

      const authHeaders = {
        Authorization: `Bearer ${token}`,
      };

      // Request notification permission and save FCM token.
      try {
        const fcmToken = await requestNotificationPermission();

        if (fcmToken) {
          await axios.post(
            `${API}/notification/save-token`,
            { fcmToken },
            { headers: authHeaders }
          );
        }
      } catch (err) {
        console.error(
          "Save Token Error:",
          err.response?.data || err.message
        );
      }

      // Fetch the linked patient for caregiver accounts.
      if (user.role === "caregiver") {
        try {
          const patientRes = await axios.get(
            `${API}/patient-caregiver/dashboard/${user.id}`,
            { headers: authHeaders }
          );

          localStorage.setItem(
            "selectedPatient",
            JSON.stringify(patientRes.data)
          );
        } catch (err) {
          console.error(
            "Fetch Linked Patient Error:",
            err.response?.data || err.message
          );

          localStorage.removeItem("selectedPatient");
        }
      } else {
        localStorage.removeItem("selectedPatient");
      }

      alert("Login Successful");
      navigate("/dashboard");
    } catch (error) {
      alert(
        error.response?.data?.message || "Login Failed"
      );
    }
  };

  return (
    <div className="login-container">
      <div className="login-card">
        <h1>Welcome Back</h1>

        <p className="subtitle">
          Sign in to continue using MediGuard.
        </p>

        <form
          className="login-form"
          onSubmit={handleLogin}
        >
          <input
            type="email"
            placeholder="Email Address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <button
            type="submit"
            className="login-btn"
          >
            Sign In
          </button>
        </form>

        <p className="register-link">
          Don't have an account?{" "}
          <Link to="/register">Create Account</Link>
        </p>
      </div>
    </div>
  );
}
