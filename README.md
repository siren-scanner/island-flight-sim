# Island flight sim

A 3D flight simulator that runs in a web browser, on computers and phones.

Play it at https://siren-scanner.github.io/island-flight-sim/

Ten aircraft (trainer, stunt biplane, two seaplanes, island airliner, two jumbo jets, F-22 Raptor, SR-71 Blackbird, Space Shuttle) and a round planet, 400 km across, with continents, island chains, polar ice and 24 airfields, five of them military bases, mountain ranges and five canyons to fly through. An 18-mission campaign that starts in the trainer and earns the other aircraft, an autopilot, free flight with waypoints, a ring course, timed canyon runs, landing practice, takeoff and landing circuits, and a dogfight against the computer at four difficulties. Tap the small map (or press N) for the globe. On planes with folding wheels, the Gear button (or G) raises and lowers them.

The planet turns under a real sun, once in six hours. You choose the time of day where you start; after that the sun rises and sets by itself, and by how far you fly.

Every aircraft has a full cockpit with a head-up display (switch it off on the first screen, or press U).

The Space Shuttle comes home from orbit without engines: a computer can fly the hot part, and the landing is yours. After changing how it flies, run `node bake-entry.js` and paste the path it prints into `js/entry.js`.

Game controllers and flight sticks work on phones and computers, in the menus too. Connect one, press a button on it, and open Controller on the first screen to see or change the buttons.

Pilot names and scores are kept in each player's browser. Players compare scores by sending each other a link from the Scores screen.

`python3 build-single.py` packs the game into one HTML file and a zip of it.

Built with [three.js](https://threejs.org) (MIT licence).

The planet is computed from `js/terrain.js`. After changing the land there, run `python3 bake-map.py` to redraw the picture behind the world map.

## Multiplayer

Multiplayer and the online scoreboard run on a Firebase project (Realtime Database and anonymous sign-in). They stay hidden until its public web settings are in `js/online.js`. Paste `firebase-rules.json` into the database's Rules tab first: it stops players from changing each other's data.
