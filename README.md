# Route Simulator dev kit

[![route-simulator-devkit MCP server](https://glama.ai/mcp/servers/erDevKumar/route-simulator-devkit/badges/score.svg)](https://glama.ai/mcp/servers/erDevKumar/route-simulator-devkit)
[![Listed on mcpservers.org](https://mcpservers.org/badge.svg)](https://mcpservers.org/servers/erdevkumar/route-simulator-devkit)

Test how your Android app handles GPS, from a script, a CI job or an AI assistant. The kit drives the [Route Simulator](https://simulator.routesmate.com) app on a phone or emulator over `adb`: it plays a route, stops, loses the signal, and writes a JUnit report.

Made by the people who make Route Simulator. The kit is open source (MIT); the app is not.

## Set up

1. Install [Route Simulator](https://play.google.com/store/apps/details?id=com.routesimulator.app) 1.0.0 or later on a phone or an emulator with Google Play, and follow its setup (Android asks you to choose it as the mock location app).
2. In the app: **Settings > Developer tools > Control from a computer**.
3. On your computer, with Node 20 or later and `adb` in your path:

```bash
npm install --global github:erDevKumar/route-simulator-devkit
rsim status
```

With several devices connected, add `-s <serial>` or set `RSIM_SERIAL`.

## Drive a route

```bash
rsim load samples/city-loop.gpx      # GPX, KML, GeoJSON, encoded polyline or "lat,lng" lines
rsim options scenario=signal_loss    # or: repeat=loop laps=3, signal=city, replay=true rate=2 ...
rsim speed 40
rsim start
rsim status                          # JSON: state, position, speed, progress, accuracy
rsim log csv > run.csv               # every position the app sent
```

`rsim --help` lists everything.

## Test in CI

```bash
rsim test samples/city-loop.gpx --speed 60 \
  --scenario none --scenario delivery --scenario signal_loss \
  --open com.example.myapp --check "./my-checks.sh" --junit report.xml
```

Each scenario is one run and one test case. Your check command starts with the run and gets its name in `RSIM_SCENARIO`; a non-zero exit fails that case. Without a check, a case passes when the run reaches its end.

| Scenario | What happens |
|---|---|
| `none` | the plain route |
| `delivery` | 4 stops of 2 minutes |
| `ride` | 1 minute at the pickup |
| `signal_loss` | GPS weakens, disappears, comes back |

[examples/github-actions.yml](examples/github-actions.yml) runs this on a self-hosted runner with a connected phone.

## Use it from an AI assistant (MCP)

`rsim-mcp` is a local MCP server. It talks to `adb` on your computer and to nothing else.

```json
{ "mcpServers": { "route-simulator": { "command": "rsim-mcp", "env": { "RSIM_SERIAL": "emulator-5554" } } } }
```

Then ask, for example: "Drive this GPX at 50 km/h with a signal loss, open my app and tell me what the position log shows."

The server is also listed on [Glama](https://glama.ai/mcp/servers/erDevKumar/route-simulator-devkit), where you can browse its tools and quality score.

## Good to know

- Positions are marked as mock, as Android does for every mock location app. The kit does not hide that, and apps that refuse mock locations will refuse these.
- Everything above works on the free plan, within its daily limit for held points. Flight, custom signal values and realistic speed need Premium in the app.
- Android lets a run start only while Route Simulator is on screen, so `start` opens it first. Use `--open` to bring your app back.
- Only `adb` can send these commands. Other apps on the phone cannot.
