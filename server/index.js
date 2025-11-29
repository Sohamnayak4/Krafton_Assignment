const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Serve client files
app.use(express.static(path.join(__dirname, '../client')));

// --- Game Constants & State ---
const FPS = 30;
const TICK_RATE = 1000 / FPS;
const MAP_SIZE = { width: 800, height: 600 };
const PLAYER_SIZE = 20;
const COIN_SIZE = 10;
const PLAYER_SPEED = 8;
const LATENCY_MS = 200; // Network Quality Simulation

let players = {};
let coins = [];
let coinIdCounter = 0;

// Spawn a coin at random position
function spawnCoin() {
    const x = Math.floor(Math.random() * (MAP_SIZE.width - COIN_SIZE));
    const y = Math.floor(Math.random() * (MAP_SIZE.height - COIN_SIZE));
    coins.push({ id: coinIdCounter++, x, y });
}

// Initial coins
for (let i = 0; i < 10; i++) spawnCoin();

// --- Connection Handling ---
wss.on('connection', (ws) => {
    const id = uuidv4();
    const color = `hsl(${Math.random() * 360}, 70%, 50%)`;
    
    // Initialize player
    players[id] = {
        id,
        x: Math.random() * (MAP_SIZE.width - PLAYER_SIZE),
        y: Math.random() * (MAP_SIZE.height - PLAYER_SIZE),
        color,
        score: 0,
        keys: { up: false, down: false, left: false, right: false }
    };

    console.log(`Player ${id} connected`);

    // Send init packet (ID assignment) with Latency
    setTimeout(() => {
        if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'init', id, mapSize: MAP_SIZE }));
        }
    }, LATENCY_MS);

    ws.on('message', (message) => {
        // INCOMING LATENCY SIMULATION
        setTimeout(() => {
            try {
                const data = JSON.parse(message);
                if (data.type === 'input') {
                    // Update player input state
                    if (players[id]) {
                        // Sanitize input
                        const { up, down, left, right } = data.input;
                        players[id].keys = { 
                            up: !!up, 
                            down: !!down, 
                            left: !!left, 
                            right: !!right 
                        };
                    }
                }
            } catch (e) {
                console.error('Invalid message:', message);
            }
        }, LATENCY_MS);
    });

    ws.on('close', () => {
        console.log(`Player ${id} disconnected`);
        delete players[id];
    });
});

// --- Game Loop ---
setInterval(() => {
    // 1. Physics & Movement
    for (const id in players) {
        const p = players[id];
        let dx = 0;
        let dy = 0;
        
        if (p.keys.left) dx -= 1;
        if (p.keys.right) dx += 1;
        if (p.keys.up) dy -= 1;
        if (p.keys.down) dy += 1;

        // Normalize vector if diagonal
        if (dx !== 0 || dy !== 0) {
            const length = Math.sqrt(dx * dx + dy * dy);
            dx = (dx / length) * PLAYER_SPEED;
            dy = (dy / length) * PLAYER_SPEED;
        }

        // Apply
        p.x += dx;
        p.y += dy;

        // Boundary checks
        p.x = Math.max(0, Math.min(MAP_SIZE.width - PLAYER_SIZE, p.x));
        p.y = Math.max(0, Math.min(MAP_SIZE.height - PLAYER_SIZE, p.y));
    }

    // 2. Collisions (Player vs Coin)
    for (const playerId in players) {
        const p = players[playerId];
        for (let i = coins.length - 1; i >= 0; i--) {
            const c = coins[i];
            // AABB Collision
            if (
                p.x < c.x + COIN_SIZE &&
                p.x + PLAYER_SIZE > c.x &&
                p.y < c.y + COIN_SIZE &&
                p.y + PLAYER_SIZE > c.y
            ) {
                // Collision detected
                p.score += 1;
                coins.splice(i, 1);
                spawnCoin();
            }
        }
    }

    // 3. Broadcast State
    const state = {
        players,
        coins,
        timestamp: Date.now()
    };

    const data = JSON.stringify({ type: 'state', state });

    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            // OUTGOING LATENCY SIMULATION
            setTimeout(() => {
                 if (client.readyState === WebSocket.OPEN) {
                     client.send(data);
                 }
            }, LATENCY_MS);
        }
    });

}, TICK_RATE);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
