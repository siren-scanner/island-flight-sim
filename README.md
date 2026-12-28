# Island flight sim

A 3D flight simulator that runs in a web browser, on computers and phones.

Play it at https://siren-scanner.github.io/island-flight-sim/

Four aircraft (trainer, stunt biplane, island airliner, F-22 Raptor), three airfields, free flight, a ring course, landing practice, takeoff and landing circuits, and a dogfight against the computer at four difficulties.

Pilot names and scores are kept in each player's browser. Players compare scores by sending each other a link from the Scores screen.

`python3 build-single.py` packs the game into one HTML file and a zip of it.

Built with [three.js](https://threejs.org) (MIT licence).

## Multiplayer

Multiplayer and the online scoreboard run on a Firebase project (Realtime Database and anonymous sign-in). They stay hidden until its public web settings are in `js/online.js`. Paste `firebase-rules.json` into the database's Rules tab first: it stops players from changing each other's data.
