import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, Volume2, VolumeX, RotateCcw, Shuffle, Trophy } from 'lucide-react';
import { TEAMS, TEAM_NAMES, SPONSORS } from './data/teams';
import { FootballEngine } from './game/FootballEngine';
import { SFX } from './game/sfx';

const INITIAL_HUD = {
  mode: 'lobby',
  homeKey: 'Flamengo',
  awayKey: 'Palmeiras',
  score: [0, 0],
  elapsed: 0,
  duration: 180,
  half: 1,
  goalBanner: null,
  scorers: [],
  stats: { poss: [0, 0], shots: [0, 0], passes: [0, 0], saves: [0, 0] },
  active: null,
  radar: { players: [], ball: { x: 0, y: 0 } },
};

export default function App() {
  const hostRef = useRef(null);
  const engineRef = useRef(null);

  const [hud, setHud] = useState(INITIAL_HUD);
  const [screen, setScreen] = useState('splash'); // splash | lobby | match
  const [homeKey, setHomeKey] = useState('Flamengo');
  const [awayKey, setAwayKey] = useState('Palmeiras');
  const [duration, setDuration] = useState(180);
  const [difficulty, setDifficulty] = useState('normal');
  const [theme, setTheme] = useState('night');
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    if (!hostRef.current) return undefined;
    const engine = new FootballEngine(hostRef.current, setHud);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const updateConfig = (partial) => {
    engineRef.current?.setConfig(partial);
  };

  const handleHome = (val) => {
    setHomeKey(val);
    updateConfig({ homeKey: val });
  };
  const handleAway = (val) => {
    setAwayKey(val);
    updateConfig({ awayKey: val });
  };
  const handleTheme = (val) => {
    setTheme(val);
    updateConfig({ theme: val });
  };
  const handleRandom = () => {
    const h = TEAM_NAMES[Math.floor(Math.random() * TEAM_NAMES.length)];
    let a = h;
    while (a === h) a = TEAM_NAMES[Math.floor(Math.random() * TEAM_NAMES.length)];
    setHomeKey(h);
    setAwayKey(a);
    updateConfig({ homeKey: h, awayKey: a });
  };
  const handleStart = () => {
    setScreen('match');
    updateConfig({ homeKey, awayKey, duration, difficulty, theme });
    engineRef.current?.startMatch();
  };
  const handleQuickPlay = () => {
    setHomeKey('Flamengo');
    setAwayKey('Palmeiras');
    setScreen('match');
    updateConfig({ homeKey: 'Flamengo', awayKey: 'Palmeiras', duration: 180, difficulty: 'normal', theme: 'night' });
    engineRef.current?.startMatch();
  };
  const handleMute = () => {
    setMuted(SFX.toggle());
  };

  const hTeam = TEAMS[hud.homeKey] || TEAMS[homeKey];
  const aTeam = TEAMS[hud.awayKey] || TEAMS[awayKey];
  const mm = String(Math.floor(hud.elapsed / 60)).padStart(2, '0');
  const ss = String(Math.floor(hud.elapsed % 60)).padStart(2, '0');
  const matchMin = Math.min(90, Math.floor((hud.elapsed / Math.max(1, hud.duration)) * 90));

  const totPoss = Math.max(1, hud.stats.poss[0] + hud.stats.poss[1]);
  const possH = Math.round((hud.stats.poss[0] / totPoss) * 100);
  const possA = 100 - possH;

  return (
    <div className="arena-root">
      {/* Three.js WebGL 2.5D Engine Mount */}
      <div className="canvas-host" ref={hostRef} />

      {/* Top Left Sponsor Bug */}
      {hud.mode !== 'lobby' && (
        <div className="sponsor-bug">
          <span className="live-dot">● AO VIVO</span>
          <img src="./fredtech-logo.png" alt="FredTech Solutions" />
        </div>
      )}

      {/* Broadcast Scoreboard */}
      {hud.mode !== 'lobby' && (
        <div className="hud-scoreboard">
          <div className="sb-brand">
            <img src="./fredtech-logo.png" alt="FredTech Solutions" />
          </div>
          <div className="sb-team home">
            <span className="sb-name">{hTeam.code}</span>
            <span className="sb-color" style={{ background: hTeam.primary }} />
          </div>
          <div className="sb-score">
            <span>{hud.score[0]}</span>
            <span className="sep">-</span>
            <span>{hud.score[1]}</span>
          </div>
          <div className="sb-team away">
            <span className="sb-color" style={{ background: aTeam.primary }} />
            <span className="sb-name">{aTeam.code}</span>
          </div>
          <div className="sb-clock">
            <span className="sb-time">{matchMin}&apos;</span>
            <span className="sb-half">{mm}:{ss} • {hud.half}ºT</span>
          </div>
        </div>
      )}

      {/* Top Right Tools */}
      <div className="hud-tools">
        <button className="tool-btn" onClick={handleMute}>
          {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          {muted ? 'MUDO' : 'SOM'}
        </button>
        {(hud.mode === 'playing' || hud.mode === 'paused') && (
          <button className="tool-btn" onClick={() => engineRef.current?.togglePause()}>
            <Pause size={14} /> PAUSA
          </button>
        )}
      </div>

      {/* Controls Legend */}
      {hud.mode !== 'lobby' && (
        <div className="controls-hint">
          <span><span className="kbd">WASD</span>/<span className="kbd">↑↓←→</span> Mover</span>
          <span><span className="kbd">SHIFT</span> Sprint</span>
          <span><span className="kbd">ESPAÇO</span>/<span className="kbd">J</span> Passe / Trocar</span>
          <span><span className="kbd">K</span>/<span className="kbd">X</span> Chute (segure) / Carrinho</span>
          <span><span className="kbd">L</span>/<span className="kbd">C</span> Lançamento</span>
          <span><span className="kbd">P</span> Pausa</span>
        </div>
      )}

      {/* Tactical Mini-Radar */}
      {(hud.mode === 'playing' || hud.mode === 'goal') && (
        <div className="radar-box">
          <svg width="156" height="90" viewBox="-54 -34 108 68">
            <rect x="-52" y="-32" width="104" height="64" fill="#092919" stroke="rgba(0,207,255,0.45)" strokeWidth="1" />
            <line x1="0" y1="-32" x2="0" y2="32" stroke="rgba(255,255,255,0.45)" strokeWidth="0.8" />
            <circle cx="0" cy="0" r="9.5" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.8" />
            {hud.radar.players.map((p) => (
              <circle
                key={p.id}
                cx={p.x * 52}
                cy={p.y * 32}
                r={p.active ? 3.2 : 2.3}
                fill={p.team === 0 ? hTeam.primary : aTeam.primary}
                stroke={p.active ? '#00e5ff' : 'none'}
                strokeWidth="1.2"
              />
            ))}
            <circle cx={hud.radar.ball.x * 52} cy={hud.radar.ball.y * 32} r="2" fill="#fff" />
          </svg>
        </div>
      )}

      {/* Active Player Chip */}
      {hud.mode !== 'lobby' && hud.active && (
        <div className="carrier-chip">
          <div className="cc-num">{hud.active.num}</div>
          <div>
            <div className="cc-name">{hud.active.name}</div>
            <div className="cc-sub">{hud.active.pos} • OVR {hud.active.ovr}</div>
            <div className="cc-stam">
              <div className="cc-stam-fill" style={{ width: `${Math.round(hud.active.stamina * 100)}%` }} />
            </div>
          </div>
        </div>
      )}

      {/* Goal Banner */}
      {hud.goalBanner && (
        <div className="goal-banner">
          <div className="gb-card">
            <div className="gb-title">{hud.goalBanner.title}</div>
            <div className="gb-scorer">{hud.goalBanner.scorer}</div>
            <img className="gb-logo" src="./fredtech-logo.png" alt="FredTech Solutions" />
          </div>
        </div>
      )}

      {/* Tela Inicial (Splash Screen) */}
      {hud.mode === 'lobby' && screen === 'splash' && (
        <div className="splash-overlay">
          <div className="splash-grid" />
          <div className="splash-corner tl" />
          <div className="splash-corner tr" />
          <div className="splash-corner bl" />
          <div className="splash-corner br" />

          <div className="splash-content">
            <img className="splash-logo-img" src="./fredtech-logo.png" alt="FredTech Solutions" />
            <div className="splash-kicker">TEMPORADA ATUAL 2026/27 • MOTOR 3D THREE.JS</div>
            <h1 className="splash-title">FOOTSIM <span>2.5D</span></h1>
            <p className="splash-desc">FredTech Arena — Futebol em tempo real com elencos atualizados e transmissão oficial</p>

            <div className="splash-stats">
              <div className="ss-pill"><strong>13</strong><span>Clubes</span></div>
              <div className="ss-pill"><strong>7×7</strong><span>Modo</span></div>
              <div className="ss-pill"><strong>2026/27</strong><span>Temporada</span></div>
              <div className="ss-pill"><strong>3D</strong><span>WebGL</span></div>
            </div>

            <div className="splash-actions">
              <button className="btn-play splash-cta" onClick={() => setScreen('lobby')}>
                <Play size={18} fill="currentColor" /> JOGAR AGORA
              </button>
              <button className="btn-sec splash-cta-sec" onClick={handleQuickPlay}>
                ⚡ PARTIDA RÁPIDA
              </button>
            </div>

            <div className="sponsor-strip splash-sponsors">
              <img src="./fredtech-logo.png" alt="FredTech Solutions" />
              {SPONSORS.map((s) => (
                <span key={s} className="sponsor-pill">{s}</span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Lobby Overlay */}
      {hud.mode === 'lobby' && screen === 'lobby' && (
        <div className="overlay">
          <div className="card">
            <div className="lobby-head">
              <div className="lobby-brand">
                <img src="./fredtech-logo.png" alt="FredTech Solutions" />
                <div>
                  <div className="lobby-title">FOOTSIM 2.5D — FREDTECH ARENA</div>
                  <div className="lobby-sub">React + Vite + Three.js • Elencos 2026/27 &amp; Placas LED</div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn-sec" onClick={() => setScreen('splash')}>‹ Início</button>
                <button className="btn-play" onClick={handleStart}>
                  <Play size={16} fill="currentColor" /> INICIAR PARTIDA
                </button>
              </div>
            </div>

            <div className="vs-grid">
              <TeamPicker
                label="🏠 Time da Casa (Você)"
                value={homeKey}
                onChange={handleHome}
              />
              <div className="vs-mid">VS</div>
              <TeamPicker
                label="✈ Visitante (CPU)"
                value={awayKey}
                onChange={handleAway}
              />
            </div>

            <div className="opts-row">
              <div className="opt-group">
                <label>Duração</label>
                <select value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
                  <option value={90}>Rápida (1:30)</option>
                  <option value={180}>Padrão (3:00)</option>
                  <option value={300}>Completa (5:00)</option>
                  <option value={600}>Estendida (10:00)</option>
                </select>
              </div>
              <div className="opt-group">
                <label>Dificuldade</label>
                <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                  <option value="easy">Fácil</option>
                  <option value="normal">Médio</option>
                  <option value="pro">Pro</option>
                </select>
              </div>
              <div className="opt-group">
                <label>Estádio</label>
                <select value={theme} onChange={(e) => handleTheme(e.target.value)}>
                  <option value="night">Noite (Floodlights)</option>
                  <option value="day">Fim de Tarde</option>
                </select>
              </div>
              <button className="btn-sec" onClick={handleRandom}>
                <Shuffle size={14} /> Sortear Duelo
              </button>
            </div>

            <div className="sponsor-strip">
              <img src="./fredtech-logo.png" alt="FredTech Solutions" />
              {SPONSORS.map((s) => (
                <span key={s} className="sponsor-pill">{s}</span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Pause Overlay */}
      {hud.mode === 'paused' && (
        <div className="overlay">
          <div className="card" style={{ maxWidth: 420, textAlign: 'center' }}>
            <img src="./fredtech-logo.png" alt="FredTech" style={{ height: 36, marginBottom: 10 }} />
            <div className="lobby-title" style={{ marginBottom: 6 }}>PARTIDA PAUSADA</div>
            <div style={{ color: 'var(--dim)', marginBottom: 18 }}>
              {hTeam.code} {hud.score[0]} - {hud.score[1]} {aTeam.code}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button className="btn-play" style={{ justifyContent: 'center' }} onClick={() => engineRef.current?.togglePause()}>
                <Play size={15} fill="currentColor" /> Continuar
              </button>
              <button className="btn-sec" style={{ justifyContent: 'center' }} onClick={handleStart}>
                <RotateCcw size={14} /> Reiniciar
              </button>
              <button className="btn-sec" style={{ justifyContent: 'center' }} onClick={() => { setScreen('lobby'); engineRef.current?.backToLobby(); }}>
                <Trophy size={14} /> Trocar Times
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fulltime Overlay */}
      {hud.mode === 'fulltime' && (
        <div className="overlay">
          <div className="card" style={{ maxWidth: 560, textAlign: 'center' }}>
            <img src="./fredtech-logo.png" alt="FredTech" style={{ height: 32, marginBottom: 6 }} />
            <div className="lobby-sub">FIM DE JOGO • FREDTECH ARENA</div>
            <div className="ft-score">
              <div className="ft-team">{hud.homeKey}</div>
              <div className="ft-num">{hud.score[0]} - {hud.score[1]}</div>
              <div className="ft-team">{hud.awayKey}</div>
            </div>
            <div className="ft-stats">
              <StatRow label="Posse de Bola" vh={`${possH}%`} va={`${possA}%`} bh={possH} ba={possA} />
              <StatRow label="Finalizações" vh={hud.stats.shots[0]} va={hud.stats.shots[1]} bh={hud.stats.shots[0]} ba={hud.stats.shots[1]} />
              <StatRow label="Passes Certos" vh={hud.stats.passes[0]} va={hud.stats.passes[1]} bh={hud.stats.passes[0]} ba={hud.stats.passes[1]} />
              <StatRow label="Defesas GK" vh={hud.stats.saves[0]} va={hud.stats.saves[1]} bh={hud.stats.saves[0]} ba={hud.stats.saves[1]} />
            </div>
            <div style={{ fontSize: 12, color: 'var(--gold)', marginBottom: 16 }}>
              {hud.scorers.length ? `⚽ Gols: ${hud.scorers.join(' · ')}` : 'Placar zerado — grande duelo defensivo!'}
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button className="btn-play" onClick={handleStart}>
                <RotateCcw size={15} /> Revanche
              </button>
              <button className="btn-sec" onClick={() => engineRef.current?.backToLobby()}>
                Escolher Times
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Touch controls on coarse pointers */}
      {hud.mode === 'playing' && (
        <div className="touch-pad">
          <button className="tbtn" onTouchStart={(e) => { e.preventDefault(); engineRef.current?.onPassOrSwitch(); }}>PASSE</button>
          <button
            className="tbtn"
            style={{ borderColor: '#ef476f' }}
            onTouchStart={(e) => { e.preventDefault(); engineRef.current?.onShootStart(); }}
            onTouchEnd={(e) => { e.preventDefault(); engineRef.current?.onShootRelease(); }}
          >
            CHUTE
          </button>
          <button className="tbtn" style={{ borderColor: '#f9c74f' }} onTouchStart={(e) => { e.preventDefault(); engineRef.current?.onLobPass(); }}>LANÇ</button>
        </div>
      )}
    </div>
  );
}

function TeamPicker({ label, value, onChange }) {
  const team = TEAMS[value];
  const isLight = ['#f2f5f7', '#f4f4f4', '#f8f8f8', '#f6f8fa'].includes(team.primary);
  return (
    <div className="team-box">
      <div className="tb-role">
        <span>{label}</span>
        <span className="sponsor-tag">{team.sponsor}</span>
      </div>
      <select className="pick" value={value} onChange={(e) => onChange(e.target.value)}>
        {TEAM_NAMES.map((name) => (
          <option key={name} value={name}>
            {name} ({TEAMS[name].league})
          </option>
        ))}
      </select>
      <div className="kit-preview">
        <div className="kit-shirt" style={{ background: team.primary, color: isLight ? '#111' : '#fff' }}>
          FT
        </div>
        <div className="kit-meta">
          <strong>{team.league}</strong>
          <span>Patrocínio: {team.sponsor}</span>
        </div>
      </div>
      <div className="squad-mini">
        {team.squad.map((pl) => (
          <div className="sm-row" key={pl.num + pl.n}>
            <span className={`sm-pos ${pl.p}`}>{pl.p}</span>
            <span className="sm-name">{pl.num}. {pl.n}</span>
            <span className="sm-ovr">{pl.o}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function StatRow({ label, vh, va, bh, ba }) {
  const sum = Math.max(1, bh + ba);
  return (
    <div className="st-row">
      <div className="st-val">{vh}</div>
      <div>
        <div className="st-lbl">{label}</div>
        <div className="st-bar">
          <div className="bh" style={{ width: `${(bh / sum) * 100}%` }} />
          <div className="ba" style={{ width: `${(ba / sum) * 100}%` }} />
        </div>
      </div>
      <div className="st-val">{va}</div>
    </div>
  );
}
