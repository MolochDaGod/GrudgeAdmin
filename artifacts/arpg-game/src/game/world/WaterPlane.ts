/**
 * Animated water plane that covers the entire world at sea level (y = 0).
 *
 * Uses a ShaderMaterial with scrolling normal ripples and fresnel opacity
 * so you can see the underwater terrain through shallow areas.
 */

import * as THREE from 'three';
import { WORLD_SIZE } from './WorldGen';

// Simple scrolling wave shader — no external textures needed
const VERT = /* glsl */`
varying vec2 vUV;
varying vec3 vWorld;
void main() {
  vUV = uv;
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG = /* glsl */`
uniform float uTime;
uniform vec3  uCamPos;
varying vec2  vUV;
varying vec3  vWorld;

float wave(vec2 p, vec2 dir, float freq, float speed, float phase) {
  return sin(dot(p, dir) * freq + uTime * speed + phase);
}

void main() {
  vec2 p  = vUV * 80.0;  // tile over the water
  float w = wave(p, normalize(vec2(1.0, 0.6)), 1.0, 0.6, 0.0)
           * 0.4
           + wave(p, normalize(vec2(-0.7, 1.0)), 1.5, 0.9, 1.2)
           * 0.3
           + wave(p, normalize(vec2(0.4, -1.0)), 2.3, 1.3, 2.4)
           * 0.15;
  w = w * 0.5 + 0.5;   // 0..1

  // Deep vs shallow colour
  vec3 deepColor    = vec3(0.04, 0.14, 0.32);
  vec3 shallowColor = vec3(0.10, 0.30, 0.50);
  vec3 foamColor    = vec3(0.70, 0.82, 0.90);

  vec3 col = mix(deepColor, shallowColor, w);
  // Subtle foam at crests
  col = mix(col, foamColor, smoothstep(0.72, 0.80, w) * 0.25);

  // Fresnel-like edge transparency
  vec3 camDir = normalize(uCamPos - vWorld);
  float fringe = 1.0 - abs(camDir.y);
  float alpha  = 0.72 + fringe * 0.14;

  gl_FragColor = vec4(col, alpha);
}
`;

export class WaterPlane {
  private scene: THREE.Scene;
  private mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    this.mat = new THREE.ShaderMaterial({
      vertexShader:   VERT,
      fragmentShader: FRAG,
      transparent:    true,
      side:           THREE.FrontSide,
      depthWrite:     false,
      uniforms: {
        uTime:   { value: 0 },
        uCamPos: { value: new THREE.Vector3() },
      },
    });

    // Large plane — covers the whole world plus a buffer
    const geo  = new THREE.PlaneGeometry(WORLD_SIZE + 200, WORLD_SIZE + 200, 1, 1);
    this.mesh  = new THREE.Mesh(geo, this.mat);
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.y = -0.15;   // slightly below y=0 so beach edges don't z-fight
    this.mesh.renderOrder = 1;      // render after opaque terrain
    scene.add(this.mesh);
  }

  update(time: number, camPos: THREE.Vector3) {
    this.mat.uniforms.uTime.value   = time;
    this.mat.uniforms.uCamPos.value.copy(camPos);
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
