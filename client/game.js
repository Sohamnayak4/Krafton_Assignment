const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const statusEl = document.getElementById('status');

// Connect to WebSocket
const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
const ws = new WebSocket(`${protocol}//${window.location.host}`);

let myId = null;
let mapSize = { width: 800, height: 600 };
let updates = []; // Array of state snapshots
let renderTime = 0;
let lastFrameTime = 0;
const INTERPOLATION_DELAY = 100; // Buffer size in ms

// Input State
const keys = {
    up: false,
    down: false,
    left: false,
    right: false
};

// --- WebSocket Handlers ---

ws.onopen = () => {
    statusEl.innerText = 'Connected. Waiting for game...';
};

ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);

    if (msg.type === 'init') {
        myId = msg.id;
        mapSize = msg.mapSize;
        canvas.width = mapSize.width;
        canvas.height = mapSize.height;
        statusEl.innerText = 'Playing as: ' + myId.substr(0, 4);
    } else if (msg.type === 'state') {
        const state = msg.state;
        // Add to buffer sorted by timestamp (though they should arrive in order)
        updates.push(state);
        
        // Keep buffer size reasonable
        if (updates.length > 50) {
            updates.shift();
        }

        // Initialize renderTime if needed
        if (renderTime === 0) {
            renderTime = state.timestamp - INTERPOLATION_DELAY;
        }
    }
};

ws.onclose = () => {
    statusEl.innerText = 'Disconnected';
};

// --- Input Handling ---

window.addEventListener('keydown', (e) => {
    handleKey(e.code, true);
});

window.addEventListener('keyup', (e) => {
    handleKey(e.code, false);
});

function handleKey(code, isPressed) {
    let changed = false;
    if (code === 'ArrowUp' || code === 'KeyW') { keys.up = isPressed; changed = true; }
    if (code === 'ArrowDown' || code === 'KeyS') { keys.down = isPressed; changed = true; }
    if (code === 'ArrowLeft' || code === 'KeyA') { keys.left = isPressed; changed = true; }
    if (code === 'ArrowRight' || code === 'KeyD') { keys.right = isPressed; changed = true; }

    if (changed && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'input', input: keys }));
    }
}

// Touch Controls
function setupTouchControls() {
    const bindBtn = (id, code) => {
        const btn = document.getElementById(id);
        if(!btn) return;
        
        const press = (e) => {
            e.preventDefault();
            btn.classList.add('active');
            handleKey(code, true);
        };
        
        const release = (e) => {
            e.preventDefault();
            btn.classList.remove('active');
            handleKey(code, false);
        };

        btn.addEventListener('touchstart', press, { passive: false });
        btn.addEventListener('touchend', release, { passive: false });
        // Mouse support for testing on desktop
        btn.addEventListener('mousedown', press);
        btn.addEventListener('mouseup', release);
        btn.addEventListener('mouseleave', release);
    };

    bindBtn('btn-up', 'ArrowUp');
    bindBtn('btn-down', 'ArrowDown');
    bindBtn('btn-left', 'ArrowLeft');
    bindBtn('btn-right', 'ArrowRight');
}
setupTouchControls();


// --- Render Loop ---

function lerp(start, end, t) {
    return start + (end - start) * t;
}

function render() {
    const now = Date.now();
    if (lastFrameTime === 0) lastFrameTime = now;
    const dt = now - lastFrameTime;
    lastFrameTime = now;

    // Advance render time
    if (renderTime > 0) {
        renderTime += dt;
    }

    // Clear canvas
    ctx.fillStyle = '#333';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (updates.length < 2) {
        // If we have at least one update, and renderTime is behind it, maybe we can jump?
        // But usually we just wait for more data.
        requestAnimationFrame(render);
        return;
    }

    // Catch up if we are too far behind (e.g. tab was inactive)
    const latest = updates[updates.length - 1];
    if (latest.timestamp - renderTime > 2000) {
        renderTime = latest.timestamp - INTERPOLATION_DELAY;
    }

    // Find two snapshots surrounding renderTime
    let t0 = updates[0];
    let t1 = updates[1];
    
    // Drop old updates that we have passed
    while (updates.length > 2 && t1.timestamp < renderTime) {
        updates.shift();
        t0 = updates[0];
        t1 = updates[1];
    }

    // If we are past the last update, just use the last one (lag)
    // Or we could extrapolate. For now, clamp.
    if (renderTime > t1.timestamp) {
        // We ran out of future data. Wait for more?
        // Ideally we should slow down playback or just snap to latest.
        // For simplicity, we just clamp to t1.
        renderTime = t1.timestamp; 
    }

    // Calculate interpolation factor
    const total = t1.timestamp - t0.timestamp;
    let alpha = 0;
    if (total > 0) {
        alpha = (renderTime - t0.timestamp) / total;
    }
    
    // Clamp alpha
    alpha = Math.max(0, Math.min(1, alpha));

    // Draw Coins (Interpolate? Coins usually static until spawned/despawned, but if they moved we would)
    // For this game coins are static. We use t1's coin list because it's closer to "now".
    // Or t0? If a coin disappears in t1, we should probably still show it fading or just disappear.
    // Let's use t1 for coins state.
    const currentCoins = t1.coins;
    ctx.fillStyle = 'gold';
    currentCoins.forEach(coin => {
        ctx.beginPath();
        ctx.arc(coin.x + 5, coin.y + 5, 5, 0, Math.PI * 2);
        ctx.fill();
    });

    // Draw Players (Interpolated)
    Object.keys(t1.players).forEach(id => {
        const p1 = t1.players[id];
        const p0 = t0.players[id];

        if (p0) {
            // Interpolate
            const x = lerp(p0.x, p1.x, alpha);
            const y = lerp(p0.y, p1.y, alpha);

            // Draw
            ctx.fillStyle = p1.color;
            ctx.fillRect(x, y, 20, 20); // Player size 20

            // Highlight self
            if (id === myId) {
                ctx.strokeStyle = 'white';
                ctx.lineWidth = 2;
                ctx.strokeRect(x, y, 20, 20);
                
                // Update score in UI
                scoreEl.innerText = p1.score;
            }
        } else {
            // New player just appeared in t1
            ctx.fillStyle = p1.color;
            ctx.fillRect(p1.x, p1.y, 20, 20);
        }
    });

    requestAnimationFrame(render);
}

requestAnimationFrame(render);
