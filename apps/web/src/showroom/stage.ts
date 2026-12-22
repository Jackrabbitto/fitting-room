import {
  CanvasTexture,
  CircleGeometry,
  DirectionalLight,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  ACESFilmicToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  RingGeometry,
  Scene,
  Spherical,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Bike } from './bike.ts';
import { makeEnvironments, type Environments } from './environment.ts';
import { makeMaterials, type Materials } from './materials.ts';
import { buildRelief, type SkinPlace } from './parts/relief.ts';
import { tyreRadiusMm, type BikeSpec } from './spec.ts';

/*
 * The showroom floor: one bike, lit like a car in a studio, on a dark polished floor that
 * mirrors it. The viewer can walk round it (drag), step closer (pinch or wheel), or be taken to
 * the part they are changing.
 *
 * It draws only when something changes, so a phone left on this page is not kept busy.
 */

export type ViewId =
  'side' | 'quarter' | 'front' | 'rear' | 'cockpit' | 'bars' | 'saddle' | 'frame' | 'drive';

/** What the bike stands in: the dark showroom, or a bright white studio. */
export type Backdrop = 'showroom' | 'white';

/** How much of the canvas the page's own controls cover, in CSS pixels, on each edge. */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const GREEN = '#46e463';
const INK = '#141414';
/** How bright each backdrop is exposed, and how strong its floor shadows and turntable rings are. */
const LOOKS = {
  showroom: { exposure: 0.92, shadow: 1, ring: GREEN, ringStrength: 1 },
  white: { exposure: 0.88, shadow: 0.42, ring: INK, ringStrength: 0.38 },
} as const;
const FOV = 24; // a long lens: the bike's proportions stay true
const FLIGHT_MS = 1150;

interface Look {
  /** Degrees round the bike from the drive side: positive toward the front wheel. */
  turn: number;
  /** Degrees above level. */
  tilt: number;
  target: Vector3;
  /** What must fit in view, in metres: across and up. */
  across: number;
  upward: number;
}

/** A round, soft-edged picture: colour stops from the middle out. */
function softDisc(stops: [number, string][], size = 256): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d')!;
  const g = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, colour] of stops) g.addColorStop(at, colour);
  c.fillStyle = g;
  c.fillRect(0, 0, size, size);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export class Showroom {
  /** How long the last frame took to draw, in milliseconds. */
  lastFrameMs = 0;
  onFrame: ((ms: number) => void) | null = null;

  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.1, 60);
  private readonly controls: OrbitControls;
  private readonly materials: Materials;
  private readonly environments: Environments;
  private readonly bike: Bike;
  private readonly mirror = new Group();
  private readonly shadows: Mesh[] = [];
  private readonly rings: { mesh: Mesh; strength: number }[] = [];
  private floor!: Mesh;
  private pools!: Record<Backdrop, CanvasTexture>;
  private backdrop: Backdrop = 'showroom';
  private finish: BikeSpec['finish'] = 'chrome';
  private shadowBase = [1, 1, 0.5];
  private readonly textures: CanvasTexture[] = [];
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private view: ViewId = 'quarter';
  private flight: {
    from: Spherical;
    to: Spherical;
    fromTarget: Vector3;
    toTarget: Vector3;
    began: number;
  } | null = null;
  private frame = 0;
  private disposed = false;
  private reducedMotion = false;

  constructor(canvas: HTMLCanvasElement, spec: BikeSpec) {
    const renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = ACESFilmicToneMapping; // a film's shoulder: white paint keeps its shading
    renderer.toneMappingExposure = 0.92;
    this.renderer = renderer;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.materials = makeMaterials();
    this.environments = makeEnvironments(renderer);
    this.scene.environment = this.environments.studio;

    // The bike, and its reflection: the same bike, upside down under the floor.
    this.bike = new Bike(this.materials);
    this.scene.add(this.bike.group);
    this.mirror.scale.y = -1;
    this.scene.add(this.mirror);

    // Three lamps for what the room's glow alone leaves flat: a key over the camera's left
    // shoulder, a fill from the right, and one behind to edge the dark parts.
    const lamp = (strength: number, x: number, y: number, z: number) => {
      const light = new DirectionalLight('#ffffff', strength);
      light.position.set(x, y, z);
      this.scene.add(light);
    };
    lamp(1.9, -3.5, 6, 5);
    lamp(0.45, 4.5, 2.2, 5);
    lamp(1.6, 1.5, 3.5, -6);

    // The floor: dark and polished. Close to the bike it lets the reflection through; further out
    // it closes over, then thins away to nothing, so its edge melts into the page behind.
    // In the white studio the same floor is pale, and lets less of the reflection through.
    this.pools = {
      showroom: softDisc(
        [
          [0, 'rgba(10,14,11,0.58)'],
          [0.2, 'rgba(8,12,9,0.8)'],
          [0.42, 'rgba(7,10,8,0.72)'],
          [1, 'rgba(6,9,7,0)'],
        ],
        512,
      ),
      white: softDisc(
        [
          [0, 'rgba(250,249,246,0.8)'],
          [0.2, 'rgba(248,247,243,0.92)'],
          [0.42, 'rgba(246,245,241,0.8)'],
          [1, 'rgba(244,243,239,0)'],
        ],
        512,
      ),
    };
    this.textures.push(this.pools.showroom, this.pools.white);
    this.floor = new Mesh(
      new CircleGeometry(8, 96),
      new MeshBasicMaterial({
        map: this.pools.showroom,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.renderOrder = 1;
    this.scene.add(this.floor);

    // A turntable's rings on the floor, in the Studio's green.
    for (const [radius, width, strength] of [
      [1.16, 0.0035, 0.5],
      [1.2, 0.0012, 0.32],
      [2.1, 0.0012, 0.16],
    ]) {
      const ring = new Mesh(
        new RingGeometry(radius, radius + width, 160),
        new MeshBasicMaterial({
          color: GREEN,
          transparent: true,
          opacity: strength,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.001;
      ring.renderOrder = 3;
      this.scene.add(ring);
      this.rings.push({ mesh: ring, strength });
    }

    // Soft shadows where the tyres meet the floor, and a faint one under the bike.
    const shade = softDisc([
      [0, 'rgba(0,0,0,0.9)'],
      [0.5, 'rgba(0,0,0,0.42)'],
      [1, 'rgba(0,0,0,0)'],
    ]);
    this.textures.push(shade);
    for (let i = 0; i < 3; i++) {
      const shadow = new Mesh(
        new PlaneGeometry(1, 1),
        new MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false }),
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.0015;
      shadow.renderOrder = 4;
      this.scene.add(shadow);
      this.shadows.push(shadow);
    }

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.rotateSpeed = 0.55;
    this.controls.zoomSpeed = 0.7;
    this.controls.minPolarAngle = MathUtils.degToRad(52);
    this.controls.maxPolarAngle = MathUtils.degToRad(89.2); // never under the floor
    this.controls.addEventListener('change', () => this.invalidate());
    this.controls.addEventListener('start', () => {
      this.flight = null; // the visitor's hand outranks a camera move
    });

    this.setSpec(spec);
    this.resize();
    this.lookFrom(this.view, true);
  }

  /**
   * Gives the bike its maker's look: a photo of it, made solid. `null` takes it off again. The
   * skin fits one frame size, the one photographed, and is remade when the tyres change the
   * room it must leave them.
   */
  setSkin(skin: { image: HTMLImageElement; place: SkinPlace } | null) {
    this.skin = skin;
    this.dress();
    this.mirror.clear();
    this.mirror.add(this.bike.group.clone(true));
    this.invalidate();
  }

  private skin: { image: HTMLImageElement; place: SkinPlace } | null = null;
  private dressedFor = '';

  private dress() {
    const spec = this.shown;
    if (!this.skin || !spec) {
      if (this.bike.skinned) this.bike.setSkin(null);
      this.dressedFor = '';
      return;
    }
    const key = `${spec.bike}|${spec.size}|${spec.tyreWidthMm}`;
    if (key === this.dressedFor && this.bike.skinned) return;
    this.bike.setSkin(
      buildRelief(this.skin.image, this.skin.place, this.bike.skeleton, tyreRadiusMm(spec.tyreWidthMm)),
    );
    this.dressedFor = key;
  }

  private shown: BikeSpec | null = null;

  /** Shows a bike. Cheap when only a colour changed. */
  setSpec(spec: BikeSpec) {
    const reshaped = this.bike.update(spec);
    this.shown = spec;
    this.dress();
    this.finish = spec.finish;
    this.light();
    if (reshaped) {
      // Refresh the reflection: a copy that shares every shape and material.
      this.mirror.clear();
      this.mirror.add(this.bike.group.clone(true));
      const half = this.bike.skeleton.wheelbaseMm / 2000;
      const place = (i: number, x: number, w: number, d: number) => {
        this.shadows[i].position.x = x;
        this.shadows[i].scale.set(w, d, 1);
      };
      place(0, -half, 0.52, 0.2);
      place(1, half, 0.52, 0.2);
      place(2, 0, half * 2 + 0.7, 0.42);
      // Keep the limits and the current view honest for the new size.
      this.controls.minDistance = 1.2;
      this.controls.maxDistance = 14;
    }
    this.invalidate();
  }

  /** Stands the bike in the dark showroom or the white studio. */
  setBackdrop(backdrop: Backdrop) {
    if (backdrop === this.backdrop) return;
    this.backdrop = backdrop;
    this.light();
    this.invalidate();
  }

  /** Sets the room's light, floor and shadows for the backdrop and the finish in use. */
  private light() {
    const look = LOOKS[this.backdrop];
    // Chrome mirrors Bonk's chequered room in the dark showroom. In the white studio everything
    // mirrors the white room, or the bike would not belong to the page it stands on.
    this.scene.environment =
      this.backdrop === 'white'
        ? this.environments.white
        : this.finish === 'chrome'
          ? this.environments.chrome
          : this.environments.studio;
    this.renderer.toneMappingExposure = look.exposure;
    (this.floor.material as MeshBasicMaterial).map = this.pools[this.backdrop];
    this.shadows.forEach((shadow, i) => {
      (shadow.material as MeshBasicMaterial).opacity = this.shadowBase[i] * look.shadow;
    });
    for (const ring of this.rings) {
      const material = ring.mesh.material as MeshBasicMaterial;
      material.color.set(look.ring);
      material.opacity = ring.strength * look.ringStrength;
    }
  }

  /** Tells the showroom which part of its canvas the page's controls leave free. */
  setInsets(insets: Insets) {
    const same = (Object.keys(insets) as (keyof Insets)[]).every(
      (k) => Math.abs(insets[k] - this.insets[k]) < 0.5,
    );
    if (same) return;
    this.insets = { ...insets };
    this.applyOffset();
    this.lookFrom(this.view, true);
  }

  resize() {
    const canvas = this.renderer.domElement;
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.applyOffset();
    this.camera.updateProjectionMatrix();
    this.lookFrom(this.view, true);
  }

  /** Moves the camera to a view: at once, or as a flight. */
  lookFrom(view: ViewId, atOnce = false) {
    this.view = view;
    const look = this.lookOf(view);
    const canvas = this.renderer.domElement;
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    const freeW = Math.max(40, w - this.insets.left - this.insets.right);
    const freeH = Math.max(40, h - this.insets.top - this.insets.bottom);
    // Far enough back that the look fits the free part of the canvas, with a little air.
    const perMetre = Math.min((freeW * 0.88) / look.across, (freeH * 0.84) / look.upward);
    const distance = h / perMetre / (2 * Math.tan(MathUtils.degToRad(FOV / 2)));
    const to = new Spherical(distance, MathUtils.degToRad(90 - look.tilt), MathUtils.degToRad(look.turn));
    if (atOnce || this.reducedMotion) {
      this.flight = null;
      this.controls.target.copy(look.target);
      this.camera.position.setFromSpherical(to).add(look.target);
      this.controls.update();
    } else {
      const from = new Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target));
      // take the short way round
      while (to.theta - from.theta > Math.PI) to.theta -= Math.PI * 2;
      while (to.theta - from.theta < -Math.PI) to.theta += Math.PI * 2;
      this.flight = {
        from,
        to,
        fromTarget: this.controls.target.clone(),
        toTarget: look.target.clone(),
        began: performance.now(),
      };
    }
    this.invalidate();
  }

  private lookOf(view: ViewId): Look {
    const marks = this.bike.landmarks;
    // What the whole bike takes up across the picture, seen from a turn: its length side on,
    // little more than its bars head on.
    const whole = (turn: number, tilt: number): Look => {
      const a = MathUtils.degToRad(turn);
      return {
        turn,
        tilt,
        target: marks.centre.clone(),
        across: Math.abs(Math.cos(a)) * marks.length + Math.abs(Math.sin(a)) * 0.66,
        upward: marks.height,
      };
    };
    switch (view) {
      case 'side':
        return whole(0, 3);
      case 'quarter':
        return whole(34, 9);
      case 'front':
        return whole(83, 5); // all but head on: a hint of the drive side keeps the bike readable
      case 'rear':
        return whole(-83, 6);
      case 'cockpit':
        return { turn: 26, tilt: 14, target: marks.bar.clone(), across: 0.78, upward: 0.6 };
      case 'bars':
        return { turn: 80, tilt: 10, target: marks.bar.clone(), across: 0.74, upward: 0.56 };
      case 'saddle':
        return { turn: -18, tilt: 12, target: marks.saddle.clone(), across: 0.8, upward: 0.6 };
      case 'frame':
        return { turn: 8, tilt: 6, target: marks.triangle.clone(), across: 1.15, upward: 0.86 };
      case 'drive':
        return { turn: 14, tilt: 5, target: marks.drive.clone(), across: 1.02, upward: 0.7 };
    }
  }

  /** Shifts the picture so the bike sits in the middle of the free part of the canvas. */
  private applyOffset() {
    const canvas = this.renderer.domElement;
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    const dx = (this.insets.left - this.insets.right) / 2;
    const dy = (this.insets.top - this.insets.bottom) / 2;
    if (dx || dy) this.camera.setViewOffset(w, h, -dx, -dy, w, h);
    else this.camera.clearViewOffset();
  }

  private invalidate() {
    if (this.frame || this.disposed) return;
    this.frame = requestAnimationFrame(this.draw);
  }

  private readonly draw = (now: number) => {
    this.frame = 0;
    if (this.disposed) return;
    const began = performance.now();
    let moving: boolean;
    if (this.flight) {
      const f = this.flight;
      const t = Math.min(1, (now - f.began) / FLIGHT_MS);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; // ease in and out
      const s = new Spherical(
        MathUtils.lerp(f.from.radius, f.to.radius, e),
        MathUtils.lerp(f.from.phi, f.to.phi, e),
        MathUtils.lerp(f.from.theta, f.to.theta, e),
      );
      this.controls.target.lerpVectors(f.fromTarget, f.toTarget, e);
      this.camera.position.setFromSpherical(s).add(this.controls.target);
      this.camera.lookAt(this.controls.target);
      if (t >= 1) this.flight = null;
      moving = true;
    } else {
      moving = this.controls.update(); // true while a drag is still gliding to rest
    }
    this.renderer.render(this.scene, this.camera);
    this.lastFrameMs = performance.now() - began;
    this.onFrame?.(this.lastFrameMs);
    if (moving) this.invalidate();
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.controls.dispose();
    this.bike.dispose();
    this.materials.dispose();
    this.environments.dispose();
    for (const t of this.textures) t.dispose();
    this.renderer.dispose();
  }
}
