# Recorded tram messages

© Helsinki Region Transport (HSL), 6 October 2026. The [HSL open data terms](https://www.hsl.fi/en/opendata) specify [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). Credit HSL and cite the date of delivery when reusing these data.

The included gzip is the unchanged [Forum Virium Helsinki archive file](https://bri3.fvh.io/hsl-rt/2026-10-06/2015_20261006_other_messages.txt.gz). See [the capture description](https://github.com/ForumViriumHelsinki/hsl-rt-analysis#data-source) and [HSL high-frequency positioning](https://www.digitransit.fi/en/developers/apis/5-realtime-api/vehicle-positions/high-frequency-positioning/). It contains real tram events from route 2015, outside the separate position-only file. Its original SHA-256 is a16f10c8b171d076c3f1545c7eb71f67aa58e81fd7e4c777629bca8e8700db45.

Each line contains an MQTT topic, a space and JSON text. Destinations may contain spaces. The benchmark splits at the JSON object, keeps every topic and payload byte, and makes new MQTT 3.1.1 QoS 0 frames for loopback only. The full run uses file order. A second fixture takes the opening 30-second time window and schedules those messages from payload tst fields in file order, clamping backward steps. These are vehicle timestamps, without original broker arrival times or packet headers.
