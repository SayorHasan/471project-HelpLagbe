import { T } from "../../Language";
import { useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import L from "leaflet";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import "./service-area-map.css";

const DEFAULT_CENTER = [23.8103, 90.4125];

const servicePinIcon = L.divIcon({
  className: "service-area-map-marker",
  html: "<span></span>",
  iconSize: [26, 26],
  iconAnchor: [13, 13],
});

function FitMarkers({ positions }) {
  const map = useMap();

  useEffect(() => {
    if (positions.length === 1) {
      map.setView(positions[0].position, 14);
    } else if (positions.length > 1) {
      map.fitBounds(
        positions.map(({ position }) => position),
        { padding: [32, 32], maxZoom: 14 }
      );
    } else {
      map.setView(DEFAULT_CENTER, 11);
    }
  }, [map, positions]);

  return null;
}

function ServiceAreaMap({ area, professionals }) {
  const positions = useMemo(
    () =>
      professionals.flatMap((professional) => {
        const location = professional.serviceLocation;
        if (location?.lat == null || location?.lng == null) return [];
        const lat = Number(location.lat);
        const lng = Number(location.lng);
        if (
          !Number.isFinite(lat) ||
          lat < -90 ||
          lat > 90 ||
          !Number.isFinite(lng) ||
          lng < -180 ||
          lng > 180
        ) {
          return [];
        }
        return [{ professional, position: [lat, lng] }];
      }),
    [professionals]
  );

  return (
    <section className="service-area-map-section">
      <div className="service-area-map-heading">
        <div>
          <h2><T>Professionals serving</T> {area}</h2>
          <p>
            Profiles show service areas rather than private map coordinates.
          </p>
        </div>
        <span>
          {positions.length} of {professionals.length} mapped
        </span>
      </div>
      {positions.length === 0 && (
        <p className="service-area-map-empty">
          No professionals in this area have added a map pin yet. You can still
          browse all matching profiles below.
        </p>
      )}
      <MapContainer
        center={DEFAULT_CENTER}
        zoom={11}
        className="service-area-map"
        scrollWheelZoom
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitMarkers positions={positions} />
        {positions.map(({ professional, position }) => (
          <Marker
            key={professional._id}
            position={position}
            icon={servicePinIcon}
          >
            <Popup>
              <strong>{professional.name}</strong>
              <br />
              {professional.experienceYears} years experience
              <br />
              <Link to={`/professionals/${professional._id}`}>
                <T>View professional</T>
              </Link>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </section>
  );
}

export default ServiceAreaMap;