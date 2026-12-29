import React, { useEffect, useRef } from "react";
import L from "leaflet";

// Full geographic bounds covering all districts of Andhra Pradesh & Telangana
// (Chittoor/Kuppam 12.60°N & Anantapur 76.75°E up to Adilabad 19.95°N & Srikakulam 84.80°E)
const AP_TS_STATE_BOUNDS = L.latLngBounds([12.6, 76.75], [19.95, 84.8]);
const AP_TS_CENTER = L.latLng(16.28, 80.78);

function clampLatLngToApTs(latlng) {
  const expanded = AP_TS_STATE_BOUNDS.pad(0.05);
  const sw = expanded.getSouthWest();
  const ne = expanded.getNorthEast();
  return {
    lat: Number(Math.min(ne.lat, Math.max(sw.lat, latlng.lat)).toFixed(4)),
    lng: Number(Math.min(ne.lng, Math.max(sw.lng, latlng.lng)).toFixed(4))
  };
}

/**
 * Direct Leaflet wrapper displaying Andhra Pradesh & Telangana daily-wage worksite pins
 * (or click-to-pin worksite selection for Employers) covering 100% of AP & TS without over-zooming out.
 */
export function WorksiteMap({
  jobs = [],
  selectedJobId = null,
  onSelectJob,
  pinMode = false,
  pinnedCoords = null,
  onPinLocation,
  center = [16.28, 80.78],
  zoom = 6.5
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const onPinRef = useRef(onPinLocation);
  const onSelectRef = useRef(onSelectJob);
  const pinModeRef = useRef(pinMode);

  onPinRef.current = onPinLocation;
  onSelectRef.current = onSelectJob;
  pinModeRef.current = pinMode;

  function syncRegionBounds(map) {
    const el = containerRef.current;
    if (!map || !el || el.clientWidth <= 0 || el.clientHeight <= 0) return;

    map.invalidateSize({ animate: false });

    const padPoint = el.clientWidth < 420 ? L.point(20, 20) : L.point(28, 28);
    // inside = false ensures the entire combined AP & TS bounding box fits inside the viewport at minZoom
    const fullRegionZoom = map.getBoundsZoom(AP_TS_STATE_BOUNDS, false, padPoint);
    const safeMinZoom =
      Number.isFinite(fullRegionZoom) && fullRegionZoom > 0 ? Math.max(fullRegionZoom, 5.2) : 6.0;

    map.setMinZoom(safeMinZoom);

    const centerPt = map.project(AP_TS_CENTER, safeMinZoom);
    const halfSize = map.getSize().divideBy(2);
    const minZoomViewBounds = L.latLngBounds(
      map.unproject(centerPt.subtract(halfSize), safeMinZoom),
      map.unproject(centerPt.add(halfSize), safeMinZoom)
    );
    const dynamicMaxBounds = minZoomViewBounds.pad(0.06).extend(AP_TS_STATE_BOUNDS.pad(0.12));
    map.setMaxBounds(dynamicMaxBounds);

    if (map.getZoom() < safeMinZoom) {
      map.setZoom(safeMinZoom, { animate: false });
    }
  }

  function fitApTsWorksites(map, currentJobs) {
    const el = containerRef.current;
    if (!map || !el || el.clientWidth <= 0 || el.clientHeight <= 0) return;

    syncRegionBounds(map);

    const allowedBounds = AP_TS_STATE_BOUNDS.pad(0.15);
    const validJobs = (currentJobs || []).filter(
      (j) =>
        Number.isFinite(Number(j.lat)) &&
        Number.isFinite(Number(j.lng)) &&
        allowedBounds.contains([Number(j.lat), Number(j.lng)])
    );

    const pad = el.clientWidth < 420 ? [20, 20] : [28, 28];

    if (validJobs.length === 0) {
      map.fitBounds(AP_TS_STATE_BOUNDS, { padding: pad, animate: false });
    } else if (validJobs.length === 1) {
      map.setView([Number(validJobs[0].lat), Number(validJobs[0].lng)], 11, {
        animate: false
      });
    } else {
      const jobBounds = L.latLngBounds(
        validJobs.map((j) => [Number(j.lat), Number(j.lng)])
      );
      const latSpan = Math.abs(jobBounds.getNorth() - jobBounds.getSouth());
      const lngSpan = Math.abs(jobBounds.getEast() - jobBounds.getWest());
      if (latSpan > 1.0 || lngSpan > 1.0) {
        // Multi-city view ("All AP & TS" or broad trade filter): frame all of Andhra Pradesh & Telangana
        map.fitBounds(AP_TS_STATE_BOUNDS, { padding: pad, animate: false });
      } else {
        // Single-city filter (e.g., Vijayawada or Hyderabad): zoom neatly into that city
        map.fitBounds(jobBounds, { padding: [36, 36], maxZoom: 12, animate: false });
      }
    }

    const minZ = map.getMinZoom();
    if (Number.isFinite(minZ) && map.getZoom() < minZ) {
      map.setZoom(minZ, { animate: false });
    }
  }

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center,
      zoom,
      zoomSnap: 0.1,
      zoomDelta: 0.5,
      maxZoom: 16,
      maxBoundsViscosity: 0.92,
      scrollWheelZoom: false,
      zoomControl: true,
      attributionControl: true
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap · AP & TS"
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = layerGroup;

    // Enable wheel zoom only after clicking/focusing the map, disable on mouseout so page scroll stays smooth
    const enableWheel = () => map.scrollWheelZoom.enable();
    const disableWheel = () => map.scrollWheelZoom.disable();

    map.on("focus", enableWheel);
    map.on("mouseout", disableWheel);
    map.on("click", (e) => {
      enableWheel();
      if (pinModeRef.current && onPinRef.current) {
        onPinRef.current(clampLatLngToApTs(e.latlng));
      }
    });

    syncRegionBounds(map);
    if (!pinModeRef.current) {
      fitApTsWorksites(map, jobs);
    }

    let observer = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => {
        syncRegionBounds(map);
      });
      observer.observe(el);
    }

    return () => {
      if (observer) observer.disconnect();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  // Re-fit full AP & TS or single-city cluster when job filters change in Worker browse mode
  const jobsKey = jobs.map((j) => `${j.id}:${j.lat}:${j.lng}`).join("|");
  useEffect(() => {
    const map = mapRef.current;
    if (!map || pinMode) return;
    fitApTsWorksites(map, jobs);
  }, [jobsKey, pinMode]);

  // Re-render markers when jobs, selection, or employer pinned coordinates change
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    jobs.forEach((job) => {
      if (!job.lat || !job.lng) return;
      const isSelected = job.id === selectedJobId;
      const icon = L.divIcon({
        className: "karmika-map-pin-wrapper",
        html: `<div class="karmika-map-pin ${
          isSelected ? "karmika-map-pin--selected" : "karmika-map-pin--default"
        }"><span>₹${job.dailyPay}/day</span></div>`,
        iconSize: [96, 30],
        iconAnchor: [48, 15]
      });

      const marker = L.marker([job.lat, job.lng], {
        icon,
        zIndexOffset: isSelected ? 1000 : 0
      });
      marker.on("click", () => onSelectRef.current?.(job));
      marker.bindTooltip(`${job.title} · ${job.city}`, { direction: "top", offset: [0, -10] });
      marker.addTo(layer);
    });

    if (pinMode && pinnedCoords?.lat && pinnedCoords?.lng) {
      const pinIcon = L.divIcon({
        className: "karmika-map-pin-wrapper",
        html: `<div class="karmika-map-pin karmika-map-pin--selected">New Worksite Pin</div>`,
        iconSize: [130, 32],
        iconAnchor: [65, 16]
      });
      L.marker([pinnedCoords.lat, pinnedCoords.lng], { icon: pinIcon }).addTo(layer);
    }
  }, [jobs, selectedJobId, pinMode, pinnedCoords]);

  // Pan cleanly if selected job is off-screen, or follow pinned coords in Employer pinMode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (pinMode && pinnedCoords?.lat && pinnedCoords?.lng) {
      map.panTo([pinnedCoords.lat, pinnedCoords.lng], { animate: true });
      return;
    }

    if (!pinMode && selectedJobId) {
      const selected = jobs.find((j) => j.id === selectedJobId);
      if (selected?.lat && selected?.lng) {
        const pt = L.latLng(Number(selected.lat), Number(selected.lng));
        if (!map.getBounds().pad(-0.08).contains(pt)) {
          map.panTo(pt, { animate: true });
        }
      }
    }
  }, [pinMode, pinnedCoords, selectedJobId, jobs]);

  function handleResetApTsView() {
    const map = mapRef.current;
    if (!map) return;
    syncRegionBounds(map);
    const el = containerRef.current;
    const pad = el && el.clientWidth < 420 ? [20, 20] : [28, 28];
    map.fitBounds(AP_TS_STATE_BOUNDS, { padding: pad, animate: true });
  }

  return (
    <div className="relative z-0 isolate w-full h-full min-h-[220px] rounded-2xl overflow-hidden border border-outline-variant/80 bg-surface-container-low">
      <div ref={containerRef} className="w-full h-full" />
      <button
        type="button"
        onClick={handleResetApTsView}
        className="absolute top-2.5 right-2.5 z-[400] px-2.5 py-1 rounded-full bg-surface-container-lowest/95 border border-outline-variant shadow-sm text-[11px] font-extrabold text-primary hover:bg-primary-fixed transition"
        title="Center map on Andhra Pradesh & Telangana"
      >
        AP &amp; TS
      </button>
    </div>
  );
}
