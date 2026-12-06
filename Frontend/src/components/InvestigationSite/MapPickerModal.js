import React, { useEffect, useState } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import markerIconUrl from "leaflet/dist/images/marker-icon.png";
import markerIconRetinaUrl from "leaflet/dist/images/marker-icon-2x.png";
import markerShadowUrl from "leaflet/dist/images/marker-shadow.png";
import Modal from "../UI/Modal/Modal";
import Button from "../UI/Button/Button";
import styles from "./MapPickerModal.module.css";

// Eindhoven city centre (Markt), used when the form has no coordinates yet.
const DEFAULT_CENTER = { lat: 51.4392891, lng: 5.478524 };
const DEFAULT_ZOOM = 15;

// Leaflet's default icon paths break under webpack, so set them explicitly.
const markerIcon = L.icon({
  iconUrl: markerIconUrl,
  iconRetinaUrl: markerIconRetinaUrl,
  shadowUrl: markerShadowUrl,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  shadowSize: [41, 41],
});

const round6 = (n) => Number(n.toFixed(6));

function ClickToSelect({ onSelect }) {
  useMapEvents({
    click: (e) => onSelect({ lat: round6(e.latlng.lat), lng: round6(e.latlng.lng) }),
  });
  return null;
}

// Recalculates map size once the modal has been laid out.
function FixSizeOnOpen() {
  const map = useMap();
  useEffect(() => {
    const id = setTimeout(() => map.invalidateSize(), 0);
    return () => clearTimeout(id);
  }, [map]);
  return null;
}

function MapPickerModal({ initialPosition, onAdd, onClose }) {
  const [selected, setSelected] = useState(null);

  const center = initialPosition || DEFAULT_CENTER;

  return (
    <Modal
      title="Select location on map"
      onClose={onClose}
      footer={
        <>
          <span className={styles.selection} role="status" aria-live="polite">
            {selected
              ? `Selected: ${selected.lat}, ${selected.lng}`
              : "No location selected"}
          </span>
          <Button onClick={onClose}>Cancel</Button>
          <Button onClick={() => onAdd(selected)} disabled={!selected}>
            Add
          </Button>
        </>
      }
    >
      <p className={styles.help}>Click on the map to choose the investigation site location.</p>
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={DEFAULT_ZOOM}
        className={styles.map}
        scrollWheelZoom
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ClickToSelect onSelect={setSelected} />
        <FixSizeOnOpen />
        {selected && <Marker position={[selected.lat, selected.lng]} icon={markerIcon} />}
      </MapContainer>
    </Modal>
  );
}

export default MapPickerModal;
