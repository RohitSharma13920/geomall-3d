let map;
let mapInitialized = false;
let cityPlaces = [];
let activeMarkers = [];
let userMarker = null;
let shoppingCart = [];
let activePlace = null;
let riderMarker = null;
let riderAnimationId = null;

// Default starting center (New Delhi Connaught Place) — user can search ANY city worldwide
let currentOriginCoords = [77.2167, 28.6315];

async function init3DCityMap() {
  if (mapInitialized) return;
  mapInitialized = true;

  map = new maplibregl.Map({
    container: "real-3d-map",
    style: "https://tiles.openfreemap.org/styles/liberty",
    center: currentOriginCoords,
    zoom: 13.8,
    pitch: 58,
    bearing: -18,
    antialias: true
  });

  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");

  map.on("load", async () => {
    add3DBuildingsLayer();
    updateUserOriginPin(currentOriginCoords, "New Delhi Center");
    initRouteLayer();
    await fetchRealPlacesAround(currentOriginCoords[1], currentOriginCoords[0], "New Delhi");
  });
}

function add3DBuildingsLayer() {
  const layers = map.getStyle().layers;
  let labelLayerId;
  for (let i = 0; i < layers.length; i++) {
    if (layers[i].type === "symbol" && layers[i].layout && layers[i].layout["text-field"]) {
      labelLayerId = layers[i].id;
      break;
    }
  }

  if (!map.getLayer("3d-buildings") && map.getSource("openmaptiles")) {
    map.addLayer(
      {
        id: "3d-buildings",
        source: "openmaptiles",
        "source-layer": "building",
        type: "fill-extrusion",
        minzoom: 13,
        paint: {
          "fill-extrusion-color": "#1e293b",
          "fill-extrusion-height": ["coalesce", ["get", "render_height"], 15],
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
          "fill-extrusion-opacity": 0.85
        }
      },
      labelLayerId
    );
  }
}

function updateUserOriginPin(coords, labelText = "Your Drop Location") {
  currentOriginCoords = coords;
  if (userMarker) userMarker.remove();

  const el = document.createElement("div");
  el.className = "user-gps-marker";
  el.title = labelText;

  userMarker = new maplibregl.Marker({ element: el })
    .setLngLat(coords)
    .setPopup(new maplibregl.Popup({ offset: 16 }).setHTML(`<strong>📍 ${labelText}</strong><br/>Delivery Drop Point`))
    .addTo(map);
}

function initRouteLayer() {
  map.addSource("nav-route", {
    type: "geojson",
    data: { type: "Feature", geometry: { type: "LineString", coordinates: [] } }
  });

  map.addLayer({
    id: "nav-route-glow",
    type: "line",
    source: "nav-route",
    layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": "#38bdf8", "line-width": 10, "line-opacity": 0.28 }
  });

  map.addLayer({
    id: "nav-route-line",
    type: "line",
    source: "nav-route",
    layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": "#0284c7", "line-width": 5 }
  });
}

// Search ANY city or location globally via Nominatim OpenStreetMap
async function searchGlobalCity(event) {
  if (event) event.preventDefault();
  const query = document.getElementById("hub-search").value.trim();
  if (!query) return;
  await jumpToCity(query);
}

async function jumpToCity(cityQuery) {
  const listEl = document.getElementById("places-list");
  listEl.innerHTML = `<div class="place-meta">Searching "${cityQuery}" on live map...</div>`;

  try {
    const geoRes = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(cityQuery)}&limit=1`
    );
    const geoData = await geoRes.json();

    if (!geoData || geoData.length === 0) {
      listEl.innerHTML = `<div class="place-meta" style="color:#fca5a5;">"${cityQuery}" nahi mila. Koi doosra shehar ya area likhein.</div>`;
      return;
    }

    const place = geoData[0];
    const lat = parseFloat(place.lat);
    const lng = parseFloat(place.lon);
    const shortName = place.display_name.split(",")[0];

    document.getElementById("current-city-badge").textContent = `${shortName} • Live`;
    closeHubDrawer();
    map.getSource("nav-route").setData({ type: "Feature", geometry: { type: "LineString", coordinates: [] } });

    map.flyTo({
      center: [lng, lat],
      zoom: 14.0,
      pitch: 58,
      bearing: -15,
      speed: 1.2
    });

    updateUserOriginPin([lng, lat], `${shortName} Drop Point`);
    await fetchRealPlacesAround(lat, lng, shortName);
  } catch (err) {
    listEl.innerHTML = `<div class="place-meta" style="color:#fca5a5;">Location search mein network error aaya.</div>`;
  }
}

// Fetch REAL Malls & Restaurants around any chosen coordinates via Overpass OpenStreetMap API
async function fetchRealPlacesAround(lat, lng, cityName) {
  const listEl = document.getElementById("places-list");
  listEl.innerHTML = `<div class="place-meta">Fetching real malls & restaurants in ${cityName}...</div>`;

  const overpassQuery = `
    [out:json][timeout:12];
    (
      node["shop"="mall"](around:4500,${lat},${lng});
      way["shop"="mall"](around:4500,${lat},${lng});
      node["amenity"="restaurant"](around:2500,${lat},${lng});
    );
    out center 14;
  `;

  try {
    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      body: overpassQuery
    });
    const data = await res.json();

    const parsed = [];
    const seenNames = new Set();

    (data.elements || []).forEach((el, idx) => {
      const tags = el.tags || {};
      const name = tags.name;
      if (!name || seenNames.has(name.toLowerCase())) return;
      seenNames.add(name.toLowerCase());

      const pLat = el.lat || (el.center && el.center.lat);
      const pLng = el.lon || (el.center && el.center.lon);
      if (!pLat || !pLng) return;

      const isMall = tags.shop === "mall";
      parsed.push({
        id: `osm-${el.id || idx}`,
        name,
        category: isMall ? "mall" : "restaurant",
        description: isMall
          ? `${cityName} Shopping Complex & Retail Stores`
          : `${tags.cuisine ? tags.cuisine.replace(/;/g, ", ") : cityName + " Dining & Kitchen"}`,
        lng: pLng,
        lat: pLat,
        distance_km: calcDistanceKm(lat, lng, pLat, pLng),
        delivery_mins: isMall ? 28 : 20,
        products: generateCatalogForHub(isMall, name)
      });
    });

    cityPlaces = parsed.slice(0, 12);

    if (cityPlaces.length === 0) {
      listEl.innerHTML = `<div class="place-meta">Is area mein koi public mall/restaurant tag nahi mila. Upar "+ Add Custom Hub" se apna hub add karein!</div>`;
    } else {
      renderSidebarList(cityPlaces);
    }
    renderMapMarkers();
  } catch (err) {
    listEl.innerHTML = `<div class="place-meta" style="color:#fca5a5;">Live places API busy hai. Dobara try karein ya "+ Add Custom Hub" use karein.</div>`;
  }
}

function generateCatalogForHub(isMall, hubName) {
  if (isMall) {
    return [
      { id: `${hubName}-1`, name: "Wireless ANC Headphones", price: 2499, category_tag: "Electronics" },
      { id: `${hubName}-2`, name: "Smart Fitness Watch Pro", price: 1899, category_tag: "Gadgets" },
      { id: `${hubName}-3`, name: "Urban Streetwear Sneakers", price: 2199, category_tag: "Footwear" }
    ];
  }
  return [
    { id: `${hubName}-1`, name: "Special Rajma Chawal Bowl", price: 180, category_tag: "North Indian" },
    { id: `${hubName}-2`, name: "Paneer Tikka & Naan Platter", price: 320, category_tag: "Main Course" },
    { id: `${hubName}-3`, name: "Wood-Fired Farmhouse Pizza", price: 399, category_tag: "Bistro Special" }
  ];
}

function calcDistanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return (R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1);
}

function renderSidebarList(placesToRender) {
  const listEl = document.getElementById("places-list");
  listEl.innerHTML = "";

  placesToRender.forEach((place) => {
    const card = document.createElement("div");
    card.className = "place-card";
    card.id = `place-card-${place.id}`;
    card.innerHTML = `
      <div class="place-card-top">
        <span class="place-name">${place.name}</span>
        <span class="hub-badge ${place.category}">${place.category}</span>
      </div>
      <div class="place-meta">${place.distance_km} km • ~${place.delivery_mins} mins • ${place.products.length} items</div>
    `;
    card.addEventListener("click", () => selectHubAndRoute(place));
    listEl.appendChild(card);
  });
}

function renderMapMarkers() {
  activeMarkers.forEach((m) => m.remove());
  activeMarkers = [];

  cityPlaces.forEach((place) => {
    const wrapper = document.createElement("div");
    wrapper.className = "map-hub-marker";
    wrapper.innerHTML = `
      <div class="marker-pill ${place.category}">${place.category === "mall" ? "🏬" : "🍽️"} ${place.name}</div>
      <div class="marker-pin-dot ${place.category}"></div>
    `;
    wrapper.addEventListener("click", () => selectHubAndRoute(place));

    const marker = new maplibregl.Marker({ element: wrapper, anchor: "bottom" })
      .setLngLat([place.lng, place.lat])
      .addTo(map);
    activeMarkers.push(marker);
  });
}

async function drawRealRoadRoute(startLngLat, endLngLat) {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${startLngLat[0]},${startLngLat[1]};${endLngLat[0]},${endLngLat[1]}?overview=full&geometries=geojson`;
    const res = await fetch(url);
    const json = await res.json();

    if (json.routes && json.routes.length > 0) {
      const route = json.routes[0];
      map.getSource("nav-route").setData({ type: "Feature", geometry: route.geometry });
      return {
        coords: route.geometry.coordinates,
        distKm: (route.distance / 1000).toFixed(1),
        mins: Math.max(8, Math.round(route.duration / 60) + 10)
      };
    }
  } catch (_) {}

  const fallbackCoords = [startLngLat, endLngLat];
  map.getSource("nav-route").setData({
    type: "Feature",
    geometry: { type: "LineString", coordinates: fallbackCoords }
  });
  return { coords: fallbackCoords, distKm: activePlace?.distance_km || 1.5, mins: activePlace?.delivery_mins || 20 };
}

async function selectHubAndRoute(place) {
  activePlace = place;
  document.getElementById("cart-drawer").classList.add("hidden");

  document.querySelectorAll(".place-card").forEach((c) => c.classList.remove("active"));
  const card = document.getElementById(`place-card-${place.id}`);
  if (card) card.classList.add("active");

  map.flyTo({
    center: [place.lng, place.lat],
    zoom: 15.3,
    pitch: 64,
    bearing: 22,
    speed: 1.1
  });

  const routeInfo = await drawRealRoadRoute(currentOriginCoords, [place.lng, place.lat]);
  place._routeCoords = routeInfo.coords;

  const drawer = document.getElementById("hub-drawer");
  const badge = document.getElementById("drawer-badge");
  badge.textContent = place.category.toUpperCase();
  badge.className = `hub-badge ${place.category}`;

  document.getElementById("drawer-title").textContent = place.name;
  document.getElementById("drawer-meta").textContent = `${routeInfo.distKm} km via road • ~${routeInfo.mins} mins delivery`;
  document.getElementById("drawer-desc").textContent = place.description || "";

  const prodContainer = document.getElementById("drawer-products");
  prodContainer.innerHTML = "";
  place.products.forEach((item) => {
    const row = document.createElement("div");
    row.className = "product-row";
    row.innerHTML = `
      <div class="product-info">
        <h4>${item.name}</h4>
        <span>${item.category_tag}</span>
      </div>
      <div class="product-actions">
        <span class="product-price">₹${item.price}</span>
        <button class="btn-add-item" onclick='addToCart(${JSON.stringify(item)}, ${JSON.stringify(place.name)})'>+ Add</button>
      </div>
    `;
    prodContainer.appendChild(row);
  });

  drawer.classList.remove("hidden");
}

function closeHubDrawer() {
  document.getElementById("hub-drawer").classList.add("hidden");
}

// Use browser's real GPS coordinates
function useMyRealGPS() {
  if (!navigator.geolocation) {
    alert("Browser mein GPS support available nahi hai.");
    return;
  }
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      document.getElementById("current-city-badge").textContent = "Live GPS Location";
      map.flyTo({ center: [lng, lat], zoom: 14.2, pitch: 58 });
      updateUserOriginPin([lng, lat], "Your Live GPS");
      await fetchRealPlacesAround(lat, lng, "Your Area");
    },
    () => {
      alert("Location permission allow karein ya search box mein apna shehar type karein.");
    }
  );
}

// Add Custom Hub directly on the map
function openAddHubModal() {
  document.getElementById("add-hub-modal").classList.remove("hidden");
}

function closeAddHubModal() {
  document.getElementById("add-hub-modal").classList.add("hidden");
}

function saveCustomHub(event) {
  event.preventDefault();
  const center = map.getCenter();
  const name = document.getElementById("custom-hub-name").value.trim();
  const category = document.getElementById("custom-hub-type").value.trim().toLowerCase() === "restaurant" ? "restaurant" : "mall";
  const itemName = document.getElementById("custom-item-name").value.trim();
  const itemPrice = parseFloat(document.getElementById("custom-item-price").value) || 299;

  const newHub = {
    id: `custom-${Date.now()}`,
    name,
    category,
    description: "User-Added Custom 3D Hub",
    lng: center.lng,
    lat: center.lat,
    distance_km: calcDistanceKm(currentOriginCoords[1], currentOriginCoords[0], center.lat, center.lng),
    delivery_mins: 20,
    products: [{ id: `prod-${Date.now()}`, name: itemName, price: itemPrice, category_tag: "Featured" }]
  };

  cityPlaces.unshift(newHub);
  renderSidebarList(cityPlaces);
  renderMapMarkers();
  closeAddHubModal();
  selectHubAndRoute(newHub);
}

// Shopping Cart & Live Delivery Simulation
function addToCart(product, hubName) {
  const existing = shoppingCart.find((i) => i.id === product.id);
  if (existing) {
    existing.qty += 1;
  } else {
    shoppingCart.push({ ...product, qty: 1, hubName });
  }
  updateCartUI();
}

function updateCartUI() {
  const totalCount = shoppingCart.reduce((sum, i) => sum + i.qty, 0);
  document.getElementById("cart-count").textContent = totalCount;

  const listEl = document.getElementById("cart-items-list");
  listEl.innerHTML = "";
  let totalAmount = 0;

  if (shoppingCart.length === 0) {
    listEl.innerHTML = `<div class="place-meta">Aapka cart abhi khali hai. Kisi mall ya restaurant se item add karein.</div>`;
  } else {
    shoppingCart.forEach((item, idx) => {
      totalAmount += item.price * item.qty;
      const row = document.createElement("div");
      row.className = "product-row";
      row.innerHTML = `
        <div class="product-info">
          <h4>${item.name} × ${item.qty}</h4>
          <span>From ${item.hubName}</span>
        </div>
        <div class="product-actions">
          <span class="product-price">₹${item.price * item.qty}</span>
          <button class="btn-close-drawer" onclick="removeFromCart(${idx})">✕</button>
        </div>
      `;
      listEl.appendChild(row);
    });
  }

  document.getElementById("cart-total-amount").textContent = `₹${totalAmount}`;
}

function removeFromCart(index) {
  shoppingCart.splice(index, 1);
  updateCartUI();
}

function toggleCartDrawer() {
  document.getElementById("hub-drawer").classList.add("hidden");
  updateCartUI();
  document.getElementById("cart-drawer").classList.toggle("hidden");
}

async function placeLiveOrder() {
  if (shoppingCart.length === 0) return;

  const sourceHub = activePlace || cityPlaces[0];
  const routeCoords =
    sourceHub._routeCoords && sourceHub._routeCoords.length > 1
      ? [...sourceHub._routeCoords].reverse()
      : [[sourceHub.lng, sourceHub.lat], currentOriginCoords];

  shoppingCart = [];
  updateCartUI();
  document.getElementById("cart-drawer").classList.add("hidden");

  const banner = document.getElementById("delivery-banner");
  const titleEl = document.getElementById("delivery-status-title");
  const subEl = document.getElementById("delivery-status-sub");
  banner.classList.remove("hidden");
  titleEl.textContent = `Order Confirmed from ${sourceHub.name}!`;
  subEl.textContent = "Delivery rider is moving on live 3D road route...";

  map.flyTo({
    center: currentOriginCoords,
    zoom: 14.0,
    pitch: 55,
    bearing: -15
  });

  if (riderMarker) riderMarker.remove();
  if (riderAnimationId) cancelAnimationFrame(riderAnimationId);

  const riderEl = document.createElement("div");
  riderEl.className = "rider-gps-marker";
  riderEl.textContent = "🛵";
  riderMarker = new maplibregl.Marker({ element: riderEl }).setLngLat(routeCoords[0]).addTo(map);

  let step = 0;
  const totalSteps = routeCoords.length;

  function animateRider() {
    if (step < totalSteps) {
      riderMarker.setLngLat(routeCoords[step]);
      step += 1;
      setTimeout(() => {
        riderAnimationId = requestAnimationFrame(animateRider);
      }, 130);
    } else {
      titleEl.textContent = "🎉 Order Delivered to Your Location!";
      subEl.textContent = "Thank you for shopping on GeoMall 3D";
    }
  }

  animateRider();
}