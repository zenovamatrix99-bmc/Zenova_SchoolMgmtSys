"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const locations = require("../src/modules/locations/location.service");

const TAMIL_NADU_ID = "33";
const COIMBATORE_ID = "1273865";

test("location data includes all states and Tamil Nadu towns with stable IDs", () => {
  const states = locations.getStates();
  assert.equal(states.length, 36);
  assert.ok(states.some(state => state.id === TAMIL_NADU_ID && state.name === "Tamil Nadu"));

  const tamilNaduCities = locations.getCities(TAMIL_NADU_ID);
  const coimbatore = tamilNaduCities.find(city => city.id === COIMBATORE_ID);
  assert.equal(coimbatore?.name, "Coimbatore");
  assert.equal(coimbatore?.district, "Coimbatore");
  assert.ok(tamilNaduCities.every(city => city.stateId === TAMIL_NADU_ID));
  assert.throws(() => locations.getCities("not-a-state"), { statusCode: 400 });
});

test("localities and multiple PIN codes are limited to the selected city district", async () => {
  const originalFetch = global.fetch;
  const requestedUrls = [];
  global.fetch = async url => {
    requestedUrls.push(String(url));
    return {
      ok: true,
      json: async () => [{
        Status: "Success",
        PostOffice: [
          { Name: "Gandhipuram", Pincode: "641012", State: "Tamil Nadu", District: "Coimbatore", Division: "Coimbatore" },
          { Name: "Gandhipuram", Pincode: "641013", State: "Tamil Nadu", District: "Coimbatore", Division: "Coimbatore" },
          { Name: "Coimbatore Colony", Pincode: "571189", State: "Karnataka", District: "Mysore", Division: "Mysore" },
          { Name: "Cheyur (Coimbatore)", Pincode: "641655", State: "Tamil Nadu", District: "Coimbatore", Division: "Tirupur" },
          { Name: "Another District", Pincode: "641001", State: "Tamil Nadu", District: "Chennai", Division: "Chennai" },
        ],
      }],
    };
  };

  try {
    const localityOptions = await locations.getLocalities(COIMBATORE_ID);
    assert.deepEqual(localityOptions, [{
      id: localityOptions[0].id,
      name: "Gandhipuram",
    }]);
    assert.match(localityOptions[0].id, /^loc_1273865_gandhipuram$/);
    assert.deepEqual(await locations.getPincodes(localityOptions[0].id), ["641012", "641013"]);
    assert.equal(requestedUrls.length, 1, "PIN lookup reuses the city response cache");
    assert.match(requestedUrls[0], /postoffice\/Coimbatore$/);
  } finally {
    global.fetch = originalFetch;
  }
});

test("location IDs cannot be mixed across states, cities, and localities", () => {
  assert.equal(locations.validateLocationIds({
    stateId: TAMIL_NADU_ID,
    cityId: COIMBATORE_ID,
    stateName: "Tamil Nadu",
    cityName: "Coimbatore",
  }), true);
  assert.throws(() => locations.validateLocationIds({
    stateId: "29",
    cityId: COIMBATORE_ID,
    stateName: "Karnataka",
    cityName: "Coimbatore",
  }), { statusCode: 400 });
});
