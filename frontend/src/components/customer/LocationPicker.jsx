import { useEffect, useMemo, useRef, useState } from "react";
import {
  MapContainer,
  Marker,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import { Crosshair, MapPin } from "lucide-react";
import "leaflet/dist/leaflet.css";

const DEFAULT_CENTER = [23.8103, 90.4125];

const markerIcon = L.icon({
  iconUrl: new URL("leaflet/dist/images/marker-icon.png", import.meta.url).href,
  iconRetinaUrl: new URL(
    "leaflet/dist/images/marker-icon-2x.png",
    import.meta.url
  ).href,
  shadowUrl: new URL("leaflet/dist/images/marker-shadow.png", import.meta.url)
    .href,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

const toCoordinates = (lat, lng) => ({
  lat: Number(lat),
  lng: Number(lng),
});

async function reverseGeocode({ lat, lng }, signal) {
  const params = new URLSearchParams({
    format: "jsonv2",
    lat: String(lat),
    lon: String(lng),
  });
  const response = await fetch(
    `https://nominatim.openstreetmap.org/reverse?${params}`,
    { headers: { Accept: "application/json" }, signal }
  );
  if (!response.ok) {
    throw new Error("Unable to find an address for this map location.");
  }
  const result = await response.json();
  if (!result.display_name) {
    throw new Error("No address was found for this map location.");
  }
  return result.display_name;
}

function MapEvents({ onSelect }) {
  useMapEvents({
    click(event) {
      onSelect(toCoordinates(event.latlng.lat, event.latlng.lng));
    },
  });
  return null;
}

function MapCenter({ coordinates }) {
  const map = useMap();
  useEffect(() => {
    map.setView(
      coordinates ? [coordinates.lat, coordinates.lng] : DEFAULT_CENTER
    );
  }, [coordinates, map]);
  return null;
}

function LocationPicker({
  address,
  coordinates,
  onAddressChange,
  onLocationChange,
}) {
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [locating, setLocating] = useState(false);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const reverseController = useRef(null);
  const geolocationRequest = useRef(0);
  const markerPosition = useMemo(
    () => (coordinates ? [coordinates.lat, coordinates.lng] : DEFAULT_CENTER),
    [coordinates]
  );

  useEffect(() => {
    const query = address.trim();
    if (query.length < 3 || !suggestionsOpen) {
      return undefined;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(async () => {
      try {
        setSearching(true);
        const params = new URLSearchParams({
          q: query,
          format: "jsonv2",
          addressdetails: "1",
          limit: "5",
        });
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?${params}`,
          { headers: { Accept: "application/json" }, signal: controller.signal }
        );
        if (!response.ok) {
          throw new Error("Location search is temporarily unavailable.");
        }
        setSuggestions(await response.json());
        setLocationError("");
      } catch (error) {
        if (error.name !== "AbortError") {
          setSuggestions([]);
          setLocationError(error.message);
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 400);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [address, suggestionsOpen]);

  const geocodeCoordinates = async (nextCoordinates) => {
    reverseController.current?.abort();
    const controller = new AbortController();
    reverseController.current = controller;
    onLocationChange(nextCoordinates, null);
    try {
      const nextAddress = await reverseGeocode(
        nextCoordinates,
        controller.signal
      );
      if (!controller.signal.aborted) {
        onLocationChange(nextCoordinates, nextAddress);
      }
    } catch (error) {
      if (error.name !== "AbortError") setLocationError(error.message);
    }
  };

  const selectCoordinates = async (nextCoordinates) => {
    geolocationRequest.current += 1;
    setLocating(false);
    setSuggestionsOpen(false);
    setSuggestions([]);
    setLocationError("");
    await geocodeCoordinates(nextCoordinates);
  };

  const selectSuggestion = (suggestion) => {
    geolocationRequest.current += 1;
    setLocating(false);
    reverseController.current?.abort();
    const nextCoordinates = toCoordinates(suggestion.lat, suggestion.lon);
    onLocationChange(nextCoordinates, suggestion.display_name);
    setSuggestionsOpen(false);
    setSuggestions([]);
    setLocationError("");
  };

  const useCurrentLocation = () => {
    setLocationError("");
    if (!navigator.geolocation) {
      setLocationError("Location access is not available in this browser.");
      return;
    }

    setLocating(true);
    const requestId = geolocationRequest.current + 1;
    geolocationRequest.current = requestId;
    navigator.geolocation.getCurrentPosition(
      async ({ coords: current }) => {
        if (geolocationRequest.current !== requestId) return;
        const nextCoordinates = toCoordinates(current.latitude, current.longitude);
        await geocodeCoordinates(nextCoordinates);
        if (geolocationRequest.current === requestId) setLocating(false);
      },
      (error) => {
        if (geolocationRequest.current !== requestId) return;
        setLocating(false);
        setLocationError(
          error.code === error.PERMISSION_DENIED
            ? "Location permission was denied. Enter an address or choose a map pin."
            : "Could not determine your location. Enter an address or choose a map pin."
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="location-picker">
      <label htmlFor="address">
        <MapPin size={15} />
        Service address
      </label>
      <div className="location-address-input">
        <textarea
          id="address"
          name="address"
          placeholder="Enter the complete address where the service is needed"
          value={address}
          onChange={(event) => {
            geolocationRequest.current += 1;
            reverseController.current?.abort();
            setLocating(false);
            onAddressChange(event.target.value);
            onLocationChange(null, null);
            setSuggestions([]);
            setSearching(false);
            setSuggestionsOpen(true);
          }}
          onFocus={() => {
            setSuggestions([]);
            setSuggestionsOpen(true);
          }}
          onBlur={() =>
            window.setTimeout(() => {
              setSuggestionsOpen(false);
              setSearching(false);
            }, 150)
          }
          rows={2}
          maxLength={300}
          required
        />
        {suggestionsOpen && suggestions.length > 0 && (
          <div className="location-suggestions" role="listbox">
            {suggestions.map((suggestion) => (
              <button
                type="button"
                role="option"
                key={suggestion.place_id}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => selectSuggestion(suggestion)}
              >
                <MapPin size={15} />
                <span>{suggestion.display_name}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="location-picker-actions">
        <span>
          {searching
            ? "Searching OpenStreetMap..."
            : coordinates
              ? `Pin: ${coordinates.lat.toFixed(5)}, ${coordinates.lng.toFixed(5)}`
              : "Search an address or place the pin on the map."}
        </span>
        <button
          type="button"
          className="use-current-location-button"
          onClick={useCurrentLocation}
          disabled={locating}
        >
          <Crosshair size={15} />
          {locating ? "Finding location..." : "Use Current Location"}
        </button>
      </div>
      {locationError && (
        <p className="location-picker-error" role="status">
          {locationError}
        </p>
      )}
      <MapContainer
        center={coordinates ? [coordinates.lat, coordinates.lng] : DEFAULT_CENTER}
        zoom={coordinates ? 15 : 12}
        className="service-request-map"
        scrollWheelZoom
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapCenter coordinates={coordinates} />
        <MapEvents onSelect={selectCoordinates} />
        <Marker
          position={markerPosition}
          icon={markerIcon}
          draggable
          eventHandlers={{
            dragend(event) {
              const { lat, lng } = event.target.getLatLng();
              selectCoordinates(toCoordinates(lat, lng));
            },
          }}
        />
      </MapContainer>
      <span className="request-field-hint">
        Click the map or drag the pin to fine-tune the service location. Search
        suggestions and map data by OpenStreetMap contributors.
      </span>
    </div>
  );
}

export default LocationPicker;
