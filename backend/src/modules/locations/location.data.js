"use strict";

const fs = require("fs");
const path = require("path");

const DATA_FILE = path.join(__dirname, "../../../data/locations/india-place-district-pin-crosswalk.csv");

function parseCsv(source) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (quoted) {
      if (character === '"' && source[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\n") {
      row.push(field.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }

  if (field || row.length) {
    row.push(field.replace(/\r$/, ""));
    rows.push(row);
  }
  return rows;
}

function loadLocationData() {
  const records = parseCsv(fs.readFileSync(DATA_FILE, "utf8"));
  const [header, ...rows] = records;
  const indexes = Object.fromEntries(header.map((name, index) => [name, index]));
  const states = new Map();
  const cities = new Map();

  for (const row of rows) {
    if (row[indexes.type] !== "town") continue;

    const stateId = row[indexes.state_lgd_code];
    const stateName = row[indexes.state];
    const cityId = row[indexes.geonameid];
    const name = row[indexes.place];
    if (!stateId || !stateName || !cityId || !name) continue;

    states.set(stateId, { id: stateId, name: stateName });
    cities.set(cityId, {
      id: cityId,
      name,
      stateId,
      stateName,
      district: row[indexes.district],
      districtId: row[indexes.district_lgd_code],
    });
  }

  return {
    states: [...states.values()].sort((first, second) => first.name.localeCompare(second.name)),
    cities,
  };
}

const locationData = loadLocationData();

module.exports = {
  states: locationData.states,
  cities: locationData.cities,
};
