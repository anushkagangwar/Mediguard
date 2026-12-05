
import { useState, useEffect } from "react";
import axios from "axios";
import DashboardNavbar from "../components/DashboardNavbar";

const API_URL = "https://mediguard-vgkt.onrender.com/api/caregiver";

export default function Caregiver() {
  const [caregiver, setCaregiver] = useState({
    name: "",
    relationship: "",
    phone: "",
    email: "",
  });

  const [isEditing, setIsEditing] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const user = JSON.parse(localStorage.getItem("user") || "null");

  // Fetch saved caregiver details
  const fetchCaregiver = async () => {
    if (!user?.id) {
      console.error("Patient ID not found in localStorage");
      return;
    }

    try {
      setIsLoading(true);

      const response = await axios.get(
        `${API_URL}/${user.id}`
      );

      if (response.data) {
        setCaregiver({
          name: response.data.name || "",
          relationship: response.data.relationship || "",
          phone: response.data.phone || "",
          email: response.data.email || "",
        });
      }
    } catch (error) {
      console.error(
        "Fetch caregiver error:",
        error.response?.data || error.message
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCaregiver();
  }, []);

  // Handle input changes
  const handleChange = (e) => {
    const { name, value } = e.target;

    setCaregiver((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // Create or update caregiver
  const handleSave = async () => {
    if (!user?.id) {
      alert("Patient login information not found. Please login again.");
      return;
    }

    if (
      !caregiver.name.trim() ||
      !caregiver.relationship.trim() ||
      !caregiver.phone.trim() ||
      !caregiver.email.trim()
    ) {
      alert("Please fill all caregiver details.");
      return;
    }

    try {
      setIsSaving(true);

      const response = await axios.post(API_URL, {
        patientId: user.id,
        name: caregiver.name.trim(),
        relationship: caregiver.relationship.trim(),
        phone: caregiver.phone.trim(),
        email: caregiver.email.trim(),
      });

      console.log("Caregiver save response:", response.data);

      alert(
        response.data?.message ||
        "Caregiver details saved successfully!"
      );

      setIsEditing(false);
      await fetchCaregiver();

    } catch (error) {
      console.error("Save caregiver error:", error);
      console.error("Backend response:", error.response?.data);

      alert(
        error.response?.data?.message ||
        error.response?.data?.error ||
        error.message ||
        "Failed to save caregiver. Please try again."
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <DashboardNavbar />

      <div className="caregiver-page">
        <div className="page-header">
          <h1>Caregiver</h1>
          <p>Manage your caregiver contact details.</p>
        </div>

        <div className="caregiver-card">
          {isLoading ? (
            <p>Loading caregiver details...</p>
          ) : isEditing || !caregiver.name ? (
            <>
              <label htmlFor="caregiver-name">Name</label>
              <input
                id="caregiver-name"
                type="text"
                name="name"
                placeholder="Enter caregiver name"
                value={caregiver.name}
                onChange={handleChange}
              />

              <label htmlFor="caregiver-relationship">
                Relationship
              </label>
              <input
                id="caregiver-relationship"
                type="text"
                name="relationship"
                placeholder="e.g. Father, Mother, Brother"
                value={caregiver.relationship}
                onChange={handleChange}
              />

              <label htmlFor="caregiver-phone">Phone</label>
              <input
                id="caregiver-phone"
                type="tel"
                name="phone"
                placeholder="Enter phone number"
                value={caregiver.phone}
                onChange={handleChange}
              />

              <label htmlFor="caregiver-email">Email</label>
              <input
                id="caregiver-email"
                type="email"
                name="email"
                placeholder="Enter caregiver email"
                value={caregiver.email}
                onChange={handleChange}
              />

              <button
                onClick={handleSave}
                className="save-btn"
                disabled={isSaving}
              >
                {isSaving
                  ? "Saving..."
                  : caregiver.name
                  ? "Update Caregiver"
                  : "Save Caregiver"}
              </button>
            </>
          ) : (
            <>
              <h2>{caregiver.name}</h2>

              <p>
                <strong>Relationship:</strong>{" "}
                {caregiver.relationship}
              </p>

              <p>
                <strong>Phone:</strong> {caregiver.phone}
              </p>

              <p>
                <strong>Email:</strong> {caregiver.email}
              </p>

              <button
                className="edit-btn"
                onClick={() => setIsEditing(true)}
              >
                Edit Caregiver
              </button>
            </>
          )}
        </div>
      </div>
    </>
  );
}
