const mapsKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim();
const start = {lat: 14.33, lng: 120.95};
let mapsRequest;

export function deliveryPin(value) {
  const pair = String(value ?? '').trim().match(/^([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)$/);
  if (!pair) return null;
  const [lat, lng] = pair.slice(1).map(Number);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return {lat, lng};
}

export function googleMapsLink({lat, lng}) {
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(lat + ',' + lng);
}

function loadMaps() {
  if (!mapsKey) return null;
  if (mapsRequest) return mapsRequest;
  mapsRequest = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const timeout = setTimeout(() => fail(), 12000);
    const fail = () => {
      clearTimeout(timeout);
      reject(new Error('Google Maps could not load.'));
    };
    window.nursyncDeliveryMapsReady = () => {
      clearTimeout(timeout);
      resolve(window.google.maps);
    };
    window.gm_authFailure = fail;
    script.async = true;
    script.src = 'https://maps.googleapis.com/maps/api/js?' + new URLSearchParams({
      key: mapsKey, loading: 'async', libraries: 'marker', callback: 'nursyncDeliveryMapsReady', v: 'weekly',
    });
    script.onerror = fail;
    document.head.append(script);
  });
  return mapsRequest;
}

export async function mountDeliveryMap(form) {
  const host = form.querySelector('[data-delivery-map]');
  const status = form.querySelector('[data-map-status]');
  if (host.dataset.loaded) return;
  const request = loadMaps();
  if (!request) return;
  host.dataset.loaded = 'true';
  host.hidden = false;
  status.textContent = 'Loading Google Maps…';
  try {
    const maps = await request;
    if (!host.isConnected) return;
    const field = form.elements.pin;
    const center = deliveryPin(field.value);
    const map = new maps.Map(host, {center: center ?? start, zoom: center ? 17 : 12, streetViewControl: false,
      mapTypeControl: false, mapId: import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID'});
    const marker = new maps.marker.AdvancedMarkerElement({title: 'Delivery pin'});
    function place(position) {
      marker.position = position;
      marker.map = map;
    }
    if (center) place(center);
    map.addListener('click', (event) => {
      if (!event.latLng) return;
      const position = event.latLng.toJSON();
      place(position);
      field.value = position.lat.toFixed(6) + ', ' + position.lng.toFixed(6);
      field.dispatchEvent(new Event('input', {bubbles: true}));
    });
    function syncPin() {
      const pin = deliveryPin(field.value);
      if (!pin) { marker.map = null; return; }
      const current = marker.position;
      if (marker.map && current && Math.abs(current.lat - pin.lat) < .000001 && Math.abs(current.lng - pin.lng) < .000001) return;
      place(pin);
      map.panTo(pin);
    }
    field.addEventListener('input', syncPin);
    status.textContent = 'Zoom in and tap the delivery point, or enter its coordinates below.';
  } catch {
    host.hidden = true;
    status.textContent = 'The embedded map could not load. Open Google Maps and paste the pin coordinates below.';
  }
}
