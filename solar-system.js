import * as THREE from './vendor/three.module.min.js';

export function initSolarSystem({ solarSystem, viewport, celestialItems, reducedMotion }) {
  const host = document.getElementById('scene-host');
  const toggle = document.getElementById('motion-toggle');
  const status = document.getElementById('motion-status');
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-6.4, 6.4, 5, -5, .1, 80);
  camera.position.set(0, 12, 9);
  camera.lookAt(0, 0, 0);
  scene.add(new THREE.HemisphereLight(0xe4edff, 0x22243b, 2.8));
  const key = new THREE.DirectionalLight(0xfff1d6, 3.2);
  key.position.set(-4, 7, 5);
  scene.add(key);
  const sunLight = new THREE.PointLight(0xffc77c, 12, 12, 1.5);
  sunLight.position.set(0, 1, 0);
  scene.add(sunLight);

  function ring(radius, color, opacity = 1) {
    const points = Array.from({ length: 161 }, (_, i) => {
      const angle = i / 160 * Math.PI * 2;
      return new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    });
    return new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity }));
  }

  const specs = [
    { radius: 0, size: .67, color: 0xffd17d, phase: 0, speed: 0 },
    { radius: 2.35, size: .32, color: 0x85dbcb, phase: 2.7, speed: .14 },
    { radius: 3.55, size: .38, color: 0xb49bf2, phase: 5.3, speed: .10 },
    { radius: 4.85, size: .27, color: 0xff927d, phase: .4, speed: .075 },
  ];
  const bodies = specs.map((spec, i) => {
    const group = new THREE.Group();
    const material = new THREE.MeshStandardMaterial({ color: spec.color, roughness: .85,
      flatShading: true, ...(i === 0 ? { emissive: 0xffb852, emissiveIntensity: .55 } : {}) });
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(spec.size, i === 0 ? 2 : 1), material);
    group.add(mesh);
    scene.add(group);
    let orbit;
    if (spec.radius) {
      orbit = ring(spec.radius, 0x8b96af, .22);
      scene.add(orbit);
    }
    if (i === 2) {
      const band = new THREE.Mesh(new THREE.RingGeometry(.51, .66, 64),
        new THREE.MeshBasicMaterial({ color: 0xc3adf5, side: THREE.DoubleSide, transparent: true, opacity: .65 }));
      band.rotation.x = -Math.PI / 2 + .25;
      band.rotation.y = -.35;
      group.add(band);
    }
    const selection = ring(spec.size + .15, spec.color, .75);
    group.add(selection);
    return { ...spec, group, mesh, orbit, selection, button: celestialItems[i] };
  });

  // A sparse, graphic belt gives the system scale without realistic textures.
  const dustPoints = [];
  for (let i = 0; i < 100; i++) {
    const angle = i * 2.39996;
    const radius = 4.13 + Math.sin(i * 7.1) * .16;
    dustPoints.push(Math.cos(angle) * radius, Math.sin(i) * .04, Math.sin(angle) * radius);
  }
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute('position', new THREE.Float32BufferAttribute(dustPoints, 3));
  scene.add(new THREE.Points(dustGeometry, new THREE.PointsMaterial({ color: 0x697384, size: .025, transparent: true, opacity: .5 })));

  let width = 1, height = 1;
  let hovering = false, targeted = false, keyboardFocus = false, touching = false;
  let paused = false, speed = reducedMotion.matches ? 0 : 1;
  let previousTime = null;
  let onScreen = true;
  const projected = new THREE.Vector3();

  function setStatus(text) {
    if (status.textContent !== text) status.textContent = text;
  }
  function updateControls() {
    toggle.setAttribute('aria-pressed', String(paused));
    toggle.textContent = reducedMotion.matches ? 'Motion disabled' : paused ? 'Resume motion' : 'Pause motion';
    toggle.disabled = reducedMotion.matches;
    setStatus(reducedMotion.matches ? 'Reduced motion · still view' : paused ? 'Motion paused' :
      targeted || keyboardFocus || touching ? 'In focus · motion held' : hovering ? 'Slow orbit · 10% speed' : 'Orbital motion');
  }
  function resize() {
    width = host.clientWidth;
    height = host.clientHeight;
    if (!width || !height) return;
    // Fit the outer orbit and its labels in both wide and narrow viewports.
    const halfWidth = Math.max(5.7, 5 * width / height);
    const halfHeight = halfWidth * height / width;
    camera.left = -halfWidth;
    camera.right = halfWidth;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    render(0);
  }
  function render(delta) {
    for (const body of bodies) {
      body.phase += delta * body.speed;
      body.group.position.set(Math.cos(body.phase) * body.radius, 0, Math.sin(body.phase) * body.radius);
      body.mesh.rotation.y += delta * .12;
      const selected = body.button.classList.contains('is-selected');
      body.selection.visible = selected || body.button.matches(':hover, :focus-visible');
      if (body.orbit) {
        body.orbit.material.opacity = selected ? .5 : .2;
        body.orbit.material.color.set(selected ? body.color : 0x8b96af);
      }
      body.group.updateMatrixWorld();
      projected.copy(body.group.position).project(camera);
      body.button.style.left = `${(projected.x + 1) * width / 2}px`;
      body.button.style.top = `${(1 - projected.y) * height / 2}px`;
      const hitSize = Math.max(44, body.size / (camera.right - camera.left) * width * 2 + 14);
      body.button.style.width = `${hitSize}px`;
      body.button.style.height = `${hitSize}px`;
      body.button.style.zIndex = String(Math.round(50 - projected.z * 10));
      body.button.classList.toggle('label-above', body.radius > 0 && Math.sin(body.phase) < -.25);
    }
    renderer.render(scene, camera);
  }
  viewport.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'touch') hovering = true;
    updateControls();
  });
  viewport.addEventListener('pointerleave', () => { hovering = false; targeted = false; updateControls(); });
  celestialItems.forEach((button) => {
    button.addEventListener('pointerenter', (event) => { if (event.pointerType !== 'touch') targeted = true; updateControls(); });
    button.addEventListener('pointerleave', () => { targeted = false; updateControls(); });
  });
  viewport.addEventListener('focusin', (event) => { keyboardFocus = event.target.matches(':focus-visible'); updateControls(); });
  viewport.addEventListener('focusout', (event) => {
    if (!viewport.contains(event.relatedTarget)) keyboardFocus = false;
    updateControls();
  });
  viewport.addEventListener('pointerdown', (event) => { if (event.pointerType === 'touch') touching = true; updateControls(); });
  const releaseTouch = () => { touching = false; updateControls(); };
  window.addEventListener('pointerup', releaseTouch);
  window.addEventListener('pointercancel', releaseTouch);
  toggle.addEventListener('click', () => { paused = !paused; updateControls(); });
  reducedMotion.addEventListener('change', () => { speed = reducedMotion.matches ? 0 : 1; updateControls(); });
  renderer.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    renderer.setAnimationLoop(null);
    solarSystem.classList.remove('has-webgl');
    toggle.hidden = true;
    setStatus('Static view · select a planet');
  });
  const observer = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; previousTime = null; });
  observer.observe(viewport);
  new ResizeObserver(resize).observe(host);
  resize();
  solarSystem.classList.add('has-webgl');
  updateControls();
  renderer.setAnimationLoop((time) => {
    const delta = previousTime === null ? 0 : Math.min((time - previousTime) / 1000, .05);
    previousTime = time;
    if (document.hidden || !onScreen) return;
    const hold = reducedMotion.matches || paused || targeted || keyboardFocus || touching;
    const targetSpeed = hold ? 0 : hovering ? .1 : 1;
    // Hold instantly on a hit target; ease the slowdown over the surrounding space.
    speed = hold ? 0 : THREE.MathUtils.lerp(speed, targetSpeed, 1 - Math.exp(-delta * 7));
    render(delta * speed);
  });
}
