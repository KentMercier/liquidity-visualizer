import * as THREE from 'three';

// 1. Scene, Camera (Moved closer to enlarge the visualization), Renderer
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 0, 11); 

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.getElementById('app').appendChild(renderer.domElement);

// Lighting & Stars
scene.add(new THREE.AmbientLight(0xffffff, 0.4));
const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
dirLight.position.set(5, 15, 10);
scene.add(dirLight);

const starGeo = new THREE.BufferGeometry();
const starPos = new Float32Array(800 * 3);
for(let i=0; i<2400; i++) starPos[i] = (Math.random() - 0.5) * 100;
starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({color: 0x444466, size: 0.15})));

// 2. Base Globe 
const globeRadius = 5;
const baseGlobe = new THREE.Mesh(
    new THREE.SphereGeometry(globeRadius, 40, 40),
    new THREE.MeshBasicMaterial({ color: 0x444477, wireframe: true, transparent: true, opacity: 0.25 })
);
scene.add(baseGlobe); 

// 3. HTML Labels Container Enforcement (Prevents invisible blocks from capturing mouse clicks)
let labelsContainer = document.getElementById('labels-container');
if (!labelsContainer) {
    labelsContainer = document.createElement('div');
    labelsContainer.id = 'labels-container';
    document.body.appendChild(labelsContainer);
}
labelsContainer.setAttribute("style", "position: absolute; top: 0; left: 0; width: 100vw; height: 100vh; pointer-events: none; z-index: 5; overflow: hidden;");

// 4. Data Setup & Asset Definitions
const continentsData = [
    { id: 'treasuries', name: 'Treasury Bonds', lat: 40, lng: -60, color: 0x223388, size: 0.7 },
    { id: 'corporate', name: 'Corporate Credit', lat: 25, lng: -20, color: 0x4477aa, size: 0.65 },
    { id: 'equities', name: 'Global Equities', lat: 10, lng: 35, color: 0x33aacc, size: 0.75 },
    { id: 'realestate', name: 'Real Estate', lat: -15, lng: 60, color: 0xb055cc, size: 0.6 },
    { id: 'commodities', name: 'Commodities', lat: 5, lng: -110, color: 0xeebb22, size: 0.65 },
    { id: 'crypto', name: 'Digital Assets', lat: 45, lng: 110, color: 0xff6622, size: 0.45 },
    { id: 'cash', name: 'Cash Reserves', lat: -35, lng: -10, color: 0x44aa88, size: 0.55 }
];

const pipelinesData = [
    { from: 'treasuries', to: 'equities', color: 0xffcc00 }, 
    { from: 'cash', to: 'crypto', color: 0xff4411 }, 
    { from: 'equities', to: 'cash', color: 0x3388ff },
    { from: 'commodities', to: 'equities', color: 0xeedd33 }, 
    { from: 'cash', to: 'realestate', color: 0xcc55ff }, 
    { from: 'treasuries', to: 'corporate', color: 0x55aaee }, 
    { from: 'corporate', to: 'equities', color: 0x33ffaa }
];

const continentPositions = {};
const interactableContinents = [];
const labelsArray = [];
const particlesArray = [];

function latLngToVector3(lat, lng, radius) {
    const phi = (90 - lat) * (Math.PI / 180);
    const theta = (lng + 180) * (Math.PI / 180);
    return new THREE.Vector3(-(radius * Math.sin(phi) * Math.sin(theta)), radius * Math.cos(phi), radius * Math.sin(phi) * Math.cos(theta));
}

// Build Continents (Placed OUTSIDE the large globe)
continentsData.forEach(data => {
    const pos = latLngToVector3(data.lat, data.lng, globeRadius + (data.size * 0.5));
    continentPositions[data.id] = pos;
    
    const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(data.size, 32, 32),
        new THREE.MeshPhongMaterial({ color: data.color, emissive: data.color, emissiveIntensity: 0.5 })
    );
    mesh.position.copy(pos);
    mesh.userData = { id: data.id };
    baseGlobe.add(mesh);
    interactableContinents.push(mesh);
    
    const div = document.createElement('div');
    div.className = 'continent-label';
    div.innerText = data.name;
    labelsContainer.appendChild(div);
    labelsArray.push({ element: div, pos3D: pos, id: data.id, isRate: false });
});

// Build Pipelines
pipelinesData.forEach(pipe => {
    const start = continentPositions[pipe.from];
    const end = continentPositions[pipe.to];
    const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5).normalize().multiplyScalar(globeRadius + 1.8);
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    
    for (let i = 0; i < 60; i++) {
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), new THREE.MeshBasicMaterial({ color: pipe.color, transparent: true, opacity: 0.8 }));
        baseGlobe.add(mesh);
        particlesArray.push({ mesh, curve, progress: Math.random(), from: pipe.from, to: pipe.to, speed: 0.002 });
    }
    
    const rateDiv = document.createElement('div');
    rateDiv.className = 'rate-label';
    rateDiv.innerText = '0B / Day';
    labelsContainer.appendChild(rateDiv);
    labelsArray.push({ element: rateDiv, pos3D: curve.getPointAt(0.5), isRate: true, from: pipe.from, to: pipe.to });
});

// 5. Data Synchronization for Transfer Rates
async function updateMarketData() {
    try {
        const res = await fetch('/macro_state.json');
        if (!res.ok) return;
        const data = await res.json();
        
        const activeEl = document.querySelector('.timeline-controls button.active');
        const activeBtn = activeEl ? activeEl.innerText : 'Day';
        const dur = { 'Day': 1, 'Week': 7, 'Month': 30, 'Year': 365 }[activeBtn] || 1;
        
        data.pipelines.forEach(lp => {
            particlesArray.forEach(p => { 
                if(p.from === lp.from && p.to === lp.to) p.speed = (Math.abs(lp.velocity) * 0.002) + 0.001; 
            });
            labelsArray.forEach(l => { 
                if(l.isRate && l.from === lp.from && l.to === lp.to) {
                    l.element.innerText = `${(Math.abs(lp.velocity) * 8.5 * dur).toFixed(1)}B / ${activeBtn}`; 
                }
            });
        });
    } catch(e) {
        console.log("Using default speeds until JSON loads.");
    }
}
updateMarketData();

document.querySelectorAll('.timeline-controls button').forEach(b => {
    b.addEventListener('click', (e) => {
        document.querySelectorAll('.timeline-controls button').forEach(btn => btn.classList.remove('active'));
        e.target.classList.add('active');
        updateMarketData();
    });
});

// 6. Interaction Handlers (3D and Menu)
function applyIsolation(id) {
    interactableContinents.forEach(m => m.material.opacity = (m.userData.id === id) ? 1.0 : 0.15);
    labelsArray.forEach(l => {
        if (l.isRate) {
            l.element.style.display = (l.from === id || l.to === id) ? 'block' : 'none';
        } else {
            l.element.style.display = (l.id === id) ? 'block' : 'none';
        }
    });
    particlesArray.forEach(p => p.mesh.visible = (p.from === id || p.to === id));
}

function resetIsolation() {
    interactableContinents.forEach(m => m.material.opacity = 0.95);
    labelsArray.forEach(l => l.element.style.display = 'block');
    particlesArray.forEach(p => p.mesh.visible = true);
}

document.querySelectorAll('.legend-item').forEach(item => {
    item.addEventListener('click', () => {
        const id = item.getAttribute('data-id');
        if (id) applyIsolation(id);
    });
});

let isDragging = false;
let hasMoved = false;
let prevMouse = { x: 0, y: 0 };

window.addEventListener('mousedown', (e) => { 
    if (e.target.closest('#ui-panel')) return;
    isDragging = true; 
    hasMoved = false;
    prevMouse = { x: e.clientX, y: e.clientY }; 
});

window.addEventListener('mousemove', (e) => { 
    if (isDragging) { 
        hasMoved = true;
        baseGlobe.rotation.y += (e.clientX - prevMouse.x) * 0.005; 
        baseGlobe.rotation.x += (e.clientY - prevMouse.y) * 0.005; 
        prevMouse = { x: e.clientX, y: e.clientY }; 
    } 
});

window.addEventListener('mouseup', (e) => {
    if (!isDragging) return;
    isDragging = false;
    
    // Only isolate a sphere if it was a distinct click, not a rotation drag
    if (!hasMoved) {
        const raycaster = new THREE.Raycaster();
        const mouseVec = new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
        raycaster.setFromCamera(mouseVec, camera);
        const hits = raycaster.intersectObjects(interactableContinents);
        
        if (hits.length > 0) {
            applyIsolation(hits[0].object.userData.id);
        } else {
            resetIsolation();
        }
    }
});

// Window resize handler
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

// 7. Animation Loop
function animate() {
    requestAnimationFrame(animate);
    
    if (!isDragging) baseGlobe.rotation.y += 0.0005;

    particlesArray.forEach(p => { 
        p.progress += p.speed; 
        if (p.progress > 1) p.progress = 0; 
        p.mesh.position.copy(p.curve.getPointAt(p.progress)); 
    });
    
    labelsArray.forEach(l => {
        const pos = new THREE.Vector3().copy(l.pos3D).applyMatrix4(baseGlobe.matrixWorld);
        const dot = pos.clone().normalize().dot(camera.position.clone().normalize());
        
        // Hide text when it rotates behind the globe
        l.element.style.opacity = (dot < -0.1) ? '0' : '1';
        
        pos.project(camera);
        l.element.style.left = `${(pos.x * 0.5 + 0.5) * window.innerWidth}px`;
        l.element.style.top = `${(-(pos.y * 0.5) + 0.5) * window.innerHeight}px`;
    });
    
    renderer.render(scene, camera);
}
animate();