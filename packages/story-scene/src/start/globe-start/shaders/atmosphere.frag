// src/shaders/atmosphere.frag
varying vec3 vNormal;
varying vec3 vWorldPos;
uniform vec3 uCameraPos;

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCameraPos - vWorldPos);

  // Fresnel calculation: 1.0 - dot(N, V)
  float fresnelTerm = 1.0 - clamp(dot(N, V), 0.0, 1.0);
  
  // OPTIMIZATION: Replace pow(fresnel, 4.0)
  float fres = fresnelTerm * fresnelTerm * fresnelTerm * fresnelTerm; 

  float alpha = fres * 0.18;
  vec3 col = vec3(0.10, 0.55, 0.75) * fres * 0.18;

  gl_FragColor = vec4(col, alpha);
}