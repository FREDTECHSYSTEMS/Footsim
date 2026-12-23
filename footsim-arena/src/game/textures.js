import * as THREE from 'three';

export function loadLogoImage() {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = './fredtech-logo.png';
  });
}

export function createPitchTexture(logoImg, isNight = true) {
  const cw = 2048;
  const ch = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');

  // Gramado base com faixas alternadas
  const stripes = 14;
  const sw = cw / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0
      ? (isNight ? '#145e36' : '#20824a')
      : (isNight ? '#196f41' : '#279556');
    ctx.fillRect(i * sw, 0, sw + 1, ch);
  }

  // Ruído sutil de grama
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let i = 0; i < 6000; i++) {
    ctx.fillRect(Math.random() * cw, Math.random() * ch, 3, 2);
  }

  // Margem interna do campo
  const padX = 96;
  const padY = 82;
  const fw = cw - padX * 2;
  const fh = ch - padY * 2;

  // Logo FredTech sutil no círculo central
  if (logoImg) {
    ctx.save();
    ctx.globalAlpha = 0.22;
    const lw = 320;
    const lh = lw * (logoImg.height / logoImg.width);
    ctx.drawImage(logoImg, cw / 2 - lw / 2, ch / 2 - lh / 2, lw, lh);
    ctx.restore();
  }

  // Tapetes de patrocínio nas laterais inferiores/superiores (fora da linha)
  if (logoImg) {
    ctx.save();
    ctx.globalAlpha = 0.85;
    const lw = 260;
    const lh = lw * (logoImg.height / logoImg.width);
    ctx.drawImage(logoImg, cw * 0.27 - lw / 2, ch - padY / 2 - lh / 2, lw, lh);
    ctx.drawImage(logoImg, cw * 0.73 - lw / 2, ch - padY / 2 - lh / 2, lw, lh);
    ctx.restore();
  }

  // Linhas brancas
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 8;
  ctx.strokeRect(padX, padY, fw, fh);

  // Linha de meio-campo
  ctx.beginPath();
  ctx.moveTo(cw / 2, padY);
  ctx.lineTo(cw / 2, ch - padY);
  ctx.stroke();

  // Círculo central
  ctx.beginPath();
  ctx.arc(cw / 2, ch / 2, 148, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(cw / 2, ch / 2, 11, 0, Math.PI * 2);
  ctx.fill();

  // Grandes áreas
  const penW = 290;
  const penH = 560;
  ctx.strokeRect(padX, ch / 2 - penH / 2, penW, penH);
  ctx.strokeRect(cw - padX - penW, ch / 2 - penH / 2, penW, penH);

  // Pequenas áreas
  const sixW = 108;
  const sixH = 260;
  ctx.strokeRect(padX, ch / 2 - sixH / 2, sixW, sixH);
  ctx.strokeRect(cw - padX - sixW, ch / 2 - sixH / 2, sixW, sixH);

  // Pontos de pênalti & arcos
  const penSpot = 205;
  [padX + penSpot, cw - padX - penSpot].forEach((px, idx) => {
    ctx.beginPath();
    ctx.arc(px, ch / 2, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    if (idx === 0) ctx.arc(px, ch / 2, 130, -0.68, 0.68);
    else ctx.arc(px, ch / 2, 130, Math.PI - 0.68, Math.PI + 0.68);
    ctx.stroke();
  });

  // Escanteios
  const cr = 34;
  ctx.beginPath(); ctx.arc(padX, padY, cr, 0, Math.PI / 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cw - padX, padY, cr, Math.PI / 2, Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.arc(cw - padX, ch - padY, cr, Math.PI, Math.PI * 1.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(padX, ch - padY, cr, Math.PI * 1.5, Math.PI * 2); ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createAdBoardStripTexture(logoImg, repeatPanels = 6) {
  const pw = 512;
  const ph = 128;
  const slides = [
    { type: 'logo', bg: '#03152a', accent: '#00cfff' },
    { type: 'text', title: 'CONVERSIO', sub: 'FREDTECH SYSTEM', bg: '#031f3b', accent: '#00e5ff' },
    { type: 'text', title: 'OMNIA', sub: 'FREDTECH SYSTEM', bg: '#061c34', accent: '#06d6a0' },
    { type: 'logo', bg: '#041d34', accent: '#00cfff' },
    { type: 'text', title: 'SCHOLARIUM', sub: 'FREDTECH SYSTEM', bg: '#101d36', accent: '#f9c74f' },
    { type: 'text', title: 'SALUSMENTIS', sub: 'FREDTECH SYSTEM', bg: '#072430', accent: '#38bdf8' },
    { type: 'text', title: 'FREDTECH MEDICAL', sub: 'SAÚDE & TECNOLOGIA', bg: '#051f2d', accent: '#06d6a0' },
  ];

  const canvas = document.createElement('canvas');
  canvas.width = pw * repeatPanels;
  canvas.height = ph;
  const ctx = canvas.getContext('2d');

  for (let i = 0; i < repeatPanels; i++) {
    const x = i * pw;
    const s = slides[i % slides.length];

    ctx.fillStyle = s.bg;
    ctx.fillRect(x, 0, pw, ph);

    // Glow LED
    const g = ctx.createLinearGradient(x, 0, x, ph);
    g.addColorStop(0, 'rgba(0,207,255,0.22)');
    g.addColorStop(0.5, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,207,255,0.20)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, pw, ph);

    // Borda lateral
    ctx.strokeStyle = s.accent;
    ctx.lineWidth = 4;
    ctx.strokeRect(x + 2, 2, pw - 4, ph - 4);

    // Scanlines LED
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let y = 4; y < ph; y += 6) ctx.fillRect(x, y, pw, 2);

    if (s.type === 'logo' && logoImg) {
      const aspect = logoImg.width / logoImg.height;
      let dh = ph - 18;
      let dw = dh * aspect;
      if (dw > pw - 28) {
        dw = pw - 28;
        dh = dw / aspect;
      }
      ctx.drawImage(logoImg, x + (pw - dw) / 2, (ph - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 36px "Exo 2", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.title || 'FREDTECH SOLUTIONS', x + pw / 2, ph * 0.42);
      ctx.fillStyle = s.accent;
      ctx.font = '700 18px "Rajdhani", sans-serif';
      ctx.fillText(s.sub || 'PATROCINADOR OFICIAL', x + pw / 2, ph * 0.76);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  return tex;
}

export function createJerseyTexture(team, isGk, num) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = isGk ? team.gk : team.primary;
  ctx.fillRect(0, 0, 256, 256);

  if (!isGk) {
    ctx.fillStyle = team.secondary;
    if (team.pattern === 'stripes') {
      for (let x = 24; x < 256; x += 48) ctx.fillRect(x, 0, 22, 256);
    } else if (team.pattern === 'hoops') {
      for (let y = 30; y < 256; y += 52) ctx.fillRect(0, y, 256, 24);
    } else if (team.pattern === 'sash') {
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(75, 0); ctx.lineTo(256, 256); ctx.lineTo(180, 256);
      ctx.closePath();
      ctx.fill();
    } else if (team.pattern === 'stripe-center') {
      ctx.fillRect(104, 0, 48, 256);
    }
  }

  // Patrocinador máster na frente
  const lightBase = ['#f2f5f7', '#f4f4f4', '#f8f8f8', '#f6f8fa'].includes(isGk ? team.gk : team.primary);
  ctx.fillStyle = lightBase ? '#061a2e' : '#ffffff';
  ctx.font = '800 22px "Exo 2", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(team.sponsor.split(' ')[0], 128, 122);

  // Número grande no torso
  ctx.font = '900 44px "Exo 2", sans-serif';
  ctx.fillStyle = lightBase ? 'rgba(6,26,46,0.9)' : 'rgba(255,255,255,0.92)';
  ctx.fillText(String(num), 128, 188);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBallTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f8fbff';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#0c1f33';
  const spots = [[32,32],[96,24],[160,34],[224,28],[64,88],[128,92],[192,86]];
  spots.forEach(([sx, sy]) => {
    ctx.beginPath();
    ctx.arc(sx, sy, 14, 0, Math.PI * 2);
    ctx.fill();
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createNetTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  // Malha hexagonal/losango de nylon realista
  ctx.strokeStyle = 'rgba(242, 249, 255, 0.88)';
  ctx.lineWidth = 3.2;
  const step = 32;
  for (let i = -size; i < size * 2; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i, size);
    ctx.lineTo(i + size, 0);
    ctx.stroke();
  }

  // Nós sutis nos cruzamentos
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  for (let y = 0; y <= size; y += step / 2) {
    for (let x = 0; x <= size; x += step / 2) {
      if ((x + y) % step === 0) {
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  return tex;
}
