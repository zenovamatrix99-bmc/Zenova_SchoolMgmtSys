"use strict";

const { states, cities } = require("./location.data");

const INDIA_POST_API = "https://api.postalpincode.in/postoffice/";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 500;
const cityCache = new Map();

function createBadRequest(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function normalizeLocation(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function getStateById(stateId) {
  return states.find(state => state.id === String(stateId));
}

function getCities(stateId) {
  if (!stateId || !getStateById(stateId)) {
    throw createBadRequest("Select a valid Indian state or union territory.");
  }
  return [...cities.values()]
    .filter(city => city.stateId === String(stateId))
    .sort((first, second) => first.name.localeCompare(second.name));
}

function getCityById(cityId) {
  return cities.get(String(cityId));
}

function makeLocalityId(cityId, nameKey) {
  return `loc_${cityId}_${nameKey}`;
}

function parseLocalityId(localityId) {
  if (typeof localityId !== "string" || !localityId.startsWith("loc_")) {
    throw createBadRequest("Select a valid town or locality.");
  }
  const separator = localityId.indexOf("_", 4);
  if (separator < 0) {
    throw createBadRequest("Select a valid town or locality.");
  }
  const cityId = localityId.slice(4, separator);
  const nameKey = localityId.slice(separator + 1);
  if (!/^[a-z0-9]+$/.test(nameKey) || !getCityById(cityId)) {
    throw createBadRequest("Select a valid town or locality.");
  }
  return { cityId, nameKey };
}

function pruneCache(now = Date.now()) {
  for (const [cityId, entry] of cityCache) {
    if (entry.expiresAt <= now) cityCache.delete(cityId);
  }
  while (cityCache.size >= MAX_CACHE_ENTRIES) {
    cityCache.delete(cityCache.keys().next().value);
  }
}

async function loadCityPostOffices(city) {
  const cached = cityCache.get(city.id);
  if (cached && cached.expiresAt > Date.now()) return cached;

  let response;
  try {
    response = await fetch(`${INDIA_POST_API}${encodeURIComponent(city.name)}`, {
      signal: AbortSignal.timeout(8000),
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error(`India Post returned HTTP ${response.status}`);
  } catch (cause) {
    const error = new Error("India Post location lookup is temporarily unavailable.");
    error.statusCode = 502;
    error.cause = cause;
    throw error;
  }

  let payload;
  try {
    payload = await response.json();
  } catch (cause) {
    const error = new Error("India Post returned an invalid location response.");
    error.statusCode = 502;
    error.cause = cause;
    throw error;
  }

  const postOffices = Array.isArray(payload)
    ? payload.find(item => item?.Status === "Success" && Array.isArray(item.PostOffice))?.PostOffice || []
    : [];
  const matches = postOffices.filter(postOffice =>
    normalizeLocation(postOffice.State) === normalizeLocation(city.stateName)
    && normalizeLocation(postOffice.District) === normalizeLocation(city.district)
    && typeof postOffice.Name === "string"
    && /^[1-9]\d{5}$/.test(String(postOffice.Pincode || ""))
  );
  const cityKey = normalizeLocation(city.name);
  const divisionMatches = matches.filter(postOffice => normalizeLocation(postOffice.Division) === cityKey);
  const cityMatches = divisionMatches.length
    ? divisionMatches
    : matches.filter(postOffice => normalizeLocation(postOffice.Name).includes(cityKey));
  const grouped = new Map();
  for (const postOffice of cityMatches) {
    const nameKey = normalizeLocation(postOffice.Name);
    if (!nameKey) continue;
    if (!grouped.has(nameKey)) {
      grouped.set(nameKey, { id: makeLocalityId(city.id, nameKey), name: postOffice.Name.trim(), pincodes: new Set() });
    }
    grouped.get(nameKey).pincodes.add(String(postOffice.Pincode));
  }

  const localities = [...grouped.values()]
    .map(locality => ({
      id: locality.id,
      name: locality.name,
      pincodes: [...locality.pincodes].sort(),
    }))
    .sort((first, second) => first.name.localeCompare(second.name));
  const entry = {
    expiresAt: Date.now() + CACHE_TTL_MS,
    localities,
  };
  pruneCache();
  cityCache.set(city.id, entry);
  return entry;
}

function getStates() {
  return states;
}

async function getLocalities(cityId) {
  const city = getCityById(cityId);
  if (!city) throw createBadRequest("Select a valid city.");
  const entry = await loadCityPostOffices(city);
  return entry.localities.map(({ id, name }) => ({ id, name }));
}

async function getPincodes(localityId) {
  const { cityId, nameKey } = parseLocalityId(localityId);
  const city = getCityById(cityId);
  const entry = await loadCityPostOffices(city);
  const locality = entry.localities.find(item => item.id === localityId && normalizeLocation(item.name) === nameKey);
  if (!locality) throw createBadRequest("The selected locality has no mapped PIN codes.");
  return locality.pincodes;
}

function validateLocationIds({ stateId, cityId, localityId, stateName, cityName, localityName }) {
  if (!stateId && !cityId && !localityId) return false;

  const state = getStateById(stateId);
  const city = getCityById(cityId);
  if (!state || !city || city.stateId !== state.id) {
    throw createBadRequest("Select a city that belongs to the selected state or union territory.");
  }
  if (normalizeLocation(stateName) !== normalizeLocation(state.name)
    || normalizeLocation(cityName) !== normalizeLocation(city.name)) {
    throw createBadRequest("The selected state and city do not match their location IDs.");
  }
  if (localityId) {
    const locality = parseLocalityId(localityId);
    if (locality.cityId !== city.id || normalizeLocation(localityName) !== locality.nameKey) {
      throw createBadRequest("The selected locality does not belong to the selected city.");
    }
  }
  return true;
}

module.exports = {
  getStates,
  getCities,
  getLocalities,
  getPincodes,
  validateLocationIds,
};
