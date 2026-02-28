let mapLeft, mapRight;
let cityDataMap = {}; // Data_new.csv per city for map layers (pixel-level)
let tableData = [];   // Data.csv for ranking/charts
let compareDataMap = {}; // data_compare.csv per city for 2015 vs 2024 tables
let selectedCity = null;
let leftLayers = {};
let rightLayers = {};
let dataLoaded = false;

// Initialize maps
initMaps();

function initMaps() {
    mapLeft = L.map("mapLeft").setView([22.5, 78.5], 5);
    mapRight = L.map("mapRight").setView([22.5, 78.5], 5);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: "© OpenStreetMap"
    }).addTo(mapLeft);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: "© OpenStreetMap"
    }).addTo(mapRight);
    addLegend(mapLeft);
    addLegend(mapRight);
}

// -------------------- Load both CSVs --------------------
async function loadData() {
    // 1️⃣ Load table/chart CSV
    const tableResp = await fetch("Data.csv");
    const tableText = await tableResp.text();
    tableData = parseCSV(tableText);

    tableData.sort((a, b) => b.urban_score - a.urban_score);

    displayTable(tableData);
    renderCharts(tableData);
    populateCityDropdown(tableData);

    // 2️⃣ Load map CSV (pixel-level coordinates)
    const mapResp = await fetch("Data_new.csv");
    const mapText = await mapResp.text();
    const mapRaw = parseCSV(mapText);

    // Organize by city
    cityDataMap = {};
    mapRaw.forEach(d => {
        if (!cityDataMap[d.city]) cityDataMap[d.city] = [];
        cityDataMap[d.city].push(d);
    });

    // 3️⃣ Load compare CSV (city-level 2015 vs 2024)
    try {
        const compareResp = await fetch("data_compare.csv");
        const compareText = await compareResp.text();
        const compareRows = parseCSV(compareText);
        compareDataMap = {};
        compareRows.forEach(r => {
            const city = r.City || r.city;
            if (!city) return;
            compareDataMap[city] = {
                veg2015: r["2015_Vegetation_%"],
                water2015: r["2015_Water_%"],
                built2015: r["2015_BuiltUp_%"],
                veg2024: r["2024_Vegetation_%"],
                water2024: r["2024_Water_%"],
                built2024: r["2024_BuiltUp_%"]
            };
        });
    } catch (e) {
        compareDataMap = {};
    }

    dataLoaded = true;
    enableButtons();
}

// -------------------- CSV parser --------------------
function parseCSV(text) {
    const lines = text.trim().split("\n");
    let delimiter = lines[0].includes("\t") ? "\t" : ",";
    const headers = lines[0].split(delimiter).map(h => h.trim());
    const data = [];

    for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(delimiter);
        let obj = {};
        headers.forEach((h, idx) => {
            let val = cols[idx];
            obj[h] = isNaN(val) ? val : parseFloat(val);
        });
        data.push(obj);
    }
    return data;
}

// -------------------- Populate Table --------------------
function displayTable(data) {
    const tbody = document.getElementById("tableBody");
    tbody.innerHTML = "";
    data.forEach((city, index) => {
        tbody.innerHTML += `
            <tr>
                <td>${index+1}</td>
                <td>${city.city}</td>
                <td>${city.urban_score.toFixed(2)}</td>
                <td>${city.veg_2024.toFixed(2)}</td>
                <td>${city.built_2024.toFixed(2)}</td>
                <td>${city.water_2024.toFixed(2)}</td>
                <td>${city.veg_change.toFixed(2)}</td>
            </tr>
        `;
    });
}

// -------------------- Populate dropdown --------------------
function populateCityDropdown(data) {
    const select = document.getElementById("citySelect");
    select.innerHTML = `<option value="">Select a city</option>`;
    data.forEach(d => {
        const opt = document.createElement("option");
        opt.value = d.city;
        opt.textContent = d.city;
        select.appendChild(opt);
    });
}

// -------------------- Enable buttons --------------------
function enableButtons() {
    ["btnVeg","btnWater","btnBuilt","btnAll"].forEach(id => {
        document.getElementById(id).disabled = false;
    });
}

// -------------------- Map event --------------------
document.getElementById("citySelect").addEventListener("change", e => {
    selectedCity = e.target.value || null;
    clearMapLayers();
    if (selectedCity && cityDataMap[selectedCity]) {
        const firstPixel = cityDataMap[selectedCity][0];
        mapLeft.setView([firstPixel.latitude, firstPixel.longitude], 11);
        mapRight.setView([firstPixel.latitude, firstPixel.longitude], 11);
        updateCityStats(selectedCity);
    } else {
        mapLeft.setView([22.5, 78.5], 5);
        mapRight.setView([22.5, 78.5], 5);
        resetCityStats();
    }
});

// -------------------- Clear layers --------------------
function clearMapLayers() {
    Object.values(leftLayers).forEach(l => mapLeft.removeLayer(l));
    Object.values(rightLayers).forEach(l => mapRight.removeLayer(l));
    leftLayers = {};
    rightLayers = {};
}

// -------------------- Render category on both maps --------------------
function renderCategoryLayer(cat) {
    if (!selectedCity || !cityDataMap[selectedCity]) return;

    clearMapLayers();

    const colors = { veg: "#00c853", water: "#00b0ff", built: "#ffd600" };
    leftLayers[cat] = L.layerGroup();
    rightLayers[cat] = L.layerGroup();

    cityDataMap[selectedCity].forEach(p => {
        const veg2015 = p.veg_2015 ?? (p.veg_2019); // fallback if 2015 not present
        const built2015 = p.built_2015 ?? (p.built_2019);
        const water2015 = p.water_2015 ?? (100 - (veg2015 || 0) - (built2015 || 0));
        const veg2024 = p.veg_2024;
        const built2024 = p.built_2024;
        const water2024 = p.water_2024 ?? (100 - (veg2024 || 0) - (built2024 || 0));

        const valLeft = cat === "veg" ? veg2015 : cat === "water" ? water2015 : built2015;
        const valRight = cat === "veg" ? veg2024 : cat === "water" ? water2024 : built2024;

        const cLeft = L.circle([p.latitude, p.longitude], {
            radius: 100,
            color: colors[cat],
            fillColor: colors[cat],
            fillOpacity: 0.65,
            weight: 0.6
        }).bindPopup(`${cat.toUpperCase()} 2015: ${Number(valLeft||0).toFixed(2)}%`);
        cLeft.addTo(leftLayers[cat]);

        const cRight = L.circle([p.latitude, p.longitude], {
            radius: 100,
            color: colors[cat],
            fillColor: colors[cat],
            fillOpacity: 0.65,
            weight: 0.6
        }).bindPopup(`${cat.toUpperCase()} 2024: ${Number(valRight||0).toFixed(2)}%`);
        cRight.addTo(rightLayers[cat]);
    });

    leftLayers[cat].addTo(mapLeft);
    rightLayers[cat].addTo(mapRight);
}

// -------------------- View all layers --------------------
function viewAllLayers() {
    if (!selectedCity || !cityDataMap[selectedCity]) return;

    clearMapLayers();
    const pixels = cityDataMap[selectedCity];
    const colors = { veg: "#00c853", water: "#00b0ff", built: "#ffd600" };

    leftLayers.veg = L.layerGroup();
    leftLayers.water = L.layerGroup();
    leftLayers.built = L.layerGroup();
    rightLayers.veg = L.layerGroup();
    rightLayers.water = L.layerGroup();
    rightLayers.built = L.layerGroup();

    pixels.forEach(p => {
        const veg2015 = p.veg_2015 ?? (p.veg_2019);
        const built2015 = p.built_2015 ?? (p.built_2019);
        const water2015 = p.water_2015 ?? (100 - (veg2015 || 0) - (built2015 || 0));
        const veg2024 = p.veg_2024;
        const built2024 = p.built_2024;
        const water2024 = p.water_2024 ?? (100 - (veg2024 || 0) - (built2024 || 0));

        L.circle([p.latitude, p.longitude], {
            radius: 80, color: colors.veg, fillColor: colors.veg, fillOpacity: 0.5
        }).bindPopup(`Vegetation 2015: ${Number(veg2015||0).toFixed(2)}%`)
          .addTo(leftLayers.veg);
        L.circle([p.latitude, p.longitude], {
            radius: 80, color: colors.veg, fillColor: colors.veg, fillOpacity: 0.7
        }).bindPopup(`Vegetation 2024: ${Number(veg2024||0).toFixed(2)}%`)
          .addTo(rightLayers.veg);

        L.circle([p.latitude, p.longitude], {
            radius: 100, color: colors.built, fillColor: colors.built, fillOpacity: 0.5
        }).bindPopup(`Built-up 2015: ${Number(built2015||0).toFixed(2)}%`)
          .addTo(leftLayers.built);
        L.circle([p.latitude, p.longitude], {
            radius: 100, color: colors.built, fillColor: colors.built, fillOpacity: 0.7
        }).bindPopup(`Built-up 2024: ${Number(built2024||0).toFixed(2)}%`)
          .addTo(rightLayers.built);

        L.circle([p.latitude, p.longitude], {
            radius: 60, color: colors.water, fillColor: colors.water, fillOpacity: 0.5
        }).bindPopup(`Water 2015: ${Number(water2015||0).toFixed(2)}%`)
          .addTo(leftLayers.water);
        L.circle([p.latitude, p.longitude], {
            radius: 60, color: colors.water, fillColor: colors.water, fillOpacity: 0.7
        }).bindPopup(`Water 2024: ${Number(water2024||0).toFixed(2)}%`)
          .addTo(rightLayers.water);
    });

    leftLayers.veg.addTo(mapLeft);
    leftLayers.built.addTo(mapLeft);
    leftLayers.water.addTo(mapLeft);
    rightLayers.veg.addTo(mapRight);
    rightLayers.built.addTo(mapRight);
    rightLayers.water.addTo(mapRight);
}

// -------------------- Button listeners --------------------
document.getElementById("btnVeg").addEventListener("click", () => renderCategoryLayer("veg"));
document.getElementById("btnWater").addEventListener("click", () => renderCategoryLayer("water"));
document.getElementById("btnBuilt").addEventListener("click", () => renderCategoryLayer("built"));
document.getElementById("btnAll").addEventListener("click", () => viewAllLayers());

// -------------------- Legend --------------------
function addLegend(mapInstance) {
    const colors = { veg: "#00c853", water: "#00b0ff", built: "#ffd600" };
    const legend = L.control({ position: "bottomright" });
    legend.onAdd = function() {
        const div = L.DomUtil.create("div", "info legend");
        div.style.background = "#ffffffd9";
        div.style.padding = "8px";
        div.style.borderRadius = "8px";
        div.style.boxShadow = "0 1px 3px rgba(0,0,0,0.2)";
        div.innerHTML = `
            <div><span style="background:${colors.veg};width:14px;height:14px;display:inline-block;margin-right:6px;"></span>Vegetation</div>
            <div><span style="background:${colors.water};width:14px;height:14px;display:inline-block;margin-right:6px;"></span>Water</div>
            <div><span style="background:${colors.built};width:14px;height:14px;display:inline-block;margin-right:6px;"></span>Built-up</div>
        `;
        return div;
    };
    legend.addTo(mapInstance);
}

document.getElementById("btnVegTable").addEventListener("click", () => {
    if (!selectedCity) return;
    const row = compareDataMap[selectedCity];
    if (!row) {
        document.getElementById("vegTableBody").innerHTML =
            `<tr><td colspan="4">No vegetation data in data_compare.csv for ${selectedCity}</td></tr>`;
        return;
    }
    const v15 = Number(row.veg2015 || 0);
    const v24 = Number(row.veg2024 || 0);
    document.getElementById("vegTableBody").innerHTML =
        `<tr><td>${selectedCity}</td><td>${v15.toFixed(2)}</td><td>${v24.toFixed(2)}</td><td>${(v24-v15).toFixed(2)}</td></tr>`;
});

document.getElementById("btnWaterTable").addEventListener("click", () => {
    if (!selectedCity) return;
    const row = compareDataMap[selectedCity];
    if (!row) {
        document.getElementById("waterTableBody").innerHTML =
            `<tr><td colspan="4">No water data in data_compare.csv for ${selectedCity}</td></tr>`;
        return;
    }
    const w15 = Number(row.water2015 || 0);
    const w24 = Number(row.water2024 || 0);
    document.getElementById("waterTableBody").innerHTML =
        `<tr><td>${selectedCity}</td><td>${w15.toFixed(2)}</td><td>${w24.toFixed(2)}</td><td>${(w24-w15).toFixed(2)}</td></tr>`;
});

document.getElementById("btnBuiltTable").addEventListener("click", () => {
    if (!selectedCity) return;
    const row = compareDataMap[selectedCity];
    if (!row) {
        document.getElementById("builtTableBody").innerHTML =
            `<tr><td colspan="4">No built-up data in data_compare.csv for ${selectedCity}</td></tr>`;
        return;
    }
    const b15 = Number(row.built2015 || 0);
    const b24 = Number(row.built2024 || 0);
    document.getElementById("builtTableBody").innerHTML =
        `<tr><td>${selectedCity}</td><td>${b15.toFixed(2)}</td><td>${b24.toFixed(2)}</td><td>${(b24-b15).toFixed(2)}</td></tr>`;
});

// -------------------- City stats table (from Data_new.csv aggregates + urban score from Data.csv) --------------------
function updateCityStats(city) {
    const pixels = cityDataMap[city] || [];
    if (!pixels.length) { resetCityStats(); return; }
    let sum = {
        veg2015: 0, veg2024: 0,
        built2015: 0, built2024: 0,
        water2015: 0, water2024: 0
    };
    pixels.forEach(p => {
        const v15 = p.veg_2015 ?? p.veg_2019 ?? 0;
        const b15 = p.built_2015 ?? p.built_2019 ?? 0;
        const w15 = p.water_2015 ?? (100 - v15 - b15);
        const v24 = p.veg_2024 ?? 0;
        const b24 = p.built_2024 ?? 0;
        const w24 = p.water_2024 ?? (100 - v24 - b24);
        sum.veg2015 += v15; sum.built2015 += b15; sum.water2015 += w15;
        sum.veg2024 += v24; sum.built2024 += b24; sum.water2024 += w24;
    });
    const n = pixels.length || 1;
    const avg = {
        veg2015: sum.veg2015 / n, veg2024: sum.veg2024 / n,
        built2015: sum.built2015 / n, built2024: sum.built2024 / n,
        water2015: sum.water2015 / n, water2024: sum.water2024 / n
    };
    const urban = tableData.find(d => d.city === city)?.urban_score ?? null;
    const tbody = document.getElementById("cityStatsBody");
    tbody.innerHTML = `
        <tr><td>Vegetation (%)</td><td>${avg.veg2015.toFixed(2)}</td><td>${avg.veg2024.toFixed(2)}</td><td>${(avg.veg2024-avg.veg2015).toFixed(2)}</td></tr>
        <tr><td>Built-up (%)</td><td>${avg.built2015.toFixed(2)}</td><td>${avg.built2024.toFixed(2)}</td><td>${(avg.built2024-avg.built2015).toFixed(2)}</td></tr>
        <tr><td>Water (%)</td><td>${avg.water2015.toFixed(2)}</td><td>${avg.water2024.toFixed(2)}</td><td>${(avg.water2024-avg.water2015).toFixed(2)}</td></tr>
        <tr><td>Urban Score</td><td colspan="3">${urban !== null ? urban.toFixed(2) : "N/A"}</td></tr>
    `;
}
function resetCityStats() {
    document.getElementById("cityStatsBody").innerHTML =
        `<tr><td colspan="4">Select a city to view statistics</td></tr>`;
}

// -------------------- Minimal charts (existing canvases) --------------------
function renderCharts(data) {
    // Maintain existing chart rendering or keep minimal to avoid errors
    // Intentionally left minimal to focus on map and table requirements
}
