// --- DOM Elements ---
const debugPosX = document.getElementById('debug-pos-x');
const debugPosZ = document.getElementById('debug-pos-z');
const debugRotY = document.getElementById('debug-rot-y');
const message = document.getElementById('message');

// --- Mines ---
const mines = [];

// --- Game State ---
let scene, camera, renderer;
let playerCar; // The player's car object
let previewCar; // Car shown before game starts
const cars = []; // Array to hold all cars (player + AI)
const AI_CAR_COUNT = 3; // Number of AI cars
let playerCarColor = 0xffc0cb; // Default player car color (pink)
let gameStarted = false;
let raceFinished = false;
let trackPath; // Path for AI cars (not used in this simplified version yet)

// --- Player Controls ---
const controls = {
    forward: false,
    backward: false,
    left: false,
    right: false
};

// --- Event Handlers ---
function handleKeyDown(event) {
    switch (event.code) {
        case 'ArrowUp':
        case 'KeyW': controls.forward = true; break;
        case 'ArrowDown':
        case 'KeyS': controls.backward = true; break;
        case 'ArrowLeft':
        case 'KeyA': controls.left = true; break;
        case 'ArrowRight':
        case 'KeyD': controls.right = true; break;
    }
    event.preventDefault(); // Prevent default browser actions
}

function handleKeyUp(event) {
    switch (event.code) {
        case 'ArrowUp':
        case 'KeyW': controls.forward = false; break;
        case 'ArrowDown':
        case 'KeyS': controls.backward = false; break;
        case 'ArrowLeft':
        case 'KeyA': controls.left = false; break;
        case 'ArrowRight':
        case 'KeyD': controls.right = false; break;
    }
}

// --- Game Functions ---
function createCar(color) {
    const car = new THREE.Group();
    
    // Use MeshBasicMaterial for simplicity, removing lighting dependency and shadows
    const bodyMat = new THREE.MeshBasicMaterial({ color: color });
    const cabinMat = new THREE.MeshBasicMaterial({ color: 0xffffff }); // Fixed white cabin

    const bodyGeo = new THREE.BoxGeometry(2, 0.8, 4);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    car.add(body);

        const cabinGeo = new THREE.BoxGeometry(1.5, 0.6, 2);
        const cabin = new THREE.Mesh(cabinGeo, cabinMat);
        cabin.position.set(0, 0.7, -0.5);
        car.add(cabin);
    
        // Add clear front indicators (yellow lights)
        const frontLightGeo = new THREE.BoxGeometry(0.4, 0.2, 0.1);
        const frontLightMat = new THREE.MeshBasicMaterial({ color: 0xffff00 });
        const frontLightLeft = new THREE.Mesh(frontLightGeo, frontLightMat);
        frontLightLeft.position.set(-0.7, 0.8, 2.05);
        car.add(frontLightLeft);

        const frontLightRight = new THREE.Mesh(frontLightGeo, frontLightMat);
        frontLightRight.position.set(0.7, 0.8, 2.05);
        car.add(frontLightRight);

    // Add Wheels
    const wheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.3, 16);
    const wheelMat = new THREE.MeshBasicMaterial({ color: 0x333333 }); // Dark grey wheels

    const wheelPositions = [
        { x: -1.1, y: 0.2, z: 1.5 }, // Front-left
        { x: 1.1, y: 0.2, z: 1.5 },  // Front-right
        { x: -1.1, y: 0.2, z: -1.5 }, // Rear-left
        { x: 1.1, y: 0.2, z: -1.5 }   // Rear-right
    ];

    wheelPositions.forEach(pos => {
        const wheel = new THREE.Mesh(wheelGeo, wheelMat);
        wheel.position.set(pos.x * 0.9, -0.2, pos.z); // Adjusted Y-position
        wheel.rotation.z = Math.PI / 2; // Rotate to be horizontal
        car.add(wheel);
    });

    car.userData = { speed: 0, lap: 0, progress: 0, lastProgress: 0, aiSpeed: null };
    return car;
}

function updatePlayerCar() {
    const moveSpeed = 0.1;
    const turnSpeed = 0.05;

    // Turning
    if (controls.left) {
        playerCar.rotation.y += turnSpeed;
    }
    if (controls.right) {
        playerCar.rotation.y -= turnSpeed;
    }

    // Movement relative to playerCar's orientation
    const moveVector = new THREE.Vector3(0, 0, 0);
    if (controls.forward) {
        moveVector.z += moveSpeed;
    }
    if (controls.backward) {
        moveVector.z -= moveSpeed / 2; // Slower backward
    }

    moveVector.applyQuaternion(playerCar.quaternion);

    // Move the car first
    playerCar.position.add(moveVector);

    // --- Mine Collision Logic ---
    const playerBox = new THREE.Box3().setFromObject(playerCar);

    for (const mine of mines) {
        const mineBox = new THREE.Box3().setFromObject(mine);
        if (playerBox.intersectsBox(mineBox)) {
            raceFinished = true;
            message.textContent = "You Lose!";
            scene.remove(playerCar);
            break; 
        }
    }
    // --- End Mine Collision Logic ---
}

function getProgressOnTrack(carPosition) {
    const divisions = 200; // Check 200 points on the track
    let closestDistanceSq = Infinity;
    let bestProgress = 0;

    for (let i = 0; i <= divisions; i++) {
        const progress = i / divisions;
        const pointOnTrack = trackPath.getPointAt(progress);
        const distanceSq = carPosition.distanceToSquared(pointOnTrack);

        if (distanceSq < closestDistanceSq) {
            closestDistanceSq = distanceSq;
            bestProgress = progress;
        }
    }
    return bestProgress;
}

function updateRaceProgress() {
    if (!playerCar) return;

    // For player car, calculate progress by finding the closest point on the track
    playerCar.userData.progress = getProgressOnTrack(playerCar.position);

    // Check for player lap completion
    const lastProgress = playerCar.userData.lastProgress || 0;
    if (lastProgress > 0.9 && playerCar.userData.progress < 0.1) {
        playerCar.userData.lap++;
        document.getElementById('lap-info').textContent = `Lap: ${playerCar.userData.lap}/3`;
        if (playerCar.userData.lap === 3) {
            raceFinished = true;
            message.textContent = "You Win!";
        }
    }
    playerCar.userData.lastProgress = playerCar.userData.progress;

    // Sort cars by lap and progress
    cars.sort((a, b) => {
        if (b.userData.lap !== a.userData.lap) {
            return b.userData.lap - a.userData.lap;
        }
        return b.userData.progress - a.userData.progress;
    });

    // Find player's position
    const playerPosition = cars.findIndex(car => car === playerCar) + 1;
    document.getElementById('position-info').textContent = `Position: ${playerPosition}/${cars.length}`;
}

function updateAICars() {
    if (!trackPath) return;

    const carsToRemove = [];
    const minesToRemove = [];

    // Iterate over cars to check for collisions
    cars.forEach((car) => {
        if (car === playerCar) return; // Skip player car

        // --- AI Movement ---
        const speed = car.userData.aiSpeed;
        car.userData.progress += speed;
        if (car.userData.progress > 1) {
            car.userData.progress -= 1;
            car.userData.lap++;
        }
        const point = trackPath.getPointAt(car.userData.progress);
        const tangent = trackPath.getTangentAt(car.userData.progress);
        car.position.copy(point);
        car.lookAt(point.add(tangent));
        // --- End AI Movement ---

        // --- AI Collision Logic ---
        const carBox = new THREE.Box3().setFromObject(car);
        for (const mine of mines) {
            if (minesToRemove.includes(mine)) continue; // Skip mines already marked for removal

            const mineBox = new THREE.Box3().setFromObject(mine);
            if (carBox.intersectsBox(mineBox)) {
                carsToRemove.push(car);
                minesToRemove.push(mine);
                break; // Car is hit, move to the next car
            }
        }
    });

    // --- Remove collided cars and mines after the loop ---
    if (carsToRemove.length > 0) {
        carsToRemove.forEach(car => scene.remove(car));
        minesToRemove.forEach(mine => scene.remove(mine));

        // Safely remove elements from the main arrays by filtering
        const carIdsToRemove = new Set(carsToRemove.map(c => c.uuid));
        for (let i = cars.length - 1; i >= 0; i--) {
            if (carIdsToRemove.has(cars[i].uuid)) {
                cars.splice(i, 1);
            }
        }

        const mineIdsToRemove = new Set(minesToRemove.map(m => m.uuid));
        for (let i = mines.length - 1; i >= 0; i--) {
            if (mineIdsToRemove.has(mines[i].uuid)) {
                mines.splice(i, 1);
            }
        }
    }
}

function createFinishLine() {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext('2d');

    const size = 8;
    for (let x = 0; x < 8; x++) {
        for (let y = 0; y < 8; y++) {
            context.fillStyle = (x + y) % 2 === 0 ? '#FFFFFF' : '#000000';
            context.fillRect(x * size, y * size, size, size);
        }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(10, 1);

    const finishLineGeo = new THREE.PlaneGeometry(20, 2);
    const finishLineMat = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide });
    const finishLine = new THREE.Mesh(finishLineGeo, finishLineMat);
    finishLine.position.set(40, 0.02, 0);
    finishLine.rotation.x = -Math.PI / 2;
    scene.add(finishLine);
}

function getRandomTrackPosition() {
    const xRadiusOuter = 50;
    const yRadiusOuter = 30;
    const xRadiusInner = 30;
    const yRadiusInner = 10;
    let position = null;

    while (position === null) {
        const angle = Math.random() * 2 * Math.PI;
        const radius = xRadiusInner + (Math.random() * (xRadiusOuter - xRadiusInner));
        
        const x = radius * Math.cos(angle);
        const z = radius * Math.sin(angle);

        const isInsideOuter = ((x / xRadiusOuter) ** 2) + ((z / yRadiusOuter) ** 2) <= 1;
        const isOutsideInner = ((x / xRadiusInner) ** 2) + ((z / yRadiusInner) ** 2) >= 1;

        // --- Safe Zone Check ---
        const isInSafeZone = x > 20 && z > -20 && z < 20;

        if (isInsideOuter && isOutsideInner && !isInSafeZone) {
            // Return a position on the ground, the Y-value will be set in createMines
            position = new THREE.Vector3(x, 0, z); 
        }
    }
    return position;
}

function createMines() {
    const MINE_COUNT = 12; // Reduced from 15
    const MIN_DISTANCE = 4.0; // Increased from 2.5
    const mineRadius = 0.75; // 1.5x bigger
    const mineMat = new THREE.MeshBasicMaterial({ color: 0xcc0000 }); // Darker Red

    const spikeGeo = new THREE.ConeGeometry(0.2, 0.4, 8);
    const spikeMat = new THREE.MeshBasicMaterial({ color: 0x666666 });

    for (let i = 0; i < MINE_COUNT; i++) {
        let positionIsValid = false;
        let newPosition;

        // Keep trying to find a valid position that is not too close to other mines
        while (!positionIsValid) {
            newPosition = getRandomTrackPosition();
            newPosition.y = mineRadius; // Set Y position based on the mine's radius
            
            positionIsValid = true;
            for (const mine of mines) {
                if (newPosition.distanceTo(mine.position) < MIN_DISTANCE) {
                    positionIsValid = false;
                    break;
                }
            }
        }

        // Create a detailed mine object with a body and spikes
        const mine = new THREE.Group();
        const bodyGeo = new THREE.SphereGeometry(mineRadius, 16, 16);
        const body = new THREE.Mesh(bodyGeo, mineMat);
        mine.add(body);

        const spikeDirections = [
            new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0),
            new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0),
            new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)
        ];

        spikeDirections.forEach(direction => {
            const spike = new THREE.Mesh(spikeGeo, spikeMat);
            spike.position.copy(direction).multiplyScalar(mineRadius);
            spike.lookAt(direction.clone().multiplyScalar(mineRadius * 2));
            mine.add(spike);
        });

        mine.position.copy(newPosition);
        scene.add(mine);
        mines.push(mine);
    }
}

function createEnvironment() {
    // Ground
    const groundGeo = new THREE.PlaneGeometry(200, 200);
    const groundMat = new THREE.MeshBasicMaterial({ color: 0x559055 }); // Basic material for ground
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    // Racetrack (Elliptical)
    const trackShape = new THREE.Shape();
    const xRadiusOuter = 50;
    const yRadiusOuter = 30;
    const xRadiusInner = 30;
    const yRadiusInner = 10;

    trackShape.absellipse(0, 0, xRadiusOuter, yRadiusOuter, 0, Math.PI * 2, false);

    const trackHole = new THREE.Path();
    trackHole.absellipse(0, 0, xRadiusInner, yRadiusInner, 0, Math.PI * 2, true);
    trackShape.holes.push(trackHole);

    const trackGeometry = new THREE.ShapeGeometry(trackShape);
    const trackMaterial = new THREE.MeshBasicMaterial({ color: 0x444444, side: THREE.DoubleSide });
    const trackMesh = new THREE.Mesh(trackGeometry, trackMaterial);
    trackMesh.rotation.x = -Math.PI / 2;
    trackMesh.position.y = 0.01; // Slightly above the ground
    scene.add(trackMesh);

    // Define the elliptical track path for AI cars
    const pathPoints = [];
    const xRadiusPath = 40; // Mid-line of the track
    const yRadiusPath = 20; // Mid-line of the track
    for (let i = 0; i <= 360; i += 10) {
        const angle = THREE.MathUtils.degToRad(i);
        const x = xRadiusPath * Math.cos(angle);
        const z = yRadiusPath * Math.sin(angle);
        pathPoints.push(new THREE.Vector3(x, 0.6, z));
    }
    trackPath = new THREE.CatmullRomCurve3(pathPoints, true);

    createFinishLine();
}

function startGame() {
    if (gameStarted) return;

    // Remove preview car and hide UI
    scene.remove(previewCar);
    const uiContainer = document.getElementById('ui-container'); // Get UI container
    const gameInfo = document.getElementById('game-info');
    if (uiContainer) uiContainer.style.display = 'none'; // Hide UI container
    if (gameInfo) gameInfo.style.display = 'block'; // Show game info

    // Create Player Car
    playerCar = createCar(playerCarColor);
    playerCar.position.set(32, 0.6, -5); // Right side, front row
    playerCar.rotation.y = 0; // Face forward
    scene.add(playerCar);
    cars.push(playerCar);
    playerCar.userData.lastProgress = getProgressOnTrack(playerCar.position);

    // AI cars are already in the scene, no need to create them here.

    // Countdown (simplified)
    message.textContent = '3...';
    setTimeout(() => { message.textContent = '2...'; }, 1000);
    setTimeout(() => { message.textContent = '1...'; }, 2000);
    setTimeout(() => { message.textContent = 'GO!'; }, 3000);
    setTimeout(() => {
        message.textContent = '';
        gameStarted = true; // Game officially starts
    }, 4000);
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function updateCamera() {
    if (playerCar) {
        // Follow player car after game starts
        const cameraOffset = new THREE.Vector3(-15, 5, 0);
        cameraOffset.applyQuaternion(playerCar.quaternion);
        camera.position.copy(playerCar.position).add(cameraOffset);
        camera.lookAt(playerCar.position);
    } else {
        // Before game starts, center the view on the whole track, but from a slightly lower altitude to make cars more visible.
        camera.position.set(0, 45, 0);
        camera.lookAt(0, 0, 0);
    }
}

function animate() {
    requestAnimationFrame(animate);

    if (gameStarted && !raceFinished) { // Only update if game has started and not finished
        updatePlayerCar();
        updateAICars();
        updateRaceProgress();
    }
    
    updateCamera();

    renderer.render(scene, camera);

    // --- Update Debug Info ---
    if (playerCar) {
        debugPosX.textContent = `X: ${playerCar.position.x.toFixed(2)}`;
        debugPosZ.textContent = `Z: ${playerCar.position.z.toFixed(2)}`;
        debugRotY.textContent = `RotY: ${playerCar.rotation.y.toFixed(2)}`;
    }
}

function init() {
    // Scene
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x6ab0d9); // Light blue sky

    // Camera
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);

    // Renderer
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    document.body.appendChild(renderer.domElement);

    // Lighting (simplified for basic materials)
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
    scene.add(ambientLight);

    createEnvironment(); // Create ground
    createMines();

    // Preview car for color selection (assuming DOM elements exist)
    previewCar = createCar(playerCarColor);
    previewCar.position.set(32, 0.6, -5); // Player's start position
    previewCar.rotation.y = 0;           // Player's start rotation
    scene.add(previewCar);
    
    // Create AI cars and place them on the grid
    const startLineZ = -5;
    const aiStartPositions = [
        { x: 36, z: startLineZ },
        { x: 40, z: startLineZ },
        { x: 44, z: startLineZ }
    ];

    // --- New AI Color Logic ---
    const playerSelectableColors = [0xffc0cb, 0xff6347, 0x4682b4, 0x32cd32];
    let aiColors = [
        0xffa500, // Orange
        0x800080, // Purple
        0x00ffff, // Cyan
        0xffff00, // Yellow
        0x0000ff, // Blue
        0xff0000, // Red
    ];

    // Filter out colors that are selectable by the player
    aiColors = aiColors.filter(color => !playerSelectableColors.includes(color));

    // Shuffle the AI colors to ensure variety
    for (let i = aiColors.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [aiColors[i], aiColors[j]] = [aiColors[j], aiColors[i]];
    }
    // --- End of New AI Color Logic ---

    for (let i = 0; i < AI_CAR_COUNT; i++) {
        // Use the distinct, shuffled colors. Use modulo in case there are more AI cars than colors.
        const color = new THREE.Color(aiColors[i % aiColors.length]);
        const aiCar = createCar(color);
        const pos = aiStartPositions[i];

        // Set physical position
        aiCar.position.set(pos.x, 0.6, pos.z);
        aiCar.rotation.y = 0; // Face forward

        // Calculate and set initial progress based on position to ensure correct ranking
        const angle = Math.atan2(aiCar.position.z, aiCar.position.x);
        let progress = (angle + Math.PI) / (2 * Math.PI);
        aiCar.userData.progress = (progress + 0.5) % 1.0;
        
        // Assign random speed
        aiCar.userData.aiSpeed = 0.0005 + Math.random() * 0.0003; // Range: 0.0005 to 0.0008

        scene.add(aiCar);
        cars.push(aiCar); // Add AI cars to the race array
    }

    // Event Listeners
    window.addEventListener('resize', onWindowResize, false);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    // Start button listener (assuming DOM element exists)
    const startButton = document.getElementById('start-button');
    if (startButton) {
        startButton.addEventListener('click', startGame);
    }

    // Color selector logic
    const colorOptions = document.querySelectorAll('.color-option');
    colorOptions.forEach(option => {
        option.addEventListener('click', () => {
            // Remove 'selected' from previous option
            colorOptions.forEach(opt => opt.classList.remove('selected'));
            // Add 'selected' to current option
            option.classList.add('selected');
            // Update player car color
            playerCarColor = parseInt(option.dataset.color);
            // Update preview car color
            if (previewCar) {
                previewCar.children[0].material.color.set(playerCarColor); // Assuming body is the first child
            }
        });
    });

    // Set initial selected color
    const initialColorOption = document.querySelector(`.color-option[data-color="${playerCarColor}"]`);
    if (initialColorOption) {
        initialColorOption.classList.add('selected');
    } else {
        // If default color not found, select the first one
            if (colorOptions.length > 0) {
                colorOptions[0].classList.add('selected');
                playerCarColor = parseInt(colorOptions[0].dataset.color);
            }
        }
        
        message.textContent = "Select color and click Start, or press Start if no color options.";
    animate();
}

init();