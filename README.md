# Setlist Atlas

By Jeffrey Dyer · [Open the comparison](https://coolcode.ca/setlistatlas/)

<!-- coolcode:guide -->
Start with Godspeed You! Black Emperor in Vancouver and Glasgow. Choose Shared to see two matches among 14 distinct track titles, then try two consecutive nights in Vancouver. To compare your own shows, search Recordings or setlist.fm and choose Use A and Use B, even across different searches. Paste accepts two lists locally. Differences in spelling and recording cuts can hide matches.
<!-- /coolcode:guide -->

## How to explore

- Choose **Recordings** to find concerts in the Internet Archive’s Live Music Archive. Search any artist, city, venue, year or exact date. A recording can be one of several versions of the same night. Check the dates and click the source link to listen where available.
- Choose **setlist.fm** to search by artist, venue, city, tour, country, year or exact date. An exact date overrides the year. Use Find places to distinguish cities in different regions. Try Taylor Swift in Vancouver in 2024, choose Use A on one show, then Edinburgh and Use B. Change any filters or clear them. A country code of GB includes Scotland.
- Choose **Paste** to enter a pair of your own lists, one song per line. Each comparison stays in this tab. Only the fixed archive examples have shareable pair links.
- Use the A and B labels to keep track of nights as you switch searches. The comparison shows day differences between event dates. Select a row for both positions, choose Moved for changes of order or filter by a title. The encore and taped music controls appear for shows that supply them.
- The percentage is the number of shared distinct titles divided by all distinct titles across the pair, rounded to a whole percent. The coloured bar splits this union into A only, both and B only. Repeats keep their row numbers and count once for overlap. Moves compare the first positions. Taped music starts excluded. Display filters leave the calculation unchanged.

## Coverage and evidence

The opening pairs use seven selected, fixed historical recordings from the Live Music Archive checked on 12 December 2026. Each entry in [web/opening.json](web/opening.json) gives the item ID, event date, venue, coverage and track titles. The [Vancouver recording](https://archive.org/details/gybe2011-02-16.dpa4061.flac) and the [Glasgow recording](https://archive.org/details/gybe2010-12-08) each have eight titled tracks. Two normalized titles match, so 2 ÷ (8 + 8 − 2) rounds to 14%. The same band at the same venue on [10 May](https://archive.org/details/gybe2025-05-10.mtx) and [11 May 2025](https://archive.org/details/gybe2025-05-11.mtx) gives 6 ÷ 11, or 55%. Different recordings can split suites differently, with separate intros and noise tracks. The label match measures title overlap, not whether two pieces are musically identical.

The search services run on demand. The source links, show dates and lookup times appear beside the results. Incomplete track tags, partial setlists, missing concerts, duplicate recordings and spelling variants affect coverage. Normalization folds case, normalizes Unicode to NFC, trims whitespace, replaces whitespace runs with single spaces and drops numbered prefixes like “01 - ”. The app never guesses a missing title. Links to original records remain available while comparing.

## Sources, access and reuse

| Source | Where called | How records join |
| --- | --- | --- |
| [Live Music Archive search](https://archive.org/advancedsearch.php) and [metadata](https://archive.org/developers/md-read.html) | web/model.mjs and web/app.mjs · no key | Search the etree collection. Join identifier to metadata files. Use titled VBR MP3 tracks, falling back to titled original lossless or compressed audio if absent. Sort by track number if complete and unique, otherwise keep file order. |
| [Open-Meteo Geocoding](https://open-meteo.com/en/docs/geocoding-api) | web/app.mjs · no key | Match city and optional ISO country code to a [GeoNames](https://www.geonames.org/) place ID. Pass that ID to the concert search. Credit Open-Meteo and GeoNames under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). |
| [Concert setlists on setlist.fm](https://www.setlist.fm/) · [API](https://api.setlist.fm/docs/1.0/resource__1.0_search_setlists.html) | web/app.mjs → [CoolCode gateway](https://github.com/jsdyer/jsdyer.github.io/blob/main/services/cloudflare-visitor/setlist-gateway.js) | Search live events by filters. IDs include setlist ID, artist MusicBrainz ID, venue ID and GeoNames city ID. Keep names, dates, tours, songs, performer links and source attribution. |

This is a free, independent, non-commercial comparison tool. [setlist.fm terms](https://www.setlist.fm/help/terms) require prompt direct display, attribution and limits on retention. There is no setlist.fm archive, scheduled download, export or persistent result cache here. Source records belong to their providers. Archive audio is never copied. Check each item's usage conditions before reuse.

Search fields go to the selected service only upon submission. Internet Archive also receives the chosen item ID when loading a track list. Find places sends only the city and optional country to Open-Meteo. A CoolCode Worker relays concert filters to setlist.fm and returns its results without retaining searches. The Worker uses rate limits and aggregate request outcomes. There is no API credential in the page or in the public repository. Pasted text and title filters stay local. Reload the tab to start over.

## Expand or customize

Edit [web/config.mjs](web/config.mjs). Append a preset such as `['Osaka', 'Radiohead', 'Osaka', '']` to concerts. The fields are label, artist, city and optional year. The archive array uses the same format. Adjust archivePageSize or cityCount for the number requested per page. setlist.fm supplies its own page size. The presets never limit visitor searches.

To add another fixed pair, verify both Internet Archive metadata records at `https://archive.org/metadata/IDENTIFIER`, follow the selection rule above and add the fields used in web/opening.json. Append an array with the label and two item identifiers to pairs. Retain earlier items so their links keep working. These are selected historical recordings. Live updates happen every time a visitor searches a service or selects a new recording. No recurring import is needed.

For development, use Node 24 and Python 3.12 or later. The default build works offline.

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 -m pip install -r tests/browser-requirements.txt
python3 -m playwright install chromium
python3 tests/browser_smoke.py
python3 -m http.server 8000 --directory dist
```

Push tested edits to main. The Browser tool workflow builds, checks and publishes the Pages artifact. The separate manual **Check concert service** workflow verifies the repository secret SETLIST_FM_API_KEY against a known live search without logging event content. The live Worker needs its own secret with the same name. Update both copies when rotating the key. Service checks never change the public page or move keys between accounts. Verify live operation with a search from the published site after any rotation.

The Worker permits same-origin website use from CoolCode via POST, checks the expected fields, bounds request and response sizes, paces the shared gateway, limits usage to 1,400 calls per UTC day and honours upstream throttling. A failed request leaves the comparison in place. Worker changes follow the [hub release procedure](https://github.com/jsdyer/jsdyer.github.io/blob/main/docs/tool-lifecycle.md). There is no scheduled collector or inactivity guard for this tool.
