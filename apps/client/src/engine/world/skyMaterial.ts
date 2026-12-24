import { BackSide, Color, ShaderMaterial, Vector3 } from 'three';
import { worldTime } from './clock';

/** Небо: градиент от горизонта к зениту, солнце или луна и медленные облака. */
export const createSkyMaterial = (): ShaderMaterial =>
  new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      worldTime,
      horizon: { value: new Color() },
      zenith: { value: new Color() },
      cloud: { value: new Color() },
      sunColor: { value: new Color() },
      sunDirection: { value: new Vector3(0, 1, 0) },
      cloudiness: { value: 0.5 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float worldTime, cloudiness;
      uniform vec3 horizon, zenith, cloud, sunColor, sunDirection;
      varying vec3 vDirection;

      float hash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }

      void main() {
        vec3 direction = normalize(vDirection);
        float height = max(direction.y, 0.0);
        vec3 color = mix(horizon, zenith, pow(smoothstep(0.0, 0.75, height), 0.75));

        vec2 at = direction.xz / (height + 0.18) * 1.6 + worldTime * 0.004;
        float cover = 0.0;
        float amplitude = 0.5;
        for (int i = 0; i < 4; i++) {
          cover += noise(at) * amplitude;
          at *= 2.1;
          amplitude *= 0.5;
        }
        float clouds = smoothstep(1.0 - cloudiness, 1.25 - cloudiness, cover + 0.08) * smoothstep(0.02, 0.22, height);
        color = mix(color, cloud, clouds * 0.75);

        float toSun = max(dot(direction, sunDirection), 0.0);
        color += sunColor * (smoothstep(0.9994, 0.9998, toSun) * 2.0 + pow(toSun, 220.0) * 0.35 + pow(toSun, 8.0) * 0.08);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
