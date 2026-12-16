# Flight data: source and licence

`recorded_few.json` and `recorded_busy.json` contain information from the
[adsb.lol historical archive](https://www.adsb.lol/docs/open-data/historical/), which is made
available under the [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
These two files are a derived database and are offered under the same licence. So is the flight
data in `web/public/recorded-run.json`, which is a saved run of `recorded_busy`.

- Release: [v2026.12.14-planes-readsb-prod-0](https://github.com/adsblol/globe_history_2026/releases/tag/v2026.12.14-planes-readsb-prod-0)
- Windows: 400 s from 01:00 UTC and from 22:00 UTC on 14 December 2026
- Changes: airline flights only, the longest visits within 60 km of a notional radar site,
  converted to local metres, with aircraft IDs, registrations, callsigns and altitudes
  removed. Anyone with the original archive could still match the paths back to flights.

`scripts/extract_flights.py` made both files. The rest of this project does not fall under
this licence.
