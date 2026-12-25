precision highp float;

uniform sampler2D uDayMap;
uniform sampler2D uNightMap;
uniform vec3 uLightDir;
uniform float uNightDayFill;

varying vec2 vUv;
varying vec3 vNormal;

void main() {
  float light = dot(normalize(vNormal), normalize(uLightDir));

  // Smooth terminator
  float blend = smoothstep(-0.2, 0.2, light);

  vec3 dayColor = texture2D(uDayMap, vUv).rgb;
  vec3 nightColor = texture2D(uNightMap, vUv).rgb;

  // The day texture, attenuated, under the city lights on the night side (a dark blue night).
  vec3 color = mix(nightColor + dayColor * uNightDayFill, dayColor, blend);

  gl_FragColor = vec4(color, 1.0);
  //gl_FragColor = vec4(normalize(uLightDir) * 0.5 + 0.5, 1.0);
}
