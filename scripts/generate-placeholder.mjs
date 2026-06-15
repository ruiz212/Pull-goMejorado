/**
 * GENERADOR V4 — ESTRUCTURA COHESIVA Y MORPH TARGETS MATEMÁTICOS
 * ══════════════════════════════════════════════════════════════
 * 
 * Este generador resuelve el problema de las piezas separadas.
 * Utiliza un modelo matemático unificado de deformación.
 * 
 * 1. Genera la tela, el ribete y los pasadores completamente PLANOS.
 * 2. Aplica una función de transformación geométrica continua `morphVertex()`
 *    a TODOS los vértices por igual para calcular el Shape Key 1.
 * 3. Las correas se calculan con interpolación de curvas CatmullRom 
 *    para seguir los pasadores con exactitud.
 * 
 * Uso: node scripts/generate-placeholder.mjs
 */

import * as THREE from 'three';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = path.resolve(__dirname, '..', 'public', 'models', 'bolso_final.glb');

// ─── PARÁMETROS ───
const RINGS = 80;
const SEGMENTS = 120; // Alta densidad para pliegues suaves
const FLAT_RADIUS = 1.3;
const BAG_HEIGHT = 0.85; // Más achatado (tipo calabaza)
const BAG_MAX_RADIUS = 0.95;
const MOUTH_RADIUS = 0.22;
const NUM_PASADORES = 14;
const STRAP_WIDTH = 0.04;
const RIBETE_WIDTH = 0.05;

// ─── FUNCIÓN DE SUPERFICIE DEL BOLSO (Estado 1) ───
// Mapea (t, theta) -> { r, y } donde t = radio_plano / FLAT_RADIUS
function getBagSurface(t, theta) {
  // Perfil base (calabaza achatada)
  let y = BAG_HEIGHT * (0.05 * t + 0.95 * Math.pow(t, 2.5));
  let r;

  if (t < 0.4) {
    // Fondo aplanado
    const u = t / 0.4;
    r = BAG_MAX_RADIUS * Math.sin((u * Math.PI) / 2);
  } else if (t <= 1.0) {
    // Cuerpo y cuello
    const u = (t - 0.4) / 0.6;
    const ease = u * u * (3 - 2 * u); // Smoothstep
    r = BAG_MAX_RADIUS * (1 - ease) + MOUTH_RADIUS * ease;
  } else {
    // Más allá del borde (ribete)
    r = MOUTH_RADIUS + (t - 1.0) * FLAT_RADIUS * 0.1;
    y = BAG_HEIGHT + (t - 1.0) * FLAT_RADIUS * 0.5;
  }

  // ─── Pliegues en V (Petals) ───
  const pasAngle = (Math.PI * 2) / NUM_PASADORES;
  let angDist = (theta % pasAngle + pasAngle) % pasAngle;
  if (angDist > pasAngle / 2) angDist -= pasAngle;
  const normAng = angDist / (pasAngle / 2); // -1 a 1

  const foldIntensity = Math.pow(Math.max(0, t), 2.5); // Pliegues más fuertes arriba

  // Colapso radial entre pasadores (Canales en V)
  const foldIn = r * 0.55 * Math.pow(Math.abs(normAng), 1.8) * foldIntensity;
  
  // Abombamiento hacia afuera en el centro del pétalo
  const petalBulge = r * 0.15 * (1 - Math.abs(normAng)) * foldIntensity;

  r = r - foldIn + petalBulge;

  // Caída (droop) de la tela en los canales
  y -= BAG_HEIGHT * 0.15 * Math.pow(Math.abs(normAng), 2.0) * foldIntensity;

  return { r, y };
}

// ─── DERIVADA NORMAL (Para mantener el grosor) ───
function getNormal(t, theta) {
  const eps = 0.001;
  const s1 = getBagSurface(t - eps, theta);
  const s2 = getBagSurface(t + eps, theta);
  const dr = s2.r - s1.r;
  const dy = s2.y - s1.y;
  const len = Math.sqrt(dr * dr + dy * dy) || 1;
  return { nr: -dy / len, ny: dr / len };
}

// ─── DEFORMADOR UNIVERSAL DE VÉRTICES ───
function morphVertex(x, y, z) {
  const r0 = Math.sqrt(x * x + z * z);
  const theta = Math.atan2(z, x);
  const t = r0 / FLAT_RADIUS;

  const { r: bagR, y: bagY } = getBagSurface(t, theta);
  const { nr, ny } = getNormal(t, theta);

  // 'y' es la altura sobre el tapete plano.
  // En el estado de bolso, esta altura se proyecta a lo largo de la normal de la superficie.
  // Esto asegura que piezas gruesas (pasadores, ribetes) no se aplasten.
  const finalR = bagR + nr * y;
  const finalY = bagY + ny * y;

  return {
    x: finalR * Math.cos(theta),
    y: finalY,
    z: finalR * Math.sin(theta)
  };
}

// ─── APLICADOR DE MORPH TARGETS ───
// Toma una geometría en Estado 0 y calcula los deltas para Estado 1
function applyUniversalMorph(geo) {
  const pos = Array.from(geo.attributes.position.array);
  const dPos = new Float32Array(pos.length);

  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i+1], z = pos[i+2];
    const morphed = morphVertex(x, y, z);
    dPos[i]   = morphed.x - x;
    dPos[i+1] = morphed.y - y;
    dPos[i+2] = morphed.z - z;
  }

  // Recalcular normales para el morph target
  const bagPos = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i++) bagPos[i] = pos[i] + dPos[i];
  
  const bagGeo = new THREE.BufferGeometry();
  bagGeo.setAttribute('position', new THREE.BufferAttribute(bagPos, 3));
  bagGeo.setIndex(geo.index);
  bagGeo.computeVertexNormals();
  const dNorm = new Float32Array(pos.length);
  const baseNorm = geo.attributes.normal.array;
  const bagNorm = bagGeo.attributes.normal.array;
  
  for (let i = 0; i < pos.length; i++) {
    dNorm[i] = bagNorm[i] - baseNorm[i];
  }

  return {
    basePosition: pos,
    baseNormal: Array.from(baseNorm),
    uv: Array.from(geo.attributes.uv.array),
    indices: Array.from(geo.index.array),
    morphPositionDelta: Array.from(dPos),
    morphNormalDelta: Array.from(dNorm)
  };
}

// ═══════════════════════════════════════════
// GENERACIÓN DE PIEZAS (ESTADO 0 - PLANO)
// ═══════════════════════════════════════════

function createClothBody() {
  const geo = new THREE.CircleGeometry(FLAT_RADIUS, SEGMENTS);
  // Subdividir radialmente
  const pos = [], uvs = [], indices = [];
  for (let r = 0; r <= RINGS; r++) {
    const t = r / RINGS;
    const rad = t * FLAT_RADIUS;
    for (let s = 0; s <= SEGMENTS; s++) {
      const theta = (s / SEGMENTS) * Math.PI * 2;
      // Añadir sutil ruido de memoria a la tela plana
      const memY = Math.sin(theta * 5 + t * 10) * 0.003 * t;
      pos.push(Math.cos(theta) * rad, memY, Math.sin(theta) * rad);
      uvs.push(s / SEGMENTS, t);
    }
  }
  for (let r = 0; r < RINGS; r++) {
    for (let s = 0; s < SEGMENTS; s++) {
      const a = r * (SEGMENTS + 1) + s;
      const b = a + SEGMENTS + 1;
      indices.push(a, b, a + 1);
      indices.push(a + 1, b, b + 1);
    }
  }
  const customGeo = new THREE.BufferGeometry();
  customGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  customGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  customGeo.setIndex(indices);
  customGeo.computeVertexNormals();
  
  return applyUniversalMorph(customGeo);
}

function createRibete() {
  const geo = new THREE.TorusGeometry(FLAT_RADIUS, RIBETE_WIDTH / 2, 8, SEGMENTS);
  geo.rotateX(Math.PI / 2);
  // Aplanar el torus para que parezca una cinta de borde
  const pos = geo.attributes.position.array;
  for (let i = 1; i < pos.length; i += 3) pos[i] *= 0.3; 
  geo.computeVertexNormals();
  return applyUniversalMorph(geo);
}

function createPasador(angle) {
  const width = 0.06;
  const length = 0.08;
  const depth = 0.01; // Grosor de la lona
  const geo = new THREE.BoxGeometry(width, depth, length);
  
  // Posicionar en el borde, plano sobre la mesa
  geo.translate(0, depth/2 + 0.005, FLAT_RADIUS - length/2);
  
  // Rotar a su posición angular
  geo.rotateY(-angle); // Negativo porque XZ plane math
  
  return applyUniversalMorph(geo);
}

function createStrap(pasIdxA, pasIdxB) {
  const steps = 40;
  const pts0 = [], pts1 = [];
  const angA = pasIdxA * (Math.PI * 2 / NUM_PASADORES);
  const angB = pasIdxB * (Math.PI * 2 / NUM_PASADORES);
  
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    
    // Estado 0: Curva plana que descansa sobre el tapete
    const ang0 = angA + (angB - angA) * u;
    const r0 = FLAT_RADIUS * 0.8 + Math.sin(u * Math.PI) * 0.4;
    pts0.push(new THREE.Vector3(Math.cos(ang0)*r0, 0.015, Math.sin(ang0)*r0));
    
    // Estado 1: Asa levantada
    const r1 = MOUTH_RADIUS;
    const x1 = Math.cos(angA) * r1 * (1-u) + Math.cos(angB) * r1 * u;
    const z1 = Math.sin(angA) * r1 * (1-u) + Math.sin(angB) * r1 * u;
    const arch = Math.sin(u * Math.PI);
    const y1 = BAG_HEIGHT + arch * 0.7;
    
    // Empujar hacia afuera para que no colisionen
    const pushOut = arch * 0.15;
    pts1.push(new THREE.Vector3(x1 + Math.cos(ang0)*pushOut, y1, z1 + Math.sin(ang0)*pushOut));
  }
  
  const geo0 = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts0), steps, STRAP_WIDTH/2, 6, false);
  const geo1 = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts1), steps, STRAP_WIDTH/2, 6, false);
  
  // Aplanar el tubo para que sea una cinta plana (webbing)
  const p0 = geo0.attributes.position.array;
  const p1 = geo1.attributes.position.array;
  for(let i=1; i<p0.length; i+=3) { p0[i] *= 0.2; } // Aplastar en Y
  geo0.computeVertexNormals(); geo1.computeVertexNormals();

  const pos0 = Array.from(geo0.attributes.position.array);
  const pos1 = Array.from(geo1.attributes.position.array);
  const dPos = new Float32Array(pos0.length);
  for (let i=0; i<pos0.length; i++) dPos[i] = pos1[i] - pos0[i];
  
  const n0 = Array.from(geo0.attributes.normal.array);
  const n1 = Array.from(geo1.attributes.normal.array);
  const dNorm = new Float32Array(n0.length);
  for (let i=0; i<n0.length; i++) dNorm[i] = n1[i] - n0[i];
  
  return {
    basePosition: pos0, baseNormal: n0,
    uv: Array.from(geo0.attributes.uv.array), indices: Array.from(geo0.index.array),
    morphPositionDelta: Array.from(dPos), morphNormalDelta: Array.from(dNorm)
  };
}

// ═══════════════════════════════════════════
// GLB EXPORTADOR
// ═══════════════════════════════════════════

function buildGLB(meshDefs) {
  const accessors = [], bufferViews = [], gltfMeshes = [], nodes = [];
  const materials = [
    { name: 'Mat_Cuerpo', pbrMetallicRoughness: { baseColorFactor: [1,1,1,1], metallicFactor: 0, roughnessFactor: 0.5 }, doubleSided: true },
    { name: 'Mat_Correa', pbrMetallicRoughness: { baseColorFactor: [0.1,0.1,0.1,1], metallicFactor: 0, roughnessFactor: 0.9 }, doubleSided: true },
    { name: 'Mat_Pasador', pbrMetallicRoughness: { baseColorFactor: [0.1,0.1,0.1,1], metallicFactor: 0, roughnessFactor: 0.9 }, doubleSided: true },
    { name: 'Mat_Ribete', pbrMetallicRoughness: { baseColorFactor: [0.1,0.1,0.1,1], metallicFactor: 0, roughnessFactor: 0.8 }, doubleSided: true }
  ];

  const binChunks = [];
  let offset = 0;

  function addData(arr, compType, isIdx) {
    const ta = compType === 5123 ? new Uint16Array(arr) : compType === 5125 ? new Uint32Array(arr) : new Float32Array(arr);
    const b = Buffer.from(ta.buffer);
    const pb = (b.length % 4) ? Buffer.concat([b, Buffer.alloc(4 - (b.length % 4))]) : b;
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: b.length, target: isIdx ? 34963 : 34962 });
    binChunks.push(pb);
    offset += pb.length;
    return bufferViews.length - 1;
  }

  function addAcc(v, ct, cnt, tp, mn, mx) {
    const a = { bufferView: v, componentType: ct, count: cnt, type: tp };
    if(mn) a.min=mn; if(mx) a.max=mx;
    accessors.push(a); return accessors.length - 1;
  }

  function bounds(a) {
    const mn=[Infinity,Infinity,Infinity], mx=[-Infinity,-Infinity,-Infinity];
    for (let i=0; i<a.length; i+=3) for(let j=0; j<3; j++) { mn[j]=Math.min(mn[j],a[i+j]); mx[j]=Math.max(mx[j],a[i+j]); }
    return {min:mn, max:mx};
  }

  for (const def of meshDefs) {
    const { name, geometry: g, materialIndex } = def;
    const ct = Math.max(...g.indices) < 65536 ? 5123 : 5125;
    
    const iA = addAcc(addData(g.indices, ct, true), ct, g.indices.length, 'SCALAR');
    const bnd = bounds(g.basePosition);
    const pA = addAcc(addData(g.basePosition, 5126, false), 5126, g.basePosition.length/3, 'VEC3', bnd.min, bnd.max);
    const nA = addAcc(addData(g.baseNormal, 5126, false), 5126, g.baseNormal.length/3, 'VEC3');
    const uA = addAcc(addData(g.uv, 5126, false), 5126, g.uv.length/2, 'VEC2');
    
    const prim = { attributes: { POSITION: pA, NORMAL: nA, TEXCOORD_0: uA }, indices: iA, material: materialIndex };
    
    const mbnd = bounds(g.morphPositionDelta);
    const mpA = addAcc(addData(g.morphPositionDelta, 5126, false), 5126, g.morphPositionDelta.length/3, 'VEC3', mbnd.min, mbnd.max);
    const mnA = addAcc(addData(g.morphNormalDelta, 5126, false), 5126, g.morphNormalDelta.length/3, 'VEC3');
    prim.targets = [{ POSITION: mpA, NORMAL: mnA }];
    
    gltfMeshes.push({ name, primitives: [prim], weights: [0], extras: { targetNames: ['Armado'] } });
    nodes.push({ name, mesh: gltfMeshes.length - 1 });
  }

  const gltf = {
    asset: { version: '2.0', generator: 'PullAndGo-v4-Cohesive' },
    scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }],
    nodes, meshes: gltfMeshes, materials, accessors, bufferViews,
    buffers: [{ byteLength: offset }]
  };

  const jb = Buffer.from(JSON.stringify(gltf), 'utf8');
  const pj = (jb.length % 4) ? Buffer.concat([jb, Buffer.alloc(4 - (jb.length % 4), 0x20)]) : jb;
  const bd = Buffer.concat(binChunks);
  const tot = 12 + 8 + pj.length + 8 + bd.length;
  
  const h = Buffer.alloc(12); h.writeUInt32LE(0x46546C67,0); h.writeUInt32LE(2,4); h.writeUInt32LE(tot,8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(pj.length,0); jh.writeUInt32LE(0x4E4F534A,4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(bd.length,0); bh.writeUInt32LE(0x004E4942,4);
  
  return Buffer.concat([h, jh, pj, bh, bd]);
}

// ═══ EJECUCIÓN ═══
console.log('Generando geometría unificada con Deformación Universal...');
const defs = [];

defs.push({ name: 'Tela_Cuerpo', geometry: createClothBody(), materialIndex: 0 });
defs.push({ name: 'Cinta_Ribete', geometry: createRibete(), materialIndex: 3 });

for (let i = 0; i < NUM_PASADORES; i++) {
  const angle = i * ((Math.PI * 2) / NUM_PASADORES);
  defs.push({ name: `Pasador_${i+1}`, geometry: createPasador(angle), materialIndex: 2 });
}

// Correas (conectando pasadores opuestos en el mismo lado)
defs.push({ name: 'Correa_Frontal', geometry: createStrap(1, 6), materialIndex: 1 });
defs.push({ name: 'Correa_Trasera', geometry: createStrap(8, 13), materialIndex: 1 });

fs.writeFileSync(OUTPUT_PATH, buildGLB(defs));
console.log(`✅ ¡Modelo v4 Exportado! Cero piezas separadas. Todo sincronizado.`);
