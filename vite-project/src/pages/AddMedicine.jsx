
import { useState, useEffect } from "react";
import axios from "axios";
import DashboardNavbar from "../components/DashboardNavbar";

const API = "https://mediguard-vgkt.onrender.com/api/medicine";

const initialForm = {
  name: "",
  dosage: "",
  frequency: "Daily",
  time: "",
  startDate: "",
  endDate: "",
  notes: "",
};

export default function AddMedicines() {
  const user = JSON.parse(localStorage.getItem("user") || "null");
  const token = localStorage.getItem("token");

  const isPatient = user?.role === "patient";
  const isCaregiver = user?.role === "caregiver";

  const headers = {
    Authorization: `Bearer ${token}`,
  };

  const [showModal, setShowModal] = useState(false);
  const [medicines, setMedicines] = useState([]);
  const [editId, setEditId] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [formData, setFormData] = useState(initialForm);

  const fetchMedicines = async () => {
    try {
      if (!user || !token) {
        setMedicines([]);
        return;
      }

      let res;

      if (isPatient) {
        res = await axios.get(
          `${API}/patient/${user.id}`,
          { headers }
        );
      } else if (isCaregiver) {
        res = await axios.get(
          `${API}/caregiver/${user.id}`,
          { headers }
        );
      } else {
        setMedicines([]);
        return;
      }

      setMedicines(
        Array.isArray(res.data) ? res.data : []
      );
    } catch (err) {
      console.error(
        "Error fetching medicines:",
        err.response?.data || err.message
      );
      setMedicines([]);
    }
  };

  useEffect(() => {
    fetchMedicines();
  }, []);

  const handleChange = (e) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  // ADD / UPDATE — PATIENT ONLY
  const handleSave = async () => {
    if (!isPatient) return;

    try {
      if (
        !formData.name.trim() ||
        !formData.dosage.trim() ||
        !formData.time
      ) {
        alert("Please fill all required fields");
        return;
      }

      if (editId) {
        await axios.put(
          `${API}/${editId}`,
          formData,
          { headers }
        );
      } else {
        await axios.post(
          API,
          formData,
          { headers }
        );
      }

      await fetchMedicines();

      setFormData({ ...initialForm });
      setEditId(null);
      setShowModal(false);
    } catch (err) {
      console.error(
        "Save error:",
        err.response?.data || err.message
      );
      alert(
        err.response?.data?.message || "Save failed"
      );
    }
  };

  // DELETE — PATIENT ONLY
  const handleDelete = async (id) => {
    if (!isPatient) return;

    try {
      await axios.delete(`${API}/${id}`, { headers });
      await fetchMedicines();
    } catch (err) {
      console.error(
        "Delete error:",
        err.response?.data || err.message
      );
      alert("Unable to delete medicine");
    }
  };

  // MARK AS TAKEN — PATIENT ONLY
  const markAsTaken = async (id) => {
    if (!isPatient) return;

    try {
      await axios.put(
        `${API}/${id}`,
        { status: "Taken" },
        { headers }
      );

      await fetchMedicines();
    } catch (err) {
      console.error(
        "Update status error:",
        err.response?.data || err.message
      );
      alert("Unable to update medicine status");
    }
  };

  const handleEdit = (medicine) => {
    if (!isPatient) return;

    setFormData({
      name: medicine.name || "",
      dosage: medicine.dosage || "",
      frequency: medicine.frequency || "Daily",
      time: medicine.time || "",
      startDate: medicine.startDate || "",
      endDate: medicine.endDate || "",
      notes: medicine.notes || "",
    });

    setEditId(medicine._id);
    setShowModal(true);
  };

  const filteredMedicines = medicines.filter((medicine) =>
    medicine.name?.toLowerCase().includes(
      searchTerm.toLowerCase()
    )
  );

  return (
    <>
      <DashboardNavbar />

      <div className="medicines-page">
        <div className="page-header">
          <h1>Medicines</h1>

          {isPatient && (
            <button
              className="add-med-btn"
              onClick={() => {
                setEditId(null);
                setFormData({ ...initialForm });
                setShowModal(true);
              }}
            >
              + Add Medicine
            </button>
          )}
        </div>

        {isCaregiver && (
          <p className="readonly-message">
            You are viewing your linked patient's medicines.
            Medicine management is available only to the patient.
          </p>
        )}

        <div className="search-box">
          <input
            type="text"
            placeholder="Search medicines..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="medicine-grid">
          {filteredMedicines.length === 0 ? (
            <div className="medicine-card">
              <h3>No Medicines Found</h3>
              <p>
                {isPatient
                  ? "Add a medicine or try a different search."
                  : "No medicines are currently available."}
              </p>
            </div>
          ) : (
            filteredMedicines.map((medicine) => (
              <div
                key={medicine._id}
                className="medicine-card"
              >
                <h3>{medicine.name}</h3>

                <p>Dosage: {medicine.dosage}</p>
                <p>Frequency: {medicine.frequency}</p>
                <p>Reminder Time: {medicine.time}</p>
                <p>Start Date: {medicine.startDate || "--"}</p>
                <p>End Date: {medicine.endDate || "--"}</p>

                <p
                  className={
                    medicine.status === "Taken"
                      ? "status-taken"
                      : medicine.status === "Missed"
                      ? "status-missed"
                      : "status-pending"
                  }
                >
                  Status: {medicine.status || "Pending"}
                </p>

                {isPatient && (
                  <div className="medicine-actions">
                    <button
                      className="edit-btn"
                      onClick={() => handleEdit(medicine)}
                    >
                      Edit
                    </button>

                    <button
                      className="taken-btn"
                      disabled={medicine.status === "Taken"}
                      onClick={() => markAsTaken(medicine._id)}
                    >
                      {medicine.status === "Taken"
                        ? "Completed"
                        : "Taken"}
                    </button>

                    <button
                      className="delete-btn"
                      onClick={() => handleDelete(medicine._id)}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {showModal && isPatient && (
          <div className="modal-overlay">
            <div className="medicine-modal">
              <div className="modal-header">
                <h2>
                  {editId ? "Edit Medicine" : "Add Medicine"}
                </h2>

                <button
                  className="close-btn"
                  onClick={() => {
                    setShowModal(false);
                    setEditId(null);
                  }}
                >
                  ✕
                </button>
              </div>

              <div className="modal-content">
                <label>Name</label>
                <input
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                />

                <label>Dosage</label>
                <input
                  name="dosage"
                  value={formData.dosage}
                  onChange={handleChange}
                />

                <label>Time</label>
                <input
                  type="time"
                  name="time"
                  value={formData.time}
                  onChange={handleChange}
                />

                <div className="form-row">
                  <div>
                    <label>Start Date</label>
                    <input
                      type="date"
                      name="startDate"
                      value={formData.startDate}
                      onChange={handleChange}
                    />
                  </div>

                  <div>
                    <label>End Date</label>
                    <input
                      type="date"
                      name="endDate"
                      value={formData.endDate}
                      onChange={handleChange}
                    />
                  </div>
                </div>

                <select
                  name="frequency"
                  value={formData.frequency}
                  onChange={handleChange}
                >
                  <option>Daily</option>
                  <option>Twice Daily</option>
                  <option>Weekly</option>
                </select>

                <div className="modal-buttons">
                  <button
                    className="cancel-btn"
                    onClick={() => {
                      setShowModal(false);
                      setEditId(null);
                    }}
                  >
                    Cancel
                  </button>

                  <button
                    className="save-btn"
                    onClick={handleSave}
                  >
                    {editId ? "Update" : "Save"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
