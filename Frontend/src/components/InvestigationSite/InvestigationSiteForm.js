import React, { Suspense, lazy, useState } from "react";
import Button from "../UI/Button/Button";
import styles from "./InvestigationSiteForm.module.css";

// Loaded on demand so Leaflet is only downloaded when the picker is opened.
const MapPickerModal = lazy(() => import("./MapPickerModal"));

const emptyForm = {
  title: "",
  lat: "",
  lng: "",
  radius: "",
  status: "OPEN",
};

function InvestigationSiteForm({ onSubmit, onCancel, initialData }) {
  const [form, setForm] = useState(
    initialData
      ? {
          title: initialData.title || "",
          lat: initialData.lat || "",
          lng: initialData.lng || "",
          radius: initialData.radius || "",
          status: initialData.status || "OPEN",
        }
      : { ...emptyForm }
  );

  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState("");
  const [showMapPicker, setShowMapPicker] = useState(false);

  // Centre the map on the form's coordinates when they are valid.
  const currentPosition =
    form.lat !== "" && form.lng !== "" && !isNaN(form.lat) && !isNaN(form.lng)
      ? { lat: Number(form.lat), lng: Number(form.lng) }
      : null;

  const handleMapAdd = ({ lat, lng }) => {
    setForm((prev) => ({ ...prev, lat, lng }));
    setLocationMessage("Location set from map.");
    setShowMapPicker(false);
  };

  // Fills lat/lng from the browser's current position.
  // Geolocation only works on HTTPS or localhost.
  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocationMessage("Geolocation is not supported by this browser.");
      return;
    }

    setLocating(true);
    setLocationMessage("Getting your location...");

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setForm((prev) => ({
          ...prev,
          lat: Number(coords.latitude.toFixed(6)),
          lng: Number(coords.longitude.toFixed(6)),
        }));
        setLocationMessage(
          `Location set (accuracy about ${Math.round(coords.accuracy)} m).`
        );
        setLocating(false);
      },
      (error) => {
        const messages = {
          1: "Location permission was denied.",
          2: "Your location could not be determined.",
          3: "Getting your location timed out.",
        };
        setLocationMessage(messages[error.code] || "Could not get your location.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const payload = {
      ...form,
      lat: Number(form.lat),
      lng: Number(form.lng),
      radius: Number(form.radius),
    };
    onSubmit(payload);
  };

  return (
    <form onSubmit={handleSubmit} className={styles.form}>
      <h3>{initialData ? "Edit Site" : "Create New Investigation Site"}</h3>

      <div className={styles.field}>
        <label htmlFor="site-title">Title *</label>
        <input
          id="site-title"
          name="title"
          value={form.title}
          onChange={handleChange}
          required
        />
      </div>

      <div className={styles.row}>
        <div className={styles.field}>
          <label htmlFor="site-lat">Latitude *</label>
          <input
            id="site-lat"
            name="lat"
            type="number"
            step="any"
            value={form.lat}
            onChange={handleChange}
            required
          />
        </div>
        <div className={styles.field}>
          <label htmlFor="site-lng">Longitude *</label>
          <input
            id="site-lng"
            name="lng"
            type="number"
            step="any"
            value={form.lng}
            onChange={handleChange}
            required
          />
        </div>
        <div className={styles.field}>
          <label htmlFor="site-radius">Radius (m) *</label>
          <input
            id="site-radius"
            name="radius"
            type="number"
            value={form.radius}
            onChange={handleChange}
            required
          />
        </div>
      </div>

      <div className={styles.locationRow}>
        <Button onClick={handleUseCurrentLocation} disabled={locating}>
          {locating ? "Locating..." : "📍 Use current location"}
        </Button>
        <Button onClick={() => setShowMapPicker(true)}>🗺️ Select location on map</Button>
        <span className={styles.locationMessage} role="status" aria-live="polite">
          {locationMessage}
        </span>
      </div>

      <div className={styles.field}>
        <label htmlFor="site-status">Status</label>
        <select
          id="site-status"
          name="status"
          value={form.status}
          onChange={handleChange}
        >
          <option value="OPEN">Open</option>
          <option value="SOLVED">Solved</option>
          <option value="FAILED">Failed</option>
        </select>
      </div>

      <div className={styles.actions}>
        <Button type="submit">{initialData ? "Update" : "Create"}</Button>
        <Button onClick={onCancel}>Cancel</Button>
      </div>

      {showMapPicker && (
        <Suspense fallback={null}>
          <MapPickerModal
            initialPosition={currentPosition}
            onAdd={handleMapAdd}
            onClose={() => setShowMapPicker(false)}
          />
        </Suspense>
      )}
    </form>
  );
}

export default InvestigationSiteForm;
