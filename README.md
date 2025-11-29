# Multiplayer Coin Collector

A simple real-time multiplayer Coin Collector game demonstrating server authority, network latency simulation, and entity interpolation.

## Architecture

- **Server**: Node.js + `ws` (WebSocket). 
  - Authoritative for all game state (positions, scores, collisions).
  - Simulates 200ms latency on incoming and outgoing packets.
  - Broadcasts world state at 30Hz.
- **Client**: HTML5 Canvas + Native `WebSocket`.
  - Sends input intent (arrow keys).
  - Receives authoritative state.
  - Implements **Entity Interpolation** to render remote entities smoothly despite the 200ms network delay.
  - Buffers server snapshots and replays them with a ~100ms interpolation delay (playout buffer).

## Prerequisites

- Node.js (v14+)
- npm

## Setup & Run

1. **Install Dependencies**:
   ```bash
   npm install
   ```

2. **Start the Server**:
   ```bash
   npm start
   ```
   The server runs on port 3000 by default.

3. **Play**:
   - Open [http://localhost:3000](http://localhost:3000) in your browser.
   - Works on **Desktop** (Arrow Keys/WASD) and **Mobile** (Touch D-Pad).
   - Open a second tab/window to the same URL to test multiplayer.

## Features

- **Responsive Design**: The game canvas scales to fit smaller screens (mobile/tablet) while maintaining aspect ratio.
- **Touch Controls**: On-screen D-Pad appears on mobile devices or smaller windows.

## Simulation Details

- **Latency**: A strict 200ms delay is injected into every message received by the server and every message sent by the server. Total round-trip time (RTT) perceived by the client is >400ms.
- **Interpolation**: The client maintains a buffer of server snapshots. It renders the game state ~100ms in the past relative to the most recently received packet (which itself is 200ms old). This ensures that between any two render frames, the client always has a "start" and "end" snapshot to interpolate between, resulting in smooth motion.

## Files

- `server/index.js`: Game server entry point, game loop, physics, and networking.
- `client/index.html`: Game UI and Canvas.
- `client/game.js`: Client-side logic, input handling, and rendering loop.

