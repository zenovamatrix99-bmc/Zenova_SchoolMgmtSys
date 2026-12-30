# Location data sources

The state, town, district, and LGD identifiers in `india-place-district-pin-crosswalk.csv` are from the
[India place → district → PIN code crosswalk](https://github.com/JasonTKG/india-place-district-pin-crosswalk),
published under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The dataset credits GeoNames,
the Local Government Directory (LGD), and which-district-india.at01.io. The dataset maintainer notes that
town districts are not endorsed by LGD and may contain errors; the file records its evidence and known
limits. The vendored CSV is the `main` branch version whose SHA-256 is
`acbf93b15f9b14bfce79fb304193f7784e173c12e58dd21273b9a5d9c11fc23e`.

PIN-code locality results are queried from the public
[India Post PIN code API](https://api.postalpincode.in/), which exposes post-office names, districts,
states, postal divisions, and PIN codes. The API is an independent wrapper and is not an official
Government of India service. Results are filtered against the selected town's state and district, then
matched to its postal division (or town name when no division matches). Responses are cached by the
backend, and failures are surfaced so registration can use manual locality/PIN entry.
