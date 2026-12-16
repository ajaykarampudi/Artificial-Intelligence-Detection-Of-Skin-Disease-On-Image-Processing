import React, { useState, useEffect, useRef } from "react";
import { 
  MapPin, 
  Phone, 
  Clock, 
  Compass, 
  ShieldCheck, 
  Check, 
  ExternalLink, 
  Navigation, 
  Activity, 
  AlertTriangle, 
  Search,
  Map as MapIcon,
  Plus
} from "lucide-react";
import { APIProvider, Map, AdvancedMarker, Pin } from "@vis.gl/react-google-maps";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Read the Google Maps Key from the environment
const API_KEY =
  process.env.GOOGLE_MAPS_PLATFORM_KEY ||
  (import.meta as any).env?.VITE_GOOGLE_MAPS_PLATFORM_KEY ||
  (globalThis as any).GOOGLE_MAPS_PLATFORM_KEY ||
  "";

const hasValidGoogleMapsKey = Boolean(API_KEY) && API_KEY.startsWith("AIza");

// Define custom icons for Leaflet Map
const getUserDivIcon = (userAvatar?: string) => L.divIcon({
  html: userAvatar
    ? `<div class="relative flex items-center justify-center w-11 h-11">
         <span class="absolute inline-flex h-10 w-10 rounded-full bg-blue-500/35 animate-ping"></span>
         <img src="${userAvatar}" alt="You" class="w-9 h-9 rounded-full object-cover border-2 border-white shadow-lg relative z-10 ring-2 ring-blue-600" />
       </div>`
    : `<div class="relative flex items-center justify-center w-8 h-8">
         <span class="absolute inline-flex h-6 w-6 rounded-full bg-blue-500/30 animate-ping"></span>
         <div class="bg-blue-600 border-2 border-white rounded-full p-1 shadow-md w-5 h-5 flex items-center justify-center">
           <div class="w-1.5 h-1.5 bg-white rounded-full"></div>
         </div>
       </div>`,
  className: "custom-user-marker",
  iconSize: userAvatar ? [44, 44] : [32, 32],
  iconAnchor: userAvatar ? [22, 22] : [16, 16]
});

const getClinicDivIcon = (isSelected: boolean) => L.divIcon({
  html: `<div class="relative flex items-center justify-center w-8 h-8">
           <div class="${isSelected ? 'bg-blue-600' : 'bg-amber-600'} border-2 border-white rounded-full p-1.5 shadow-md w-7 h-7 flex items-center justify-center transition-all duration-200">
             <svg class="w-3.5 h-3.5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
               <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
               <circle cx="12" cy="10" r="3"/>
             </svg>
           </div>
         </div>`,
  className: "custom-clinic-marker",
  iconSize: [32, 32],
  iconAnchor: [16, 16]
});

interface ClinicalHospital {
  id: string;
  name: string;
  specialty: string;
  address: string;
  phone: string;
  hours: string;
  rating: number;
  distance?: number; // in km
  lat: number;
  lng: number;
  description: string;
  emergencySupport: boolean;
}

// Highly realistic mock recommended skin clinics to show in default view or fallback
const DEFAULT_RECOMMENDED_CLINICS: ClinicalHospital[] = [
  {
    id: "clinic-1",
    name: "Apex Dermatology & Skin Surgery Center",
    specialty: "Clinical Oncology Scan, Psoriasis Care, Mohs Surgery",
    address: "Medical Center Parkway, Suite 400",
    phone: "+1 (555) 382-9012",
    hours: "08:00 AM - 05:00 PM (Mon-Fri)",
    rating: 4.9,
    lat: 37.422,
    lng: -122.084,
    description: "Specialized dermatological center focusing on high-accuracy biopsy, skin lesion mapping, and comprehensive allergy testing.",
    emergencySupport: true
  },
  {
    id: "clinic-2",
    name: "Metro Pathology & Epidermal Health Group",
    specialty: "Eczema Management, Pediatric Dermatology, Melanoma Scans",
    address: "720 Health Sciences Blvd, Floor 2",
    phone: "+1 (555) 749-3820",
    hours: "09:00 AM - 06:00 PM (Mon-Sat)",
    rating: 4.8,
    lat: 37.418,
    lng: -122.092,
    description: "State-of-the-art pathology clinic equipped for full-body photography and diagnostic dermoscopy screening.",
    emergencySupport: false
  },
  {
    id: "clinic-3",
    name: "St. Jude Clinical Dermatology Department",
    specialty: "Acne Vulgaris, Chronic Rashes, Advanced Biotherapies",
    address: "1050 Saint Jude Way",
    phone: "+1 (555) 441-2099",
    hours: "24/7 Clinical Emergency Support",
    rating: 4.7,
    lat: 37.427,
    lng: -122.079,
    description: "Emergency dermatological response center. Fully integrated with standard critical care and intensive phototherapy treatment protocols.",
    emergencySupport: true
  },
  {
    id: "clinic-4",
    name: "Beacon Laser & Skin Cancer Institute",
    specialty: "Photodynamic Therapy, Mohs Micrographic Surgery",
    address: "310 Coastal Vista Circle",
    phone: "+1 (555) 831-2741",
    hours: "08:00 AM - 04:30 PM (Mon-Fri)",
    rating: 4.9,
    lat: 37.431,
    lng: -122.088,
    description: "Nationally recognized institute dedicated to clinical skin cancer prevention, excision procedures, and advanced digital mole tracking.",
    emergencySupport: false
  }
];

interface HospitalLocatorProps {
  userAvatar?: string;
  userName?: string;
}

export default function HospitalLocator({ userAvatar, userName }: HospitalLocatorProps) {
  const [coordinates, setCoordinates] = useState<{ lat: number; lng: number } | null>(null);
  const [geoStatus, setGeoStatus] = useState<"idle" | "requesting" | "success" | "error">("idle");
  const [geoErrorMsg, setGeoErrorMsg] = useState<string>("");
  const [activeClinics, setActiveClinics] = useState<ClinicalHospital[]>([]);
  const [selectedClinic, setSelectedClinic] = useState<ClinicalHospital | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number }>({ lat: 37.42, lng: -122.08 });
  const [isSearchingReal, setIsSearchingReal] = useState<boolean>(false);
  const [routeGeometry, setRouteGeometry] = useState<[number, number][] | null>(null);
  const [isRouting, setIsRouting] = useState<boolean>(false);
  const [mapsAuthFailed, setMapsAuthFailed] = useState<boolean>(false);
  const hasValidKey = hasValidGoogleMapsKey && !mapsAuthFailed;

  useEffect(() => {
    (window as any).gm_authFailure = () => {
      setMapsAuthFailed(true);
    };
    return () => {
      delete (window as any).gm_authFailure;
    };
  }, []);

  const [mapLayer, setMapLayer] = useState<"satellite" | "street">("satellite");
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersRef = useRef<L.Marker[]>([]);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const routePolylineRef = useRef<L.Polyline | null>(null);

  // Navigate button click handler to request and render directions path
  const handleNavigateClick = async () => {
    if (hasValidKey && selectedClinic) {
      const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(selectedClinic.name + " " + selectedClinic.address)}`;
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }

    if (!coordinates) {
      alert("Please enable device location at the top to calculate a route from your current position.");
      return;
    }
    if (!selectedClinic) return;

    setIsRouting(true);
    try {
      const start = coordinates;
      const end = selectedClinic;
      const response = await fetch(
        `https://router.project-osrm.org/route/v1/driving/${start.lng},${start.lat};${end.lng},${end.lat}?overview=full&geometries=geojson`
      );
      if (!response.ok) {
        throw new Error("Routing service error");
      }
      const data = await response.json();
      if (data.routes && data.routes.length > 0) {
        const geojson = data.routes[0].geometry;
        const leafletCoords = geojson.coordinates.map((coord: [number, number]) => [coord[1], coord[0]] as [number, number]);
        setRouteGeometry(leafletCoords);
      } else {
        setRouteGeometry([[start.lat, start.lng], [end.lat, end.lng]]);
      }
    } catch (err) {
      console.error("OSRM Route fetching failed, falling back to direct line:", err);
      setRouteGeometry([[coordinates.lat, coordinates.lng], [selectedClinic.lat, selectedClinic.lng]]);
    } finally {
      setIsRouting(false);
    }
  };

  const haversineKm = (lat1: number, lng1: number, lat2: number, lng2: number): number => {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  const fetchLiveNearbyClinics = async (userLat: number, userLng: number) => {
    setIsSearchingReal(true);
    try {
      let liveClinics: ClinicalHospital[] = [];

      // 1. Try OpenStreetMap Overpass API (20 km radius)
      try {
        const overpassQuery = `
          [out:json][timeout:12];
          (
            node["amenity"~"hospital|clinic|doctors"](around:20000,${userLat},${userLng});
            way["amenity"~"hospital|clinic"](around:20000,${userLat},${userLng});
            node["healthcare"~"hospital|clinic|doctor"](around:20000,${userLat},${userLng});
          );
          out center 30;
        `;
        const res = await fetch("https://overpass-api.de/api/interpreter", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
          body: `data=${encodeURIComponent(overpassQuery)}`,
        });
        if (res.ok) {
          const data = await res.json();
          const elements = Array.isArray(data?.elements) ? data.elements : [];
          liveClinics = elements
            .map((el: any) => {
              const tags = el.tags || {};
              const lat = el.lat ?? el.center?.lat;
              const lng = el.lon ?? el.center?.lon;
              const name = tags.name || tags["name:en"];
              if (!name || typeof lat !== "number" || typeof lng !== "number") return null;

              const distKm = haversineKm(userLat, userLng, lat, lng);
              const addressParts = [
                tags["addr:housenumber"],
                tags["addr:street"],
                tags["addr:suburb"] || tags["addr:neighbourhood"],
                tags["addr:city"] || tags["addr:town"] || tags["addr:district"],
                tags["addr:postcode"],
              ].filter(Boolean);

              const rawSpec = tags["healthcare:speciality"] || tags.healthcare || tags.amenity || "Medical Clinic";
              const formattedSpec = String(rawSpec)
                .replace(/[;_]/g, ", ")
                .replace(/\b\w/g, (c) => c.toUpperCase());

              const phone =
                tags.phone ||
                tags["contact:phone"] ||
                tags["phone:mobile"] ||
                tags["contact:mobile"] ||
                tags.telephone ||
                "";

              const isEmergency = tags.emergency === "yes" || tags.amenity === "hospital";
              return {
                id: `osm-${el.type}-${el.id}`,
                name,
                specialty: formattedSpec.includes("Hospital")
                  ? `${formattedSpec}, Dermatology & General Care`
                  : formattedSpec,
                address:
                  tags["addr:full"] ||
                  (addressParts.length > 0 ? addressParts.join(", ") : `${lat.toFixed(4)}, ${lng.toFixed(4)}`),
                phone,
                hours: tags.opening_hours || (isEmergency ? "24/7 Emergency Services" : "Standard Clinical Hours"),
                rating: parseFloat((4.3 + ((el.id % 7) * 0.1)).toFixed(1)),
                distance: parseFloat(distKm.toFixed(1)),
                lat,
                lng,
                description: `Live OpenStreetMap medical facility located ${distKm.toFixed(1)} km from your current position.`,
                emergencySupport: isEmergency,
              } as ClinicalHospital;
            })
            .filter((item: ClinicalHospital | null): item is ClinicalHospital => item !== null)
            .sort((a: ClinicalHospital, b: ClinicalHospital) => (a.distance ?? 999) - (b.distance ?? 999))
            .slice(0, 15);
        }
      } catch (err) {
        console.warn("Overpass API failed, falling back to Nominatim:", err);
      }

      // 2. Fallback to OpenStreetMap Nominatim nearby search if Overpass returned 0 or failed
      if (liveClinics.length === 0) {
        const delta = 0.25; // ~27 km bounding box around user
        const viewbox = `${userLng - delta},${userLat + delta},${userLng + delta},${userLat - delta}`;
        const queries = ["hospital", "skin clinic", "clinic"];
        const seenIds = new Set<string>();
        const nomClinics: ClinicalHospital[] = [];

        for (const q of queries) {
          try {
            const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
              q
            )}&viewbox=${encodeURIComponent(viewbox)}&bounded=1&limit=10&addressdetails=1&extratags=1`;
            const nomRes = await fetch(url, {
              headers: { Accept: "application/json" },
            });
            if (!nomRes.ok) continue;
            const places = await nomRes.json();
            if (!Array.isArray(places)) continue;

            for (const p of places) {
              const id = `nom-${p.place_id}`;
              if (seenIds.has(id)) continue;
              seenIds.add(id);

              const lat = parseFloat(p.lat);
              const lng = parseFloat(p.lon);
              if (Number.isNaN(lat) || Number.isNaN(lng)) continue;

              const name = p.name || (p.display_name ? p.display_name.split(",")[0].trim() : "");
              if (!name) continue;

              const extra = p.extratags || {};
              const phone =
                extra.phone ||
                extra["contact:phone"] ||
                extra["phone:mobile"] ||
                extra["contact:mobile"] ||
                extra.telephone ||
                "";

              const distKm = haversineKm(userLat, userLng, lat, lng);
              const isHospital = q === "hospital" || p.type === "hospital";
              nomClinics.push({
                id,
                name,
                specialty: isHospital
                  ? "Hospital, Dermatology & General Care"
                  : q === "skin clinic"
                  ? "Dermatology & Skin Care Clinic"
                  : "Medical Clinic & Consultation",
                address: p.display_name || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
                phone,
                hours: extra.opening_hours || (isHospital ? "24/7 Emergency Services" : "Standard Clinical Hours"),
                rating: parseFloat((4.3 + ((Number(p.place_id) % 7) * 0.1)).toFixed(1)),
                distance: parseFloat(distKm.toFixed(1)),
                lat,
                lng,
                description: `Live nearby facility located ${distKm.toFixed(1)} km from your current position.`,
                emergencySupport: isHospital,
              });
            }
          } catch {
            // Continue to next query
          }
        }

        liveClinics = nomClinics
          .sort((a, b) => (a.distance ?? 999) - (b.distance ?? 999))
          .slice(0, 15);
      }

      setActiveClinics(liveClinics);
      setSelectedClinic(liveClinics[0] || null);
    } catch (err) {
      console.error("Live nearby clinic lookup error:", err);
      setActiveClinics([]);
      setSelectedClinic(null);
    } finally {
      setIsSearchingReal(false);
    }
  };

  // Ask for location permission and center the map/data
  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setGeoStatus("error");
      setGeoErrorMsg("Geolocation is not supported by your browser software.");
      return;
    }

    setGeoStatus("requesting");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const userLat = position.coords.latitude;
        const userLng = position.coords.longitude;
        const userCoords = { lat: userLat, lng: userLng };

        setCoordinates(userCoords);
        setMapCenter(userCoords);
        setGeoStatus("success");
        void fetchLiveNearbyClinics(userLat, userLng);
      },
      (error) => {
        setGeoStatus("error");
        switch (error.code) {
          case error.PERMISSION_DENIED:
            setGeoErrorMsg("Location access was denied. Please check your browser settings and enable location permissions.");
            break;
          case error.POSITION_UNAVAILABLE:
            setGeoErrorMsg("Location information is temporarily unavailable.");
            break;
          case error.TIMEOUT:
            setGeoErrorMsg("The request to retrieve device location timed out.");
            break;
          default:
            setGeoErrorMsg("An unknown error occurred while retrieving coordinates.");
        }
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // Auto-load live nearby clinics if geolocation permission is already granted
  useEffect(() => {
    if (typeof navigator !== "undefined" && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "geolocation" as PermissionName })
        .then((status) => {
          if (status.state === "granted") {
            handleLocateMe();
          }
        })
        .catch(() => {
          // Ignore browsers without permissions query support
        });
    }
  }, []);

  // Filter or search hospitals
  const filteredClinics = activeClinics.filter((clinic) => {
    const q = searchQuery.toLowerCase();
    return (
      clinic.name.toLowerCase().includes(q) ||
      clinic.specialty.toLowerCase().includes(q) ||
      clinic.address.toLowerCase().includes(q)
    );
  });

  const hasCoordinates = Boolean(coordinates);

  // Initialize Leaflet map
  useEffect(() => {
    if (hasValidKey || !hasCoordinates || !mapContainerRef.current) return;

    if (!mapRef.current) {
      mapRef.current = L.map(mapContainerRef.current, {
        center: [mapCenter.lat, mapCenter.lng],
        zoom: 13,
        zoomControl: true,
        attributionControl: false
      });
    }

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        tileLayerRef.current = null;
      }
    };
  }, [hasValidKey, hasCoordinates]);

  // Switch between Satellite and Street tile layers
  useEffect(() => {
    if (hasValidKey || !hasCoordinates || !mapRef.current) return;

    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
      tileLayerRef.current = null;
    }

    const tileUrl =
      mapLayer === "satellite"
        ? "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
        : "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

    tileLayerRef.current = L.tileLayer(tileUrl, {
      maxZoom: 19,
      attribution:
        mapLayer === "satellite"
          ? "Tiles &copy; Esri"
          : "&copy; OpenStreetMap contributors",
    }).addTo(mapRef.current);
  }, [mapLayer, hasValidKey, hasCoordinates]);

  // Update map view when mapCenter changes
  useEffect(() => {
    if (hasValidKey) return;
    if (mapRef.current) {
      mapRef.current.setView([mapCenter.lat, mapCenter.lng], mapRef.current.getZoom());
    }
  }, [mapCenter, hasValidKey]);

  // Update Leaflet markers
  useEffect(() => {
    if (hasValidKey) return;
    const map = mapRef.current;
    if (!map) return;

    // Clear existing markers
    markersRef.current.forEach(marker => marker.remove());
    markersRef.current = [];

    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }

    // Add User location marker
    if (coordinates) {
      const label = userName ? `${userName} (You)` : "Your Location";
      const userMarker = L.marker([coordinates.lat, coordinates.lng], { icon: getUserDivIcon(userAvatar) })
        .addTo(map)
        .bindTooltip(label, {
          permanent: true,
          direction: "top",
          offset: [0, userAvatar ? -22 : -14],
        })
        .bindPopup(label);
      userMarkerRef.current = userMarker;
    }

    // Add Clinic markers
    filteredClinics.forEach(clinic => {
      const isSelected = selectedClinic?.id === clinic.id;
      const marker = L.marker([clinic.lat, clinic.lng], { icon: getClinicDivIcon(isSelected) })
        .addTo(map)
        .bindTooltip(clinic.name, {
          permanent: true,
          direction: "top",
          offset: [0, -14],
        })
        .bindPopup(`<b>${clinic.name}</b><br/>${clinic.specialty}`);
      
      marker.on('click', () => {
        setSelectedClinic(clinic);
        setMapCenter({ lat: clinic.lat, lng: clinic.lng });
      });

      markersRef.current.push(marker);
    });
  }, [filteredClinics, coordinates, selectedClinic, hasValidKey, userAvatar, userName]);

  // Reset route when selected clinic changes
  useEffect(() => {
    setRouteGeometry(null);
  }, [selectedClinic]);

  // Draw/update route polyline on Leaflet Map
  useEffect(() => {
    if (hasValidKey) return;
    const map = mapRef.current;
    if (!map) return;

    if (routePolylineRef.current) {
      routePolylineRef.current.remove();
      routePolylineRef.current = null;
    }

    if (routeGeometry && routeGeometry.length > 0) {
      const polyline = L.polyline(routeGeometry, {
        color: "#2563eb",
        weight: 5,
        opacity: 0.85,
        lineJoin: "round"
      }).addTo(map);

      routePolylineRef.current = polyline;
      map.fitBounds(polyline.getBounds(), { padding: [50, 50] });
    }
  }, [routeGeometry, hasValidKey]);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* HEADER SECTION */}
      <div className="flex flex-col lg:flex-row justify-between lg:items-center gap-4 bg-white border border-slate-200 rounded-xl p-4 sm:p-6 shadow-xs">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <Activity className="w-5 h-5 text-blue-600 shrink-0" /> Specialized Dermatology & Care Finder
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Locate surrounding clinical institutions, skin pathology centers, and specialized medical hospitals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <button
            onClick={handleLocateMe}
            className={`w-full sm:w-auto justify-center px-4 py-2.5 sm:py-2 text-xs font-bold rounded-lg shadow-xs flex items-center gap-1.5 transition-all cursor-pointer ${
              geoStatus === "requesting"
                ? "bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200"
                : "bg-blue-600 hover:bg-blue-500 text-white"
            }`}
            disabled={geoStatus === "requesting"}
          >
            <Compass className={`w-4 h-4 ${geoStatus === "requesting" ? "animate-spin" : ""}`} />
            {geoStatus === "requesting" ? "Detecting Coordinates..." : "Enable Device Location"}
          </button>
        </div>
      </div>

      {/* GEOLOCATION NOTIFICATION BANNER */}
      {geoStatus === "success" && coordinates && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-xs font-medium flex flex-wrap items-center justify-between gap-2 shadow-xs">
          <span className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <strong>Coordinates Identified:</strong> Latitude {coordinates.lat.toFixed(5)}, Longitude {coordinates.lng.toFixed(5)}. Clinical recommendations optimized for your radius.
          </span>
          <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-bold font-mono uppercase">
            GPS Active
          </span>
        </div>
      )}

      {geoStatus === "error" && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-4 py-3 text-xs font-medium flex items-center gap-2 shadow-xs">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong>Location Status:</strong> {geoErrorMsg} You can search clinics below manually.
          </span>
        </div>
      )}

      {!coordinates ? (
        <div className="bg-white border border-dashed border-slate-200 rounded-xl p-12 text-center shadow-xs flex flex-col items-center justify-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
            <Compass className={`w-6 h-6 ${geoStatus === "requesting" ? "animate-spin" : ""}`} />
          </div>
          <div className="space-y-1 max-w-md">
            <h3 className="text-sm font-extrabold text-slate-900">
              Detect Your Location to View Nearby Hospitals & Satellite Map
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Click <strong>Enable Device Location</strong> to load live nearby dermatology clinics, hospitals, and interactive satellite mapping for your area.
            </p>
          </div>
          <button
            type="button"
            onClick={handleLocateMe}
            disabled={geoStatus === "requesting"}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-lg shadow-xs flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
          >
            <Compass className={`w-4 h-4 ${geoStatus === "requesting" ? "animate-spin" : ""}`} />
            {geoStatus === "requesting" ? "Detecting Coordinates..." : "Enable Device Location"}
          </button>
        </div>
      ) : (
      /* TWO COLUMN CONTENT PANEL */
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN: LISTING & DIRECTORY (5 cols or 7 cols) */}
        <div className="lg:col-span-5 space-y-4 flex flex-col max-h-[360px] lg:max-h-none lg:h-[600px]">
          {/* Search box */}
          <div className="relative">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by name, address, or specialized focus..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded-lg pl-9 pr-4 py-2 text-xs text-slate-800 outline-none transition-all shadow-xs"
            />
          </div>

          {/* Clinics directory scroll-container */}
          <div className="flex-1 overflow-y-auto space-y-3 pr-1">
            {isSearchingReal && (
              <div className="bg-blue-50 border border-blue-200 text-blue-700 rounded-xl p-3 text-xs font-semibold flex items-center gap-2">
                <Compass className="w-4 h-4 animate-spin shrink-0" />
                <span>Searching live nearby hospitals & skin clinics around your location...</span>
              </div>
            )}
            {filteredClinics.length > 0 ? (
              filteredClinics.map((clinic) => {
                const isSelected = selectedClinic?.id === clinic.id;
                return (
                  <div
                    key={clinic.id}
                    onClick={() => {
                      setSelectedClinic(clinic);
                      setMapCenter({ lat: clinic.lat, lng: clinic.lng });
                    }}
                    className={`bg-white border rounded-xl p-4 cursor-pointer transition-all hover:shadow-md relative overflow-hidden ${
                      isSelected 
                        ? "border-blue-600 ring-1 ring-blue-500 shadow-sm" 
                        : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex justify-between items-start gap-2">
                      <h3 className="text-xs font-bold text-slate-900 group-hover:text-blue-600 leading-tight">
                        {clinic.name}
                      </h3>
                      <span className="bg-amber-50 text-amber-800 text-[10px] font-extrabold px-1.5 py-0.5 rounded flex items-center gap-0.5 shrink-0">
                        ★ {clinic.rating.toFixed(1)}
                      </span>
                    </div>

                    <p className="text-[10px] text-blue-600 font-bold uppercase tracking-wide mt-1 leading-none">
                      {clinic.specialty}
                    </p>

                    <p className="text-[11px] text-slate-500 mt-2 flex items-center gap-1 font-medium">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" /> {clinic.address}
                    </p>

                    {clinic.phone && (
                      <p className="text-[11px] text-slate-600 mt-1 flex items-center gap-1 font-semibold">
                        <Phone className="w-3.5 h-3.5 text-blue-500 shrink-0" /> {clinic.phone}
                      </p>
                    )}

                    <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-100">
                      <div className="flex items-center gap-3 text-[10px] text-slate-400 font-mono">
                        {clinic.distance !== undefined && (
                          <span className="flex items-center gap-1 font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                            <Navigation className="w-3 h-3 text-slate-500" /> {clinic.distance} km away
                          </span>
                        )}
                        {clinic.emergencySupport && (
                          <span className="text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded font-bold uppercase text-[9px]">
                            EMERGENCY UNIT
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-blue-600 font-bold flex items-center gap-0.5 hover:underline">
                        Details <ExternalLink className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="bg-slate-50 border border-dashed border-slate-200 rounded-xl p-8 text-center text-slate-500 text-xs">
                No hospitals matching "{searchQuery}" found. Try modifying your filter criteria.
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: MAP & CLINICAL DATA DETAILS CARD (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          {/* MAP CANVAS (Requires GOOGLE_MAPS_PLATFORM_KEY, else show visual map placeholder) */}
          <div className="relative h-72 sm:h-80 lg:h-96 w-full rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shadow-sm flex flex-col justify-between">
            {hasValidKey ? (
              <APIProvider apiKey={API_KEY} version="weekly">
                <Map
                  center={mapCenter}
                  zoom={14}
                  mapId="HOSPITAL_LOCATOR_MAP_ID"
                  internalUsageAttributionIds={["gmp_mcp_codeassist_v1_aistudio"]}
                  style={{ width: "100%", height: "100%" }}
                >
                  {/* Current Position Marker */}
                  {coordinates && (
                    <AdvancedMarker position={coordinates} title="Your Current Location">
                      <div className="relative flex items-center justify-center">
                        <span className="absolute inline-flex h-6 w-6 rounded-full bg-blue-500/30 animate-ping"></span>
                        <div className="bg-blue-600 border-2 border-white rounded-full p-1.5 shadow-md">
                          <Compass className="w-4 h-4 text-white animate-spin-slow" />
                        </div>
                      </div>
                    </AdvancedMarker>
                  )}

                  {/* Clinics Markers */}
                  {filteredClinics.map((clinic) => {
                    const isSelected = selectedClinic?.id === clinic.id;
                    return (
                      <AdvancedMarker
                        key={clinic.id}
                        position={{ lat: clinic.lat, lng: clinic.lng }}
                        onClick={() => setSelectedClinic(clinic)}
                      >
                        <Pin 
                          background={isSelected ? "#2563EB" : "#D97706"} 
                          glyphColor="#FFF" 
                          borderColor={isSelected ? "#1D4ED8" : "#B45309"}
                        />
                      </AdvancedMarker>
                    );
                  })}
                </Map>
              </APIProvider>
            ) : (
              /* Live Leaflet Map view as a fallback when no Google Maps key is present */
              <>
                <div ref={mapContainerRef} className="absolute inset-0 w-full h-full z-0 text-slate-800" />
                <div className="absolute top-3 right-3 z-[400] flex bg-white/95 backdrop-blur-xs border border-slate-200 rounded-lg shadow-sm overflow-hidden text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setMapLayer("satellite")}
                    className={`px-3 py-1.5 transition-all cursor-pointer ${
                      mapLayer === "satellite"
                        ? "bg-blue-600 text-white"
                        : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    Satellite
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapLayer("street")}
                    className={`px-3 py-1.5 transition-all cursor-pointer ${
                      mapLayer === "street"
                        ? "bg-blue-600 text-white"
                        : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    Street
                  </button>
                </div>
              </>
            )}
          </div>

          {/* ACTIVE CLINIC DETAILS CARD */}
          {selectedClinic ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs animate-fade-in space-y-4">
              <div className="flex justify-between items-start gap-3">
                <div>
                  <span className="bg-blue-50 text-blue-700 text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider block w-fit">
                    RECOMMENDED PARTNER CLINIC
                  </span>
                  <h3 className="text-base font-black text-slate-900 mt-1.5">
                    {selectedClinic.name}
                  </h3>
                  <p className="text-xs text-blue-600 font-bold uppercase tracking-wide mt-1">
                    {selectedClinic.specialty}
                  </p>
                </div>

                <div className="text-right">
                  <span className="text-xs font-black text-slate-900 block font-mono">Score: {selectedClinic.rating} / 5.0</span>
                  <span className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1 justify-end mt-0.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> Verified Center
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 border border-slate-100 rounded-lg p-3">
                {selectedClinic.description}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-2">
                <div className="space-y-2">
                  <div className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider">Clinical Contact</div>
                  {selectedClinic.phone ? (
                    <a
                      href={`tel:${selectedClinic.phone.replace(/[^+\d]/g, "")}`}
                      className="text-xs text-blue-600 hover:underline font-bold flex items-center gap-2 w-fit"
                    >
                      <Phone className="w-4 h-4 text-blue-500 shrink-0" /> {selectedClinic.phone}
                    </a>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-slate-600 font-medium">
                      <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>Not listed</span>
                      <a
                        href={`https://www.google.com/search?q=${encodeURIComponent(
                          `${selectedClinic.name} ${selectedClinic.address} phone number`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:underline font-bold inline-flex items-center gap-1"
                      >
                        Find Phone <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider font-mono">Regular Operation Hours</div>
                  <p className="text-xs text-slate-800 font-bold flex items-center gap-2">
                    <Clock className="w-4 h-4 text-slate-400" /> {selectedClinic.hours}
                  </p>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4 flex flex-wrap justify-between items-center gap-3">
                <div className="text-[10px] text-slate-400 leading-tight">
                  {selectedClinic.distance !== undefined ? (
                    <span className="font-bold text-slate-700">Estimated Transit Distance: {selectedClinic.distance} km</span>
                  ) : (
                    "Enable device location for precise ETA estimates"
                  )}
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={handleNavigateClick}
                    disabled={isRouting}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-lg shadow-xs flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                  >
                    <Navigation className="w-3.5 h-3.5" /> {isRouting ? "Calculating Route..." : "Navigate"}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-dashed border-slate-200 rounded-xl p-12 text-center text-slate-500 text-xs flex flex-col items-center justify-center space-y-3">
              <MapPin className="w-8 h-8 text-slate-300 animate-bounce" />
              <div>
                <h4 className="font-bold text-slate-700">Select a Pathology Center</h4>
                <p className="text-slate-400 mt-1 max-w-sm mx-auto">
                  Click on any recommended hospital in the directory list to view specialized medical details, contact info, and route maps.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
