# CBL SimLab: live support viewer (simulation only)

This is the specialist's page for a **simulated** live support call from CBL SimLab VR, a Meta Quest 3 training simulation.

- **Never use it with real patients or real patient information.**
- The page contains no keys, passes or patient data.
- A call needs a short-lived pass. The pass is created on the simulation organiser's PC and sent to the specialist inside a link.
- The pass sits after `#` in the link, so it is never sent to this website.
- The video, voice and the simulation's live log travel through LiveKit Cloud. Nothing is recorded.
- Real clinical use would need:
  - a privacy impact assessment;
  - a Canadian data region;
  - a data-protection agreement.

## Files
- `index.html`: the page (join, mute, camera off, hang up, live log).
- `livelog.js`: reads the simulation's live log messages.
- `livekit-client.umd.js`: LiveKit's browser library, version 2.26.3, unchanged from npm (Apache-2.0, see `LICENSE-livekit-client.txt`).
  SHA-256 `d82d9d2075fd0b0dfb28d3f00f2e6149932f2f04289f00c29f0bbb18cc246eac`.
