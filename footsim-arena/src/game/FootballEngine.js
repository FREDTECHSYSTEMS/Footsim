import * as THREE from 'three';
import { TEAMS } from '../data/teams';
import { SFX } from './sfx';
import {
  loadLogoImage,
  createPitchTexture,
  createAdBoardStripTexture,
  createJerseyTexture,
  createBallTexture,
  createNetTexture,
} from './textures';

const PITCH_W = 104;
const PITCH_H = 64;
const HALF_W = PITCH_W / 2;
const HALF_H = PITCH_H / 2;
const GOAL_W = 13.4;
const GOAL_H = 4.8;
const GOAL_D = 3.8;
const GRAVITY = 24;

const FORM_HOME = [
  [-47.5, 0],
  [-30, -15],
  [-30, 15],
  [-13, -14],
  [-13, 14],
  [2, -11],
  [-4, 0],
];

export class FootballEngine {
  constructor(container, onHud) {
    this.container = container;
    this.onHud = onHud;
    this.disposed = false;

    this.state = {
      mode: 'lobby', // lobby | playing | goal | paused | fulltime
      homeKey: 'Flamengo',
      awayKey: 'Palmeiras',
      duration: 180,
      elapsed: 0,
      half: 1,
      difficulty: 'normal',
      theme: 'night',
      score: [0, 0],
      kickoffTeam: 0,
      goalTimer: 0,
      scorers: [],
      stats: { poss: [0, 0], shots: [0, 0], passes: [0, 0], saves: [0, 0] },
      activeIdx: 6,
      charge: 0,
      charging: false,
      goalBanner: null,
    };

    this.ball = {
      x: 0, y: 0, z: 0.48,
      vx: 0, vy: 0, vz: 0,
      owner: null, lastTouch: null,
    };

    this.keys = {};
    this.players = [];
    this.confetti = [];
    this.netMeshes = [];
    this.adTextures = [];
    this.time = 0;
    this.hudTick = 0;
    this.aiPassCd = 0;
    this.camTarget = new THREE.Vector3(0, 0, 0);
    this.logoImg = null;
    this.crowdInst = null;
    this.crowdHeadInst = null;
    this.crowdData = [];
    this.crowdFlags = [];
    this.flashPoints = [];
    this.crowdExcitement = 0.15;

    this.initScene();
    this.bindEvents();

    loadLogoImage().then((img) => {
      if (this.disposed) return;
      this.logoImg = img;
      this.buildStadium();
      this.rebuildPlayers();
      this.lastTs = performance.now();
      this.raf = requestAnimationFrame(this.loop);
    });
  }

  initScene() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#041121');
    this.scene.fog = new THREE.Fog('#041121', 120, 260);

    // Câmera 2.5D de transmissão
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.5, 400);
    this.camera.position.set(0, 44, 62);
    this.camera.lookAt(0, 0, -4);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.container.appendChild(this.renderer.domElement);

    // Iluminação
    this.hemi = new THREE.HemisphereLight('#a8e0ff', '#0c2b1b', 0.85);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight('#ffffff', 1.45);
    this.sun.position.set(28, 75, 48);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 10;
    this.sun.shadow.camera.far = 200;
    const d = 68;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.scene.add(this.sun);

    this.rim = new THREE.DirectionalLight('#00cfff', 0.55);
    this.rim.position.set(-40, 32, -55);
    this.scene.add(this.rim);

    // Bola 3D
    const ballGeo = new THREE.SphereGeometry(0.55, 24, 18);
    const ballMat = new THREE.MeshStandardMaterial({
      map: createBallTexture(),
      roughness: 0.35,
      metalness: 0.05,
    });
    this.ballMesh = new THREE.Mesh(ballGeo, ballMat);
    this.ballMesh.castShadow = true;
    this.scene.add(this.ballMesh);

    // Anel do jogador ativo
    const ringGeo = new THREE.RingGeometry(1.15, 1.48, 32);
    ringGeo.rotateX(-Math.PI / 2);
    this.activeRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: '#00e5ff', side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
    );
    this.scene.add(this.activeRing);

    // Anel de carga de chute
    const powGeo = new THREE.RingGeometry(1.55, 1.9, 32);
    powGeo.rotateX(-Math.PI / 2);
    this.powerRing = new THREE.Mesh(
      powGeo,
      new THREE.MeshBasicMaterial({ color: '#f9c74f', side: THREE.DoubleSide, transparent: true, opacity: 0 })
    );
    this.scene.add(this.powerRing);

    // Grupos dinâmicos
    this.stadiumGroup = new THREE.Group();
    this.scene.add(this.stadiumGroup);

    this.playerGroup = new THREE.Group();
    this.scene.add(this.playerGroup);

    this.confettiGroup = new THREE.Group();
    this.scene.add(this.confettiGroup);
  }

  buildStadium() {
    while (this.stadiumGroup.children.length) {
      this.stadiumGroup.remove(this.stadiumGroup.children[0]);
    }
    this.netMeshes = [];
    this.adTextures = [];

    const isNight = this.state.theme === 'night';
    this.scene.background = new THREE.Color(isNight ? '#041121' : '#3a7ca5');
    this.scene.fog = new THREE.Fog(isNight ? '#041121' : '#3a7ca5', 120, 260);
    this.hemi.intensity = isNight ? 0.85 : 1.15;
    this.sun.intensity = isNight ? 1.45 : 1.85;
    this.sun.color.set(isNight ? '#e8f7ff' : '#fff3dc');

    // Gramado externo
    const apronMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#0b301d' : '#14512e',
      roughness: 0.92,
    });
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(180, 120), apronMat);
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.05;
    apron.receiveShadow = true;
    this.stadiumGroup.add(apron);

    // Campo jogável com linhas + FredTech logo
    const pitchTex = createPitchTexture(this.logoImg, isNight);
    const pitchMat = new THREE.MeshStandardMaterial({ map: pitchTex, roughness: 0.82, metalness: 0.02 });
    const pitchMesh = new THREE.Mesh(new THREE.PlaneGeometry(PITCH_W + 10.5, PITCH_H + 9.2), pitchMat);
    pitchMesh.rotation.x = -Math.PI / 2;
    pitchMesh.receiveShadow = true;
    this.stadiumGroup.add(pitchMesh);

    // ── PLACAS DE PUBLICIDADE LED COM A IMAGEM FREDTECH & SISTEMAS ──
    const farTex = createAdBoardStripTexture(this.logoImg, 7);
    this.adTextures.push(farTex);
    const farBoard = new THREE.Mesh(
      new THREE.BoxGeometry(PITCH_W + 10, 3.0, 0.45),
      new THREE.MeshStandardMaterial({
        map: farTex,
        emissive: new THREE.Color('#004466'),
        emissiveMap: farTex,
        emissiveIntensity: isNight ? 0.65 : 0.25,
        roughness: 0.3,
      })
    );
    farBoard.position.set(0, 1.5, -HALF_H - 3.6);
    this.stadiumGroup.add(farBoard);

    // Placas atrás dos gols (esquerda e direita)
    [-1, 1].forEach((dir) => {
      const sideTex = createAdBoardStripTexture(this.logoImg, 7);
      this.adTextures.push(sideTex);
      const sideBoard = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 2.7, PITCH_H + 6),
        new THREE.MeshStandardMaterial({
          map: sideTex,
          emissive: new THREE.Color('#003a5a'),
          emissiveMap: sideTex,
          emissiveIntensity: isNight ? 0.55 : 0.22,
          roughness: 0.35,
        })
      );
      sideBoard.position.set(dir * (HALF_W + 4.8), 1.35, 0);
      this.stadiumGroup.add(sideBoard);
    });

    // ── ARQUIBANCADAS 3D (FUNDO + LATERAIS) & TORCIDA REALISTA ──
    const standMat = new THREE.MeshStandardMaterial({ color: isNight ? '#0a1c30' : '#26384d', roughness: 0.85 });
    for (let tier = 0; tier < 5; tier++) {
      // Arquibancada principal (fundo)
      const step = new THREE.Mesh(new THREE.BoxGeometry(PITCH_W + 38, 2.1, 3.2), standMat);
      step.position.set(0, 1.05 + tier * 2.1, -HALF_H - 7.8 - tier * 2.9);
      step.receiveShadow = true;
      this.stadiumGroup.add(step);

      // Arquibancadas atrás dos gols (esquerda e direita)
      [-1, 1].forEach((dir) => {
        const sideStep = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.1, PITCH_H + 14), standMat);
        sideStep.position.set(dir * (HALF_W + 8.8 + tier * 2.9), 1.05 + tier * 2.1, -1.5);
        sideStep.receiveShadow = true;
        this.stadiumGroup.add(sideStep);
      });
    }

    // Refletores nas esquinas traseiras
    const poleMat = new THREE.MeshStandardMaterial({ color: '#1b2c40', metalness: 0.7, roughness: 0.3 });
    const lampMat = new THREE.MeshBasicMaterial({ color: isNight ? '#d6f7ff' : '#fff8e1' });
    [-HALF_W - 14, HALF_W + 14].forEach((px) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.7, 28, 8), poleMat);
      pole.position.set(px, 14, -HALF_H - 14);
      this.stadiumGroup.add(pole);
      const head = new THREE.Mesh(new THREE.BoxGeometry(7, 2.8, 1.3), lampMat);
      head.position.set(px, 28, -HALF_H - 13.2);
      head.rotation.x = 0.45;
      this.stadiumGroup.add(head);
    });

    // Torcedores realistas instanciados (corpo + cabeça + bandeiras!)
    this.crowdData = [];
    this.crowdFlags = [];
    this.flashPoints = [];
    const hCol = new THREE.Color(TEAMS[this.state.homeKey].primary);
    const hSec = new THREE.Color(TEAMS[this.state.homeKey].secondary);
    const aCol = new THREE.Color(TEAMS[this.state.awayKey].primary);
    const aSec = new THREE.Color(TEAMS[this.state.awayKey].secondary);
    const skins = ['#f1c27d', '#c68642', '#8d5524', '#ffdbac', '#a56938'].map((c) => new THREE.Color(c));
    const neutral = new THREE.Color('#dbeeff');

    // Cobertura / Marquise do estádio para realismo arquitetônico
    const roofMat = new THREE.MeshStandardMaterial({ color: isNight ? '#081526' : '#1f3044', roughness: 0.7, metalness: 0.35 });
    const backRoof = new THREE.Mesh(new THREE.BoxGeometry(PITCH_W + 40, 0.9, 17), roofMat);
    backRoof.position.set(0, 15.8, -HALF_H - 14.5);
    this.stadiumGroup.add(backRoof);

    // Fundo (720 torcedores em 5 setores com corredores)
    for (let i = 0; i < 720; i++) {
      const tier = i % 5;
      const x = -HALF_W - 14 + (i / 720) * (PITCH_W + 28) + (Math.random() - 0.5) * 0.85;
      // Corredores verticais de acesso
      if (Math.abs((x + 40) % 20) < 0.8) continue;
      const y = 2.65 + tier * 2.1;
      const z = -HALF_H - 7.8 - tier * 2.9 + (Math.random() - 0.5) * 0.85;
      const isHomeSector = x < 8;
      const col = Math.random() < 0.76
        ? (isHomeSector ? (Math.random() < 0.72 ? hCol : hSec) : (Math.random() < 0.72 ? aCol : aSec))
        : neutral;
      this.crowdData.push({ x, y, z, col, skin: skins[i % skins.length], phase: Math.random() * Math.PI * 2, scaleY: 0.88 + Math.random() * 0.28, waveX: x });
    }
    // Atrás dos gols (220 cada lado)
    [-1, 1].forEach((dir) => {
      for (let i = 0; i < 220; i++) {
        const tier = i % 5;
        const x = dir * (HALF_W + 8.8 + tier * 2.9) + (Math.random() - 0.5) * 0.85;
        const y = 2.65 + tier * 2.1;
        const z = -HALF_H - 2 + (i / 220) * (PITCH_H + 4) + (Math.random() - 0.5) * 0.85;
        const col = Math.random() < 0.84 ? (dir === -1 ? hCol : aCol) : neutral;
        this.crowdData.push({ x, y, z, col, skin: skins[i % skins.length], phase: Math.random() * Math.PI * 2, scaleY: 0.88 + Math.random() * 0.28, waveX: dir * 50 + z });
      }
    });

    const totalFans = this.crowdData.length;
    const bodyGeo = new THREE.CapsuleGeometry(0.36, 0.62, 4, 8);
    const headGeo = new THREE.SphereGeometry(0.31, 8, 6);
    this.crowdInst = new THREE.InstancedMesh(bodyGeo, new THREE.MeshStandardMaterial({ roughness: 0.76 }), totalFans);
    this.crowdHeadInst = new THREE.InstancedMesh(headGeo, new THREE.MeshStandardMaterial({ roughness: 0.7 }), totalFans);

    const dummy = new THREE.Object3D();
    for (let i = 0; i < totalFans; i++) {
      const f = this.crowdData[i];
      dummy.position.set(f.x, f.y, f.z);
      dummy.scale.set(1, f.scaleY, 1);
      dummy.updateMatrix();
      this.crowdInst.setMatrixAt(i, dummy.matrix);
      this.crowdInst.setColorAt(i, f.col);

      dummy.position.set(f.x, f.y + 0.85 * f.scaleY, f.z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      this.crowdHeadInst.setMatrixAt(i, dummy.matrix);
      this.crowdHeadInst.setColorAt(i, f.skin);
    }
    this.crowdInst.instanceMatrix.needsUpdate = true;
    this.crowdHeadInst.instanceMatrix.needsUpdate = true;
    if (this.crowdInst.instanceColor) this.crowdInst.instanceColor.needsUpdate = true;
    if (this.crowdHeadInst.instanceColor) this.crowdHeadInst.instanceColor.needsUpdate = true;
    this.stadiumGroup.add(this.crowdInst, this.crowdHeadInst);

    // Bandeirões tremulando nas arquibancadas
    for (let i = 0; i < 10; i++) {
      const isHome = i < 5;
      const fx = isHome ? -46 + i * 10 : 6 + (i - 5) * 10;
      const flag = new THREE.Mesh(
        new THREE.PlaneGeometry(3.8, 2.3),
        new THREE.MeshBasicMaterial({
          color: isHome ? TEAMS[this.state.homeKey].primary : TEAMS[this.state.awayKey].primary,
          side: THREE.DoubleSide,
        })
      );
      flag.position.set(fx, 11.2 + (i % 2) * 1.4, -HALF_H - 13.5 - (i % 3) * 2.2);
      this.stadiumGroup.add(flag);
      this.crowdFlags.push({ mesh: flag, baseRot: (Math.random() - 0.5) * 0.2, phase: Math.random() * Math.PI * 2 });
    }

    // Flashes fotográficos na torcida (modo noite)
    if (isNight) {
      const flashMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
      const flashGeo = new THREE.SphereGeometry(0.28, 5, 5);
      for (let i = 0; i < 20; i++) {
        const m = new THREE.Mesh(flashGeo, flashMat);
        m.position.set(-HALF_W + Math.random() * PITCH_W, 3.5 + Math.random() * 8.5, -HALF_H - 9 - Math.random() * 10);
        m.visible = false;
        this.stadiumGroup.add(m);
        this.flashPoints.push({ mesh: m, timer: Math.random() * 3 });
      }
    }

    // ── TRAVES E REDES 3D REALISTAS (MALHA DE NYLON + SUPORTE TRASEIRO) ──
    const postMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.22, metalness: 0.35 });
    const supportMat = new THREE.MeshStandardMaterial({ color: '#9fb3c8', roughness: 0.35, metalness: 0.65 });
    const netTex = createNetTexture();
    const netMat = new THREE.MeshStandardMaterial({
      map: netTex,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
      roughness: 0.85,
      emissive: new THREE.Color('#20384f'),
      emissiveIntensity: 0.2,
    });
    const sideNetTex = netTex.clone();
    sideNetTex.repeat.set(2, 2);
    sideNetTex.needsUpdate = true;
    const sideNetMat = netMat.clone();
    sideNetMat.map = sideNetTex;

    const topNetTex = netTex.clone();
    topNetTex.repeat.set(4, 1.5);
    topNetTex.needsUpdate = true;
    const topNetMat = netMat.clone();
    topNetMat.map = topNetTex;

    [-1, 1].forEach((dir) => {
      const x = dir * HALF_W;
      const xb = x + dir * GOAL_D;
      const goalGroup = new THREE.Group();

      // Postes frontais
      [-GOAL_W / 2, GOAL_W / 2].forEach((gz) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, GOAL_H, 14), postMat);
        post.position.set(x, GOAL_H / 2, gz);
        post.castShadow = true;
        goalGroup.add(post);

        // Hastes de suporte traseiras (formato profissional inclinado)
        const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, GOAL_H + 0.8, 10), supportMat);
        stanchion.position.set(xb, GOAL_H * 0.48, gz);
        stanchion.rotation.z = dir * 0.12;
        goalGroup.add(stanchion);

        // Barra inferior lateral
        const lowSide = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, GOAL_D, 10), supportMat);
        lowSide.rotation.z = Math.PI / 2;
        lowSide.position.set(x + dir * (GOAL_D / 2), 0.1, gz);
        goalGroup.add(lowSide);

        // Barra superior lateral
        const topSide = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, GOAL_D, 10), supportMat);
        topSide.rotation.z = Math.PI / 2;
        topSide.position.set(x + dir * (GOAL_D / 2), GOAL_H - 0.12, gz);
        goalGroup.add(topSide);
      });

      // Travessão frontal
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, GOAL_W + 0.4, 14), postMat);
      bar.rotation.x = Math.PI / 2;
      bar.position.set(x, GOAL_H, 0);
      bar.castShadow = true;
      goalGroup.add(bar);

      // Barra traseira inferior e superior
      [0.12, GOAL_H - 0.24].forEach((by) => {
        const backBar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, GOAL_W, 10), supportMat);
        backBar.rotation.x = Math.PI / 2;
        backBar.position.set(xb, by, 0);
        goalGroup.add(backBar);
      });

      // Rede traseira (com ondulação no gol)
      const backNet = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_W, GOAL_H, 8, 5), netMat);
      backNet.position.set(xb, GOAL_H / 2, 0);
      backNet.rotation.y = dir === 1 ? -Math.PI / 2 : Math.PI / 2;
      goalGroup.add(backNet);

      // Rede superior
      const topNet = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_D, GOAL_W, 4, 8), topNetMat);
      topNet.rotation.x = -Math.PI / 2;
      topNet.position.set(x + dir * (GOAL_D / 2), GOAL_H - 0.08, 0);
      goalGroup.add(topNet);

      // Redes laterais
      [-GOAL_W / 2, GOAL_W / 2].forEach((gz) => {
        const sNet = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_D, GOAL_H, 4, 5), sideNetMat);
        sNet.position.set(x + dir * (GOAL_D / 2), GOAL_H / 2, gz);
        goalGroup.add(sNet);
      });

      this.stadiumGroup.add(goalGroup);
      this.netMeshes.push(backNet);
    });
  }

  rebuildPlayers() {
    while (this.playerGroup.children.length) {
      this.playerGroup.remove(this.playerGroup.children[0]);
    }
    this.players = [];

    const home = TEAMS[this.state.homeKey];
    const away = TEAMS[this.state.awayKey];

    [home, away].forEach((team, side) => {
      team.squad.forEach((pl, i) => {
        const fx = FORM_HOME[i][0] * (side === 0 ? 1 : -1);
        const fy = FORM_HOME[i][1] * (side === 0 ? 1 : -1);
        const isGk = pl.p === 'GOL';
        const speedBase = isGk ? 13.8 : (pl.p === 'ATA' ? 16.8 : 15.5);
        const ovrMul = 0.88 + ((pl.o - 75) / 20) * 0.22;

        const mesh = new THREE.Group();
        const skin = ['#f1c27d', '#c68642', '#8d5524', '#ffdbac', '#a56938'][(i + side * 3) % 5];
        const hairCol = ['#1a1412', '#2c1d13', '#523622', '#111111', '#6d4c2f'][(i * 2 + side) % 5];
        const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.65 });
        const shortsCol = isGk ? '#1b2634' : team.shorts;
        const shortsMat = new THREE.MeshStandardMaterial({ color: shortsCol, roughness: 0.72 });
        const sockMat = new THREE.MeshStandardMaterial({ color: isGk ? team.gk : team.secondary, roughness: 0.75 });
        const bootMat = new THREE.MeshStandardMaterial({ color: side === 0 ? '#00e5ff' : '#ff4d6d', roughness: 0.35, metalness: 0.2 });

        // Pernas anatômicas (coxa + meião + chuteira)
        const createLeg = (zOff) => {
          const legPivot = new THREE.Group();
          legPivot.position.set(0, 1.05, zOff);

          const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.48, 10), skinMat);
          thigh.position.y = -0.24;
          thigh.castShadow = true;

          const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.12, 0.46, 10), sockMat);
          sock.position.y = -0.68;
          sock.castShadow = true;

          const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.28, 6, 10), bootMat);
          boot.rotation.z = Math.PI / 2;
          boot.position.set(0.1, -0.95, 0);
          boot.castShadow = true;

          legPivot.add(thigh, sock, boot);
          return legPivot;
        };
        const legL = createLeg(-0.26);
        const legR = createLeg(0.26);
        mesh.add(legL, legR);

        // Quadril / Calção arredondado
        const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.42, 0.54, 14), shortsMat);
        shorts.scale.set(0.82, 1, 1.18);
        shorts.position.set(0, 1.24, 0);
        shorts.castShadow = true;
        mesh.add(shorts);

        // Torso atlético com textura de uniforme + patrocinador + número
        const jerseyTex = createJerseyTexture(team, isGk, pl.num);
        const torsoMat = new THREE.MeshStandardMaterial({ map: jerseyTex, roughness: 0.58 });
        const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.42, 1.08, 16), torsoMat);
        torso.scale.set(0.8, 1, 1.18);
        torso.position.set(0, 2.02, 0);
        torso.castShadow = true;
        mesh.add(torso);

        // Ombros suaves
        const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.72, 8, 12), new THREE.MeshStandardMaterial({ color: isGk ? team.gk : team.primary, roughness: 0.6 }));
        shoulders.rotation.x = Math.PI / 2;
        shoulders.position.set(0, 2.48, 0);
        shoulders.castShadow = true;
        mesh.add(shoulders);

        // Braços articulados com manga + antebraço + mão/luva GK
        const createArm = (zOff) => {
          const armPivot = new THREE.Group();
          armPivot.position.set(0, 2.42, zOff);

          const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.125, 0.36, 10), new THREE.MeshStandardMaterial({ color: isGk ? team.gk : team.primary, roughness: 0.62 }));
          sleeve.position.y = -0.18;

          const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.095, 0.42, 10), skinMat);
          forearm.position.y = -0.54;

          const hand = new THREE.Mesh(
            new THREE.SphereGeometry(isGk ? 0.145 : 0.105, 10, 8),
            isGk ? new THREE.MeshStandardMaterial({ color: '#00e5ff', roughness: 0.4 }) : skinMat
          );
          hand.position.y = -0.79;

          armPivot.add(sleeve, forearm, hand);
          return armPivot;
        };
        const armL = createArm(-0.62);
        const armR = createArm(0.62);
        mesh.add(armL, armR);

        // Pescoço
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.22, 10), skinMat);
        neck.position.set(0, 2.68, 0);
        mesh.add(neck);

        // Cabeça esculpida
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.39, 18, 14), skinMat);
        head.scale.set(1.02, 1.08, 0.94);
        head.position.set(0, 3.04, 0);
        head.castShadow = true;
        mesh.add(head);

        // Cabelo estilizado
        const hair = new THREE.Mesh(
          new THREE.SphereGeometry(0.415, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
          new THREE.MeshStandardMaterial({ color: hairCol, roughness: 0.88 })
        );
        hair.scale.set(1.02, 1.05, 0.96);
        hair.position.set(-0.02, 3.1, 0);
        mesh.add(hair);

        // Olhos (mostram claramente a direção do jogador)
        const eyeMat = new THREE.MeshBasicMaterial({ color: '#111111' });
        const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), eyeMat);
        eyeL.position.set(0.36, 3.08, -0.13);
        const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), eyeMat);
        eyeR.position.set(0.36, 3.08, 0.13);
        mesh.add(eyeL, eyeR);

        this.playerGroup.add(mesh);

        this.players.push({
          id: side * 7 + i,
          team: side,
          num: pl.num,
          name: pl.n,
          pos: pl.p,
          ovr: pl.o,
          x: fx,
          y: fy,
          vx: 0,
          vy: 0,
          homeX: fx,
          homeY: fy,
          face: side === 0 ? 0 : Math.PI,
          runPhase: Math.random() * Math.PI * 2,
          stamina: 1,
          cd: 0,
          tackleT: 0,
          diveT: 0,
          diveDir: 0,
          maxSpeed: speedBase * ovrMul,
          mesh,
          legL,
          legR,
          armL,
          armR,
        });
      });
    });

    this.state.activeIdx = 6;
  }

  // ── CONTROLES ──
  bindEvents() {
    this.onResize = () => {
      if (this.disposed) return;
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };
    this.onKeyDown = (e) => {
      const k = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(k)) e.preventDefault();
      this.keys[k] = true;
      if (this.state.mode === 'playing') {
        if (k === 'Space' || k === 'KeyJ' || k === 'KeyZ') this.onPassOrSwitch();
        if (k === 'KeyK' || k === 'KeyX') this.onShootStart();
        if (k === 'KeyL' || k === 'KeyC') this.onLobPass();
      }
      if ((k === 'KeyP' || k === 'Escape') && (this.state.mode === 'playing' || this.state.mode === 'paused')) {
        this.togglePause();
      }
    };
    this.onKeyUp = (e) => {
      this.keys[e.code] = false;
      if (e.code === 'KeyK' || e.code === 'KeyX') this.onShootRelease();
    };
    this.onMouseDown = (e) => {
      if (this.state.mode === 'playing' && e.button === 0 && e.target === this.renderer.domElement) {
        this.onShootStart();
      }
    };
    this.onMouseUp = () => {
      this.onShootRelease();
    };

    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
  }

  setConfig(partial) {
    const prevHome = this.state.homeKey;
    const prevAway = this.state.awayKey;
    const prevTheme = this.state.theme;
    Object.assign(this.state, partial);
    if (this.state.theme !== prevTheme || this.state.homeKey !== prevHome || this.state.awayKey !== prevAway) {
      this.buildStadium();
      this.rebuildPlayers();
    }
    this.emitHud();
  }

  startMatch() {
    this.state.score = [0, 0];
    this.state.elapsed = 0;
    this.state.half = 1;
    this.state.scorers = [];
    this.state.kickoffTeam = 0;
    this.state.goalBanner = null;
    this.state.stats = { poss: [0, 0], shots: [0, 0], passes: [0, 0], saves: [0, 0] };
    this.rebuildPlayers();
    this.resetPositions(0);
    this.state.mode = 'playing';
    SFX.startAmbience();
    SFX.setCrowdIntensity(0.25);
    SFX.whistle(false);
    this.emitHud();
  }

  togglePause() {
    if (this.state.mode === 'playing') this.state.mode = 'paused';
    else if (this.state.mode === 'paused') this.state.mode = 'playing';
    this.emitHud();
  }

  backToLobby() {
    this.state.mode = 'lobby';
    this.state.goalBanner = null;
    this.emitHud();
  }

  resetPositions(kickTeam = 0) {
    this.ball = { x: 0, y: 0, z: 0.48, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: null };
    this.players.forEach((pl) => {
      const off = pl.team === kickTeam ? 0 : 0.08;
      let tx = pl.homeX;
      if (pl.team === 0 && tx > -2) tx = pl.id === 6 ? -2.0 : -8.5;
      if (pl.team === 1 && tx < 2) tx = pl.id === 13 ? 2.0 : 8.5;
      pl.x = tx * (1 + off);
      pl.y = pl.homeY;
      pl.vx = 0;
      pl.vy = 0;
      pl.face = pl.team === 0 ? 0 : Math.PI;
      pl.cd = 0;
      pl.tackleT = 0;
      pl.diveT = 0;
    });
    this.state.activeIdx = 6;
  }

  getInputVec() {
    let dx = 0;
    let dy = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) dy -= 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) dy += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) dx -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) dx += 1;
    const l = Math.hypot(dx, dy);
    if (l > 0) { dx /= l; dy /= l; }
    return { dx, dy, sprint: !!(this.keys['ShiftLeft'] || this.keys['ShiftRight']) };
  }

  activePlayer() {
    return this.players[this.state.activeIdx];
  }

  switchToClosest(excludeCurrent = true) {
    let best = this.state.activeIdx;
    let bestD = 1e9;
    this.players.forEach((p, idx) => {
      if (p.team !== 0 || p.pos === 'GOL') return;
      if (excludeCurrent && idx === this.state.activeIdx) return;
      const d = Math.hypot(p.x - this.ball.x, p.y - this.ball.y);
      if (d < bestD) { bestD = d; best = idx; }
    });
    this.state.activeIdx = best;
  }

  onPassOrSwitch() {
    const ap = this.activePlayer();
    if (!ap) return;
    if (this.ball.owner === ap) {
      const inp = this.getInputVec();
      const dirX = inp.dx || inp.dy ? inp.dx : Math.cos(ap.face);
      const dirY = inp.dx || inp.dy ? inp.dy : Math.sin(ap.face);
      let target = null;
      let bestScore = -1e9;
      this.players.forEach((p) => {
        if (p.team !== 0 || p === ap) return;
        const vx = p.x - ap.x;
        const vy = p.y - ap.y;
        const d = Math.hypot(vx, vy);
        if (d < 3) return;
        const dot = (vx * dirX + vy * dirY) / d;
        const score = dot * 32 - d * 0.45;
        if (score > bestScore) { bestScore = score; target = p; }
      });
      if (target) {
        const dist = Math.hypot(target.x - ap.x, target.y - ap.y);
        const spd = Math.min(36, 17 + dist * 0.42);
        this.kickBall(ap, ((target.x - ap.x) / dist) * spd, ((target.y - ap.y) / dist) * spd, 0.8 + dist * 0.04, 0.45);
        this.state.stats.passes[0]++;
        this.state.activeIdx = target.id;
      }
    } else {
      this.switchToClosest(false);
    }
  }

  onLobPass() {
    const ap = this.activePlayer();
    if (!ap || this.ball.owner !== ap) {
      this.switchToClosest(false);
      return;
    }
    const inp = this.getInputVec();
    const ang = inp.dx || inp.dy ? Math.atan2(inp.dy, inp.dx) : ap.face;
    this.kickBall(ap, Math.cos(ang) * 28, Math.sin(ang) * 28, 11.5, 0.8);
    this.state.stats.passes[0]++;
  }

  onShootStart() {
    const ap = this.activePlayer();
    if (!ap) return;
    if (this.ball.owner === ap) {
      this.state.charging = true;
      this.state.charge = 0.25;
    } else if (ap.tackleT <= 0 && ap.cd <= 0) {
      const dx = this.ball.x - ap.x;
      const dy = this.ball.y - ap.y;
      const d = Math.hypot(dx, dy) || 1;
      ap.vx = (dx / d) * 24;
      ap.vy = (dy / d) * 24;
      ap.face = Math.atan2(dy, dx);
      ap.tackleT = 0.34;
      ap.cd = 0.6;
    }
  }

  onShootRelease() {
    if (!this.state.charging) return;
    this.state.charging = false;
    const ap = this.activePlayer();
    if (!ap || this.ball.owner !== ap) { this.state.charge = 0; return; }
    const pow = Math.min(1, this.state.charge);
    this.state.charge = 0;
    const inp = this.getInputVec();
    // Mira equilibrada nos cantos (precisa trabalhar a jogada para vencer o goleiro)
    const oppGk = this.players.find((p) => p.team === 1 - ap.team && p.pos === 'GOL');
    const smartCorner = oppGk ? (oppGk.y >= 0 ? -GOAL_W * 0.34 : GOAL_W * 0.34) : 0;
    const goalY = inp.dy !== 0
      ? Math.max(-GOAL_W * 0.44, Math.min(GOAL_W * 0.44, inp.dy * GOAL_W * 0.44))
      : smartCorner + (Math.random() - 0.5) * 4.4;
    const dx = HALF_W - ap.x;
    const dy = goalY - ap.y;
    const d = Math.hypot(dx, dy) || 1;
    const spd = 30 + pow * 20;
    const vz = 2.0 + pow * 4.1;
    this.kickBall(ap, (dx / d) * spd, (dy / d) * spd, vz, 0.78 + pow * 0.22);
    this.state.stats.shots[0]++;
  }

  kickBall(player, vx, vy, vz, sfxPow = 0.6) {
    this.ball.owner = null;
    this.ball.lastTouch = player;
    this.ball.vx = vx;
    this.ball.vy = vy;
    this.ball.vz = vz;
    player.cd = 0.28;
    SFX.kick(sfxPow);
  }

  // ── LOOP PRINCIPAL ──
  loop = (ts) => {
    if (this.disposed) return;
    const dt = Math.min(0.04, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    this.update(dt);
    this.syncVisuals(dt);
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.loop);
  };

  update(dt) {
    this.time += dt;

    // Animação sutil dos painéis LED FredTech
    this.adTextures.forEach((tex) => {
      tex.offset.x = (this.time * 0.035) % 1;
    });

    // Confetti 3D
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.mesh.position.addScaledVector(c.vel, dt);
      c.vel.y -= 18 * dt;
      c.mesh.rotation.x += dt * 6;
      c.mesh.rotation.y += dt * 5;
      c.life -= dt;
      if (c.life <= 0) {
        this.confettiGroup.remove(c.mesh);
        this.confetti.splice(i, 1);
      }
    }

    if (this.state.mode === 'lobby') {
      this.players.forEach((p, i) => {
        p.runPhase += dt * 4;
        p.x = p.homeX * 0.78 + Math.sin(this.time * 0.8 + i) * 3.2;
        p.y = p.homeY * 0.76 + Math.cos(this.time * 0.6 + i * 1.3) * 2.4;
      });
      return;
    }

    if (this.state.mode === 'paused' || this.state.mode === 'fulltime') return;

    if (this.state.mode === 'goal') {
      this.state.goalTimer -= dt;
      this.updateBall(dt, true);
      if (this.state.goalTimer <= 0) {
        this.state.mode = 'playing';
        this.state.goalBanner = null;
        this.resetPositions(this.state.kickoffTeam);
        SFX.whistle(false);
        this.emitHud();
      }
      return;
    }

    // Relógio
    this.state.elapsed += dt;
    if (this.state.half === 1 && this.state.elapsed >= this.state.duration / 2) {
      this.state.half = 2;
      SFX.whistle(false);
      this.resetPositions(1);
    } else if (this.state.elapsed >= this.state.duration) {
      this.state.elapsed = this.state.duration;
      this.endMatch();
      return;
    }

    if (this.state.charging) this.state.charge = Math.min(1, this.state.charge + dt * 1.45);
    if (this.aiPassCd > 0) this.aiPassCd -= dt;

    if (this.ball.owner) this.state.stats.poss[this.ball.owner.team] += dt;
    else if (this.ball.lastTouch) this.state.stats.poss[this.ball.lastTouch.team] += dt * 0.35;

    const diffMul = this.state.difficulty === 'easy' ? 0.78 : (this.state.difficulty === 'pro' ? 1.12 : 0.96);
    const ap = this.activePlayer();

    let cpuChaser = null;
    let bestCpuD = 1e9;
    let homeSup = null;
    let bestHomeD = 1e9;
    this.players.forEach((p) => {
      if (p.pos === 'GOL') return;
      const d = Math.hypot(p.x - this.ball.x, p.y - this.ball.y);
      if (p.team === 1 && d < bestCpuD) { bestCpuD = d; cpuChaser = p; }
      if (p.team === 0 && p !== ap && d < bestHomeD) { bestHomeD = d; homeSup = p; }
    });

    this.players.forEach((p) => {
      if (p.cd > 0) p.cd -= dt;
      if (p.diveT > 0) p.diveT -= dt;

      if (p.tackleT > 0) {
        p.tackleT -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.92;
        p.vy *= 0.92;
        this.clampPlayer(p);
        return;
      }

      if (p === ap && p.team === 0) {
        const inp = this.getInputVec();
        const sprinting = inp.sprint && p.stamina > 0.08 && (inp.dx !== 0 || inp.dy !== 0);
        if (sprinting) p.stamina = Math.max(0, p.stamina - dt * 0.32);
        else p.stamina = Math.min(1, p.stamina + dt * 0.22);
        const spd = p.maxSpeed * (sprinting ? 1.24 : 1.0) * (this.ball.owner === p ? 0.92 : 1.0);
        p.vx = inp.dx * spd;
        p.vy = inp.dy * spd;
        if (inp.dx || inp.dy) p.face = Math.atan2(inp.dy, inp.dx);
      } else if (p.pos === 'GOL') {
        const gx = p.team === 0 ? -HALF_W + 2.2 : HALF_W - 2.2;
        const ty = Math.max(-GOAL_W * 0.4, Math.min(GOAL_W * 0.4, this.ball.y * 0.68));
        this.steerTo(p, gx, ty, p.maxSpeed * (p.team === 1 ? 0.86 : 0.9));
        p.face = p.team === 0 ? 0 : Math.PI;
        if (this.ball.owner === p && p.cd <= 0) {
          const dir = p.team === 0 ? 1 : -1;
          this.kickBall(p, dir * (26 + Math.random() * 6), (Math.random() - 0.5) * 18, 6.5, 0.7);
        }
      } else if (p === this.ball.owner && p.team === 1) {
        const gx = -HALF_W;
        const distG = Math.hypot(gx - p.x, p.y);
        this.steerTo(p, gx, Math.sin(this.time * 2 + p.id) * 6, p.maxSpeed * 0.88 * diffMul);
        if (distG < 24 && Math.random() < dt * 2.2 * diffMul) {
          const ty = (Math.random() - 0.5) * GOAL_W * 0.78;
          const d = Math.hypot(gx - p.x, ty - p.y) || 1;
          const spd = 29 + Math.random() * 11 * diffMul;
          this.kickBall(p, ((gx - p.x) / d) * spd, ((ty - p.y) / d) * spd, 2.5 + Math.random() * 4.5, 0.8);
          this.state.stats.shots[1]++;
        } else if (this.aiPassCd <= 0 && Math.random() < dt * 1.15) {
          const mate = this.players.find((m) => m.team === 1 && m !== p && m.pos !== 'GOL' && m.x < p.x - 4);
          if (mate) {
            const d = Math.hypot(mate.x - p.x, mate.y - p.y) || 1;
            this.kickBall(p, ((mate.x - p.x) / d) * 24, ((mate.y - p.y) / d) * 24, 0.8, 0.45);
            this.state.stats.passes[1]++;
            this.aiPassCd = 0.75;
          }
        }
      } else if ((p.team === 1 && p === cpuChaser) || (p.team === 0 && p === homeSup && !this.ball.owner && Math.hypot(ap.x - this.ball.x, ap.y - this.ball.y) > 9)) {
        this.steerTo(p, this.ball.x, this.ball.y, p.maxSpeed * (p.team === 1 ? 0.84 * diffMul : 0.78));
      } else {
        const shiftX = (this.ball.x / HALF_W) * 18;
        const shiftY = (this.ball.y / HALF_H) * 9;
        let tx = p.homeX + shiftX;
        const ty = p.homeY + shiftY;
        if (this.ball.owner && this.ball.owner.team === p.team && p.pos === 'ATA') {
          tx += p.team === 0 ? 11 : -11;
        }
        this.steerTo(
          p,
          Math.max(-HALF_W + 4, Math.min(HALF_W - 4, tx)),
          Math.max(-HALF_H + 3, Math.min(HALF_H - 3, ty)),
          p.maxSpeed * 0.72
        );
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const sp = Math.hypot(p.vx, p.vy);
      if (sp > 0.8) p.runPhase += dt * (4 + sp * 0.65);
      this.clampPlayer(p);
    });

    // Separação suave
    for (let i = 0; i < this.players.length; i++) {
      for (let j = i + 1; j < this.players.length; j++) {
        const a = this.players[i];
        const b = this.players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.01 && d < 2.2) {
          const push = (2.2 - d) * 0.5;
          a.x -= (dx / d) * push; a.y -= (dy / d) * push;
          b.x += (dx / d) * push; b.y += (dy / d) * push;
        }
      }
    }

    this.updateBall(dt, false);

    this.hudTick += dt;
    if (this.hudTick >= 0.06) {
      this.hudTick = 0;
      this.emitHud();
    }
  }

  steerTo(p, tx, ty, spd) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.8) {
      p.vx = (dx / d) * spd;
      p.vy = (dy / d) * spd;
      p.face = Math.atan2(dy, dx);
    } else {
      p.vx *= 0.8;
      p.vy *= 0.8;
    }
  }

  clampPlayer(p) {
    p.x = Math.max(-HALF_W + 0.8, Math.min(HALF_W - 0.8, p.x));
    p.y = Math.max(-HALF_H + 0.8, Math.min(HALF_H - 0.8, p.y));
  }

  updateBall(dt, onlyNet) {
    const b = this.ball;
    if (b.owner && !onlyNet) {
      const o = b.owner;
      b.x = o.x + Math.cos(o.face) * 1.45;
      b.y = o.y + Math.sin(o.face) * 1.45;
      b.z = 0.55;
      b.vx = o.vx; b.vy = o.vy; b.vz = 0;

      this.players.forEach((p) => {
        if (p === o || p.cd > 0) return;
        const d = Math.hypot(p.x - b.x, p.y - b.y);
        if (d < (p.tackleT > 0 ? 2.5 : 1.75) && p.team !== o.team) {
          b.owner = p;
          b.lastTouch = p;
          o.cd = 0.75;
          if (p.team === 0 && p.pos !== 'GOL') this.state.activeIdx = p.id;
          SFX.kick(0.35);
        }
      });
      return;
    }

    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    b.vz -= GRAVITY * dt;

    if (b.z <= 0.55) {
      b.z = 0.55;
      if (Math.abs(b.vz) > 2.2) { b.vz = -b.vz * 0.56; SFX.kick(0.2); }
      else b.vz = 0;
      const f = Math.pow(0.18, dt);
      b.vx *= f; b.vy *= f;
    } else {
      const a = Math.pow(0.76, dt);
      b.vx *= a; b.vy *= a;
    }

    if (onlyNet) {
      if (Math.abs(b.x) > HALF_W + GOAL_D - 0.5) { b.vx *= -0.3; b.x = Math.sign(b.x) * (HALF_W + GOAL_D - 0.5); }
      if (Math.abs(b.y) > GOAL_W / 2 - 0.4) { b.vy *= -0.3; b.y = Math.sign(b.y) * (GOAL_W / 2 - 0.4); }
      return;
    }

    if (b.y < -HALF_H + 0.5) { b.y = -HALF_H + 0.5; b.vy = Math.abs(b.vy) * 0.68; }
    if (b.y > HALF_H - 0.5) { b.y = HALF_H - 0.5; b.vy = -Math.abs(b.vy) * 0.68; }

    if (Math.abs(Math.abs(b.x) - HALF_W) < 0.8 && Math.abs(Math.abs(b.y) - GOAL_W / 2) < 0.7 && b.z < GOAL_H) {
      b.vx = -b.vx * 0.78;
      SFX.post();
    }

    const inGoalY = Math.abs(b.y) < GOAL_W / 2 - 0.3;
    const underBar = b.z < GOAL_H - 0.2;
    if (b.x > HALF_W + 0.3) {
      if (inGoalY && underBar) { this.onGoal(0); return; }
      b.x = HALF_W - 0.4; b.vx = -Math.abs(b.vx) * 0.62;
    } else if (b.x < -HALF_W - 0.3) {
      if (inGoalY && underBar) { this.onGoal(1); return; }
      b.x = -HALF_W + 0.4; b.vx = Math.abs(b.vx) * 0.62;
    }

    if (b.z < 2.2) {
      this.players.forEach((p) => {
        if (b.owner || p.cd > 0) return;
        const d = Math.hypot(p.x - b.x, p.y - b.y);
        const ballSpd = Math.hypot(b.vx, b.vy);
        const reach = p.pos === 'GOL' ? 2.15 : 1.75;
        if (d < reach) {
          if (p.pos === 'GOL' && ballSpd > 22) {
            // Equilibrado: exige chute forte e bem colocado para vencer o goleiro
            const beatChance = Math.min(0.34, (ballSpd - 20) / 56);
            if (Math.random() < beatChance) {
              p.diveT = 0.45;
              p.diveDir = Math.sign(b.y - p.y) || 1;
              p.cd = 0.4;
              return;
            }
            this.state.stats.saves[p.team]++;
            p.diveT = 0.45;
            p.diveDir = Math.sign(b.y - p.y) || 1;
            SFX.kick(0.5);
          }
          b.owner = p;
          b.lastTouch = p;
          if (p.team === 0 && p.pos !== 'GOL') this.state.activeIdx = p.id;
        }
      });
    }
  }

  onGoal(scoringTeam) {
    this.state.mode = 'goal';
    this.state.goalTimer = 2.4;
    this.state.score[scoringTeam]++;
    this.state.kickoffTeam = 1 - scoringTeam;

    const scorer = (this.ball.lastTouch && this.ball.lastTouch.team === scoringTeam)
      ? this.ball.lastTouch
      : this.players.find((p) => p.team === scoringTeam && p.pos === 'ATA');
    const min = Math.min(90, Math.max(1, Math.round((this.state.elapsed / this.state.duration) * 90)));
    this.state.scorers.push(`${scorer.name} (${scoringTeam === 0 ? TEAMS[this.state.homeKey].code : TEAMS[this.state.awayKey].code}) ${min}'`);
    this.state.goalBanner = {
      title: scoringTeam === 0 ? 'GOOOOL!' : 'GOL DO ADVERSÁRIO',
      scorer: `${scorer.name} • ${min}'`,
    };

    // Explosão de confetti 3D
    const cols = ['#00cfff', '#f9c74f', '#ffffff', TEAMS[scoringTeam === 0 ? this.state.homeKey : this.state.awayKey].primary];
    const gx = scoringTeam === 0 ? HALF_W : -HALF_W;
    for (let i = 0; i < 45; i++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.45, 0.08),
        new THREE.MeshBasicMaterial({ color: cols[i % cols.length] })
      );
      m.position.set(gx, 4, (Math.random() - 0.5) * 10);
      this.confettiGroup.add(m);
      this.confetti.push({
        mesh: m,
        vel: new THREE.Vector3((Math.random() - 0.5) * 20, 8 + Math.random() * 14, (Math.random() - 0.5) * 20),
        life: 2.1,
      });
    }

    SFX.whistle(true);
    SFX.cheer(2.0);
    this.emitHud();
  }

  endMatch() {
    this.state.mode = 'fulltime';
    SFX.whistle(true);
    SFX.cheer(1.5);
    this.emitHud();
  }

  syncVisuals(dt) {
    // Jogadores
    this.players.forEach((p) => {
      p.mesh.position.set(p.x, 0, p.y);
      p.mesh.rotation.y = -p.face;
      const sp = Math.hypot(p.vx, p.vy);
      const swing = sp > 0.8 ? Math.sin(p.runPhase) * 0.58 : 0;
      p.legL.rotation.z = swing;
      p.legR.rotation.z = -swing;
      p.armL.rotation.z = -swing * 0.7;
      p.armR.rotation.z = swing * 0.7;
      p.mesh.rotation.x = p.diveT > 0 ? p.diveDir * 0.75 : (p.tackleT > 0 ? -0.4 : 0);
    });

    // Balanço realista das redes no momento do gol
    this.netMeshes.forEach((net, idx) => {
      const targetX = (idx === 0 ? -HALF_W - GOAL_D : HALF_W + GOAL_D);
      const wave = this.state.mode === 'goal' ? Math.sin(this.time * 28) * 0.42 * (this.state.goalTimer / 2.4) : 0;
      net.position.x = targetX + wave;
    });

    // Bola
    this.ballMesh.position.set(this.ball.x, this.ball.z, this.ball.y);
    this.ballMesh.rotation.z -= this.ball.vx * dt * 0.9;
    this.ballMesh.rotation.x += this.ball.vy * dt * 0.9;

    // Anel ativo
    const ap = this.activePlayer();
    if (ap && this.state.mode !== 'lobby') {
      this.activeRing.visible = true;
      this.activeRing.position.set(ap.x, 0.06, ap.y);
      this.powerRing.position.set(ap.x, 0.07, ap.y);
      this.powerRing.material.opacity = this.state.charging ? 0.85 : 0;
      this.powerRing.scale.setScalar(0.8 + this.state.charge * 0.55);
      this.powerRing.material.color.set(this.state.charge > 0.72 ? '#ef476f' : '#f9c74f');
    } else {
      this.activeRing.visible = false;
      this.powerRing.material.opacity = 0;
    }

    // Emoção em tempo real da torcida (cresce quando a bola chega perto das áreas!)
    const danger = Math.max(0, (Math.abs(this.ball.x) - 24) / (HALF_W - 24));
    const targetExc = this.state.mode === 'goal' ? 1.0 : (this.state.mode === 'playing' ? 0.18 + danger * 0.65 : 0.1);
    this.crowdExcitement += (targetExc - this.crowdExcitement) * Math.min(1, dt * 3.0);
    if (this.state.mode === 'playing' || this.state.mode === 'goal') {
      SFX.setCrowdIntensity(this.crowdExcitement);
    }

    // Torcida realista: ola + pulo + emoção proporcional ao lance
    if (this.crowdInst && this.crowdHeadInst) {
      const dummy = new THREE.Object3D();
      const amp = 0.14 + this.crowdExcitement * 0.72;
      const spd = 2.8 + this.crowdExcitement * 9.5;
      for (let i = 0; i < this.crowdData.length; i++) {
        const c = this.crowdData[i];
        const ola = Math.max(0, Math.sin(this.time * 1.9 - c.waveX * 0.08)) * (this.state.mode === 'playing' ? 0.32 : 0.12);
        const hop = Math.abs(Math.sin(this.time * spd + c.phase)) * amp + ola;
        dummy.position.set(c.x, c.y + hop, c.z);
        dummy.scale.set(1, c.scaleY, 1);
        dummy.updateMatrix();
        this.crowdInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(c.x, c.y + 0.85 * c.scaleY + hop, c.z);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        this.crowdHeadInst.setMatrixAt(i, dummy.matrix);
      }
      this.crowdInst.instanceMatrix.needsUpdate = true;
      this.crowdHeadInst.instanceMatrix.needsUpdate = true;
    }

    // Bandeirões tremulando
    this.crowdFlags.forEach((f) => {
      f.mesh.rotation.y = Math.sin(this.time * (3.2 + this.crowdExcitement * 5) + f.phase) * 0.38;
      f.mesh.rotation.z = f.baseRot + Math.cos(this.time * 2.5 + f.phase) * 0.12;
    });

    // Flashes fotográficos
    this.flashPoints.forEach((fp) => {
      fp.timer -= dt * (1 + this.crowdExcitement * 4);
      if (fp.timer <= 0) {
        fp.mesh.visible = Math.random() < (0.08 + this.crowdExcitement * 0.38);
        fp.timer = 0.08 + Math.random() * 0.6;
      }
    });

    // Câmera 2.5D cinematográfica
    if (this.state.mode === 'lobby') {
      const lx = Math.sin(this.time * 0.24) * 20;
      this.camera.position.set(lx, 26, 48);
      this.camera.lookAt(lx * 0.5, 1.5, -18);
    } else {
      const tx = Math.max(-28, Math.min(28, this.ball.x * 0.62));
      const tz = Math.max(-10, Math.min(10, this.ball.y * 0.35));
      this.camTarget.x += (tx - this.camTarget.x) * Math.min(1, dt * 5.0);
      this.camTarget.z += (tz - this.camTarget.z) * Math.min(1, dt * 5.0);
      this.camera.position.set(this.camTarget.x * 0.92, 41, this.camTarget.z + 58);
      this.camera.lookAt(this.camTarget.x, 0, this.camTarget.z - 4);
    }
  }

  emitHud() {
    const ap = this.activePlayer();
    this.onHud({
      mode: this.state.mode,
      homeKey: this.state.homeKey,
      awayKey: this.state.awayKey,
      score: [...this.state.score],
      elapsed: this.state.elapsed,
      duration: this.state.duration,
      half: this.state.half,
      goalBanner: this.state.goalBanner,
      scorers: [...this.state.scorers],
      stats: {
        poss: [...this.state.stats.poss],
        shots: [...this.state.stats.shots],
        passes: [...this.state.stats.passes],
        saves: [...this.state.stats.saves],
      },
      active: ap ? { num: ap.num, name: ap.name, pos: ap.pos, ovr: ap.ovr, stamina: ap.stamina } : null,
      radar: {
        players: this.players.map((p) => ({
          id: p.id, team: p.team, x: p.x / HALF_W, y: p.y / HALF_H, active: p === ap,
        })),
        ball: { x: this.ball.x / HALF_W, y: this.ball.y / HALF_H },
      },
    });
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
