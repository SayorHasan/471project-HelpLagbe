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
import { areaCenters, detectServiceArea } from "../../utils/detectServiceArea";
import {
  reverseGeocode,
  searchAddresses,
} from "../../services/geocodingService";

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

const isRequestCancelled = (error) =>
  error.name === "AbortError" || error.code === "ERR_CANCELED";

function MapEvents({ onSelect }) {
  useMapEvents({
    click(event) {
      onSelect(toCoordinates(event.latlng.lat, event.latlng.lng));
    },
  });
  return null;
}

function MapCenter({ position }) {
  const map = useMap();
  useEffect(() => {
    map.setView(position);
  }, [position, map]);
  return null;
}

function LocationPicker({
  address,
  coordinates,
  onAddressChange,
  onLocationChange,
  previewArea,
  onSelectionStart,
  inputId = "address",
  label = "Service address",
  placeholder = "Enter the complete address where the service is needed",
  required = true,
  showCurrentLocation = true,
  helperText = "Click the map or drag the pin to fine-tune the service location.",
}) {
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [locating, setLocating] = useState(false);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const reverseController = useRef(null);
  const searchController = useRef(null);
  const geolocationRequest = useRef(0);
  const markerPosition = useMemo(
    () => coordinates ? [coordinates.lat, coordinates.lng] : areaCenters[previewArea] || DEFAULT_CENTER,
    [coordinates, previewArea]
  );

  useEffect(
    () => () => {
      geolocationRequest.current += 1;
      reverseController.current?.abort();
      searchController.current?.abort();
    },
    []
  );

  const searchAddress = async () => {
    const query = address.trim();
    if (query.length < 3) {
      setLocationError("Enter at least 3 characters to search for an address.");
      return;
    }
    searchController.current?.abort();
    const controller = new AbortController();
    searchController.current = controller;
    setSearching(true);
    setLocationError("");
    setSuggestions([]);
    setSuggestionsOpen(true);
    try {
      const locations = await searchAddresses(query, controller.signal);
      setSuggestions(locations);
      if (locations.length === 0) {
        setLocationError("No matching addresses found. Try a nearby landmark.");
      }
    } catch (error) {
      if (!isRequestCancelled(error)) {
        setLocationError(
          error.response?.data?.message ||
            "Location search is temporarily unavailable."
        );
      }
    } finally {
      if (searchController.current === controller) {
        searchController.current = null;
        setSearching(false);
      }
    }
  };

  const geocodeCoordinates = async (nextCoordinates) => {
    reverseController.current?.abort();
    searchController.current?.abort();
    searchController.current = null;
    setSearching(false);
    const controller = new AbortController();
    reverseController.current = controller;
    onLocationChange(nextCoordinates, "", detectServiceArea(null, nextCoordinates));
    try {
      const location = await reverseGeocode(nextCoordinates, controller.signal);
      if (!controller.signal.aborted) {
        onLocationChange(nextCoordinates, location.display_name, detectServiceArea(location, nextCoordinates));
      }
    } catch (error) {
      if (!isRequestCancelled(error)) {
        setLocationError(
          error.response?.data?.message ||
            "Unable to find an address for this map location."
        );
      }
    }
  };

  const selectCoordinates = async (nextCoordinates) => {
    onSelectionStart();
    geolocationRequest.current += 1;
    setLocating(false);
    searchController.current?.abort();
    searchController.current = null;
    setSearching(false);
    setSuggestionsOpen(false);
    setSuggestions([]);
    setLocationError("");
    await geocodeCoordinates(nextCoordinates);
  };

  const selectSuggestion = (suggestion) => {
    onSelectionStart();
    geolocationRequest.current += 1;
    setLocating(false);
    searchController.current?.abort();
    searchController.current = null;
    setSearching(false);
    reverseController.current?.abort();
    const nextCoordinates = toCoordinates(suggestion.lat, suggestion.lon);
    onLocationChange(nextCoordinates, suggestion.display_name, detectServiceArea(suggestion, nextCoordinates));
    setSuggestionsOpen(false);
    setSuggestions([]);
    setLocationError("");
  };

  const useCurrentLocation = () => {
    setLocationError("");
    searchController.current?.abort();
    searchController.current = null;
    setSearching(false);
    setSuggestionsOpen(false);
    setSuggestions([]);
    if (!navigator.geolocation) {
      setLocationError("Location access is not available in this browser.");
      return;
    }

    reverseController.current?.abort();
    onSelectionStart();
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
      <label htmlFor={inputId}>
        <MapPin size={15} />
        {label}
      </label>
      <div className="location-address-input">
        <textarea
          id={inputId}
          name={inputId}
          placeholder={placeholder}
          value={address}
          onChange={(event) => {
            geolocationRequest.current += 1;
            searchController.current?.abort();
            searchController.current = null;
            reverseController.current?.abort();
            setLocating(false);
            onAddressChange(event.target.value);
            onLocationChange(null, null);
            setSuggestions([]);
            setSearching(false);
            setSuggestionsOpen(false);
            setLocationError("");
          }}
          rows={2}
          maxLength={300}
          required={required}
        />
        <button
          type="button"
          className="location-search-button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={searchAddress}
          disabled={searching || address.trim().length < 3}
        >
          {searching ? "Searching..." : "Search address"}
        </button>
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
        {showCurrentLocation && (
          <button
            type="button"
            className="use-current-location-button"
            onClick={useCurrentLocation}
            disabled={locating}
          >
            <Crosshair size={15} />
            {locating ? "Finding location..." : "Use Current Location"}
          </button>
        )}
      </div>
      {locationError && (
        <p className="location-picker-error" role="status">
          {locationError}
        </p>
      )}
      <MapContainer
        center={markerPosition}
        zoom={coordinates ? 15 : 12}
        className="service-request-map"
        scrollWheelZoom
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapCenter position={markerPosition} />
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
        {helperText} Map and search data by OpenStreetMap contributors.
      </span>
    </div>
  );
}

export default LocationPicker;
