import {
  BackSide,
  BoxGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  PlaneGeometry,
  PMREMGenerator,
  RepeatWrapping,
  Scene,
  SRGBColorSpace,
  Vector3,
  type Texture,
  type WebGLRenderer,
} from 'three';

/*
 * The studio the bike stands in, as light. Nothing here is seen directly: these are the soft
 * boxes and strips that paint and carbon reflect, the way a car is lit for a showroom picture.
 * Long lights make long, clean highlights down a tube.
 *
 * Two rooms are made. The plain studio lights every finish but chrome. Chrome mirrors Bonk's own
 * room instead: a chequered floor, a gridded window, and the logo's blue and pink light.
 */

const LOGO_BLUE = '#2e40ff';
const LOGO_PINK = '#c80cfb';

function lights(scene: Scene, accent: number) {
  const panel = (
    w: number,
    h: number,
    colour: string,
    strength: number,
    position: [number, number, number],
    facing: [number, number, number] = [0, 0.9, 0],
  ) => {
    const material = new MeshBasicMaterial({
      color: new Color(colour).multiplyScalar(strength),
      side: DoubleSide,
    });
    const mesh = new Mesh(new PlaneGeometry(w, h), material);
    mesh.position.set(...position);
    mesh.lookAt(new Vector3(...facing));
    scene.add(mesh);
  };
  panel(8, 3.6, '#ffffff', 6, [0, 5.4, 0.6], [0, 0, 0.2]); // the big soft box overhead
  panel(14, 1.1, '#ffffff', 7, [0, 3.6, 8]); // a long light over the camera: the bright line down every tube
  panel(14, 2.4, '#ffffff', 0.35, [0, 1.2, 9]); // ...and a faint fill under it, so nothing goes to black
  panel(0.6, 5.4, '#ffffff', 15, [-5.8, 2.4, 3.4]); // two tall strips, front left and right
  panel(0.6, 5.4, '#ffffff', 15, [5.8, 2.4, 3.4]);
  panel(0.5, 5, '#ffffff', 13, [-5.2, 2.2, -4.6]); // two more behind, to edge the tyres and the saddle
  panel(0.5, 5, '#ffffff', 13, [5.2, 2.2, -4.6]);
  panel(10, 0.5, '#ffffff', 8, [0, 3.8, -7.5]); // a rim light along the back
  if (accent > 0) {
    panel(2.4, 2.4, LOGO_BLUE, accent, [-8.5, 1.5, -1.5]); // the logo's light, off to the sides
    panel(2.4, 2.4, LOGO_PINK, accent * 0.8, [8.5, 1.5, -1.5]);
  }
}

function chequer(light: string, dark: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2;
  const c = canvas.getContext('2d')!;
  c.fillStyle = dark;
  c.fillRect(0, 0, 2, 2);
  c.fillStyle = light;
  c.fillRect(0, 0, 1, 1);
  c.fillRect(1, 1, 1, 1);
  const texture = new CanvasTexture(canvas);
  texture.magFilter = NearestFilter;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

type Room = 'studio' | 'chrome' | 'white';

function room(kind: Room): Scene {
  const scene = new Scene();
  // The white studio is a bright box whose walls are themselves a soft light. Its floor is kept
  // darker than the page shows it, so that chrome has something dark to mirror and still reads
  // as metal.
  const wallColour =
    kind === 'white'
      ? new Color('#ffffff').multiplyScalar(0.85)
      : new Color(kind === 'chrome' ? '#101411' : '#060907');
  const walls = new Mesh(
    new BoxGeometry(26, 13, 26),
    new MeshBasicMaterial({ color: wallColour, side: BackSide }),
  );
  walls.position.y = 6;
  scene.add(walls);

  const floorMaterial = new MeshBasicMaterial({
    color: kind === 'white' ? new Color('#ffffff').multiplyScalar(0.22) : '#0b0f0c',
  });
  if (kind === 'chrome') {
    const squares = chequer('#e9ebe6', '#0a0c0b');
    squares.repeat.set(13, 13);
    floorMaterial.map = squares;
    floorMaterial.color.set('#ffffff');
  }
  const floor = new Mesh(new PlaneGeometry(26, 26), floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.02;
  scene.add(floor);

  lights(scene, kind === 'chrome' ? 9 : kind === 'white' ? 0 : 3.5);

  if (kind === 'chrome') {
    // the gridded window the logo mirrors: bright panes behind the camera's shoulder
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 5; col++) {
        const pane = new Mesh(
          new PlaneGeometry(1.1, 1.1),
          new MeshBasicMaterial({ color: new Color('#ffffff').multiplyScalar(5), side: DoubleSide }),
        );
        pane.position.set(-3 + col * 1.3, 2.2 + row * 1.3, 9.5);
        scene.add(pane);
      }
    }
  }
  return scene;
}

function disposeScene(scene: Scene) {
  scene.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    const material = mesh.material as MeshBasicMaterial;
    material.map?.dispose();
    material.dispose();
  });
}

export interface Environments {
  studio: Texture;
  chrome: Texture;
  white: Texture;
  dispose(): void;
}

export function makeEnvironments(renderer: WebGLRenderer): Environments {
  const pmrem = new PMREMGenerator(renderer);
  const bake = (kind: Room) => {
    const scene = room(kind);
    const target = pmrem.fromScene(scene, 0.02, 0.1, 60);
    disposeScene(scene);
    return target;
  };
  const studio = bake('studio');
  const chrome = bake('chrome');
  const white = bake('white');
  pmrem.dispose();
  return {
    studio: studio.texture,
    chrome: chrome.texture,
    white: white.texture,
    dispose() {
      studio.dispose();
      chrome.dispose();
      white.dispose();
    },
  };
}
