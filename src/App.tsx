import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AudioLines, Bookmark, Check, ChevronDown, Clock3, CloudRain, Coffee, Disc3, Flame, Headphones, Heart, Leaf, ListMusic, Moon, MoreHorizontal, Pause, Play, Plus, Search, Settings2, Share2, Sparkles, Trash2, TrainFront, X } from 'lucide-react';

type Sound = { id: string; name: string; category: string; icon: string; color: string; kind: string; favorite?: boolean };
type Layer = { id: string; volume: number; on: boolean };
type Mix = { id: string; name: string; description: string; layers: Layer[]; savedAt?: number };
const SOUNDS: Sound[] = [
  { id: 'rain', name: 'Дождь', category: 'Природа', icon: 'rain', color: '#91aaa2', kind: 'rain' },
  { id: 'fire', name: 'Камин', category: 'Уют', icon: 'fire', color: '#b89579', kind: 'fire' },
  { id: 'forest', name: 'Ночной лес', category: 'Природа', icon: 'forest', color: '#8fa99b', kind: 'forest' },
  { id: 'train', name: 'Поезд', category: 'Путешествие', icon: 'train', color: '#9e9c91', kind: 'train' },
  { id: 'vinyl', name: 'Виниловый шум', category: 'Фон', icon: 'vinyl', color: '#a99b87', kind: 'vinyl' },
  { id: 'piano', name: 'Далёкое пианино', category: 'Музыка', icon: 'piano', color: '#a1a0b0', kind: 'piano' },
  { id: 'synth', name: 'Мягкий синтезатор', category: 'Музыка', icon: 'synth', color: '#8ea5a8', kind: 'synth' },
];
const PRESETS: Mix[] = [
  { id: 'focus', name: 'Сосредоточиться', description: 'Тихий фон для ясных мыслей', layers: [{ id: 'rain', volume: 46, on: true }, { id: 'synth', volume: 22, on: true }, { id: 'vinyl', volume: 12, on: true }] },
  { id: 'cozy', name: 'Уютный вечер', description: 'Мягкое тепло и спокойствие', layers: [{ id: 'fire', volume: 48, on: true }, { id: 'rain', volume: 28, on: true }, { id: 'piano', volume: 18, on: true }] },
  { id: 'woods', name: 'Ночной лес', description: 'Тишина под звёздным небом', layers: [{ id: 'forest', volume: 42, on: true }, { id: 'synth', volume: 14, on: true }] },
];
const DEFAULT_MIX: Mix = { id: 'current', name: 'Дождливый вечер', description: 'Спокойный ритм для больших мыслей', layers: [{ id: 'rain', volume: 48, on: true }, { id: 'fire', volume: 24, on: true }] };
const CATEGORIES = ['Все звуки', 'Природа', 'Уют', 'Путешествие', 'Фон', 'Музыка'];
const read = <T,>(key: string, fallback: T): T => { try { const x = localStorage.getItem(key); return x ? JSON.parse(x) as T : fallback; } catch { return fallback; } };
function Icon({ sound, size = 21 }: { sound: Sound; size?: number }) {
  const props = { size, strokeWidth: 1.7 };
  if (sound.icon === 'rain') return <CloudRain {...props}/>;
  if (sound.icon === 'fire') return <Flame {...props}/>;
  if (sound.icon === 'forest') return <Leaf {...props}/>;
  if (sound.icon === 'train') return <TrainFront {...props}/>;
  if (sound.icon === 'vinyl') return <Disc3 {...props}/>;
  if (sound.icon === 'piano') return <span className="piano-icon">♫</span>;
  return <AudioLines {...props}/>;
}

// Every sound is generated locally by Web Audio; no remote audio assets are loaded.
function useSoundEngine() {
  const ctx = useRef<AudioContext | null>(null);
  const nodes = useRef<Map<string, { gain: GainNode; sources: AudioScheduledSourceNode[] }>>(new Map());
  const getContext = () => ctx.current ?? (ctx.current = new AudioContext());
  const start = useCallback(async (sound: Sound, volume: number) => {
    const audio = getContext(); if (audio.state === 'suspended') await audio.resume();
    nodes.current.get(sound.id)?.sources.forEach(s => { try { s.stop(); } catch { /* already stopped */ } });
    const gain = audio.createGain(); gain.gain.value = 0; gain.connect(audio.destination);
    const target = Math.max(0.001, volume / 100 * 0.18); gain.gain.setTargetAtTime(target, audio.currentTime, .35);
    const sources: AudioScheduledSourceNode[] = [];
    const noise = (type: BiquadFilterType, freq: number, q = 0.6) => {
      const size = audio.sampleRate * 5, buffer = audio.createBuffer(1, size, audio.sampleRate), data = buffer.getChannelData(0);
      for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * (sound.id === 'vinyl' ? .28 : .65);
      const src = audio.createBufferSource(); src.buffer = buffer; src.loop = true;
      const filter = audio.createBiquadFilter(); filter.type = type; filter.frequency.value = freq; filter.Q.value = q;
      const local = audio.createGain(); local.gain.value = 0.7; src.connect(filter); filter.connect(local); local.connect(gain); src.start(); sources.push(src);
    };
    if (sound.kind === 'rain') { noise('lowpass', 2400); noise('highpass', 4400); }
    else if (sound.kind === 'fire') { noise('lowpass', 700, .3); }
    else if (sound.kind === 'forest') { noise('lowpass', 1300); }
    else if (sound.kind === 'train') { noise('lowpass', 380, .4); }
    else if (sound.kind === 'vinyl') { noise('lowpass', 7200); }
    else {
      const osc = audio.createOscillator(), filter = audio.createBiquadFilter(), env = audio.createGain();
      osc.type = sound.kind === 'piano' ? 'sine' : 'triangle'; osc.frequency.value = sound.kind === 'piano' ? 220 : 110;
      filter.type = 'lowpass'; filter.frequency.value = sound.kind === 'piano' ? 620 : 420; env.gain.value = sound.kind === 'piano' ? .24 : .35;
      osc.connect(filter); filter.connect(env); env.connect(gain); osc.start(); sources.push(osc);
      if (sound.kind === 'piano') { const lfo = audio.createOscillator(), mod = audio.createGain(); lfo.frequency.value = .12; mod.gain.value = 4; lfo.connect(mod); mod.connect(osc.frequency); lfo.start(); sources.push(lfo); }
    }
    nodes.current.set(sound.id, { gain, sources });
  }, []);
  const stop = useCallback((id: string, seconds = 0.35) => {
    const n = nodes.current.get(id); if (!n || !ctx.current) return;
    n.gain.gain.setTargetAtTime(0, ctx.current.currentTime, Math.max(.08, seconds / 4));
    window.setTimeout(() => { n.sources.forEach(s => { try { s.stop(); } catch { /* already stopped */ } }); if (nodes.current.get(id) === n) nodes.current.delete(id); }, Math.ceil(seconds * 1000) + 100);
  }, []);
  const setVolume = useCallback((id: string, volume: number) => { const n = nodes.current.get(id); if (n && ctx.current) n.gain.gain.setTargetAtTime(Math.max(.001, volume / 100 * .18), ctx.current.currentTime, .15); }, []);
  const fadeAll = useCallback((seconds: number) => nodes.current.forEach((_, id) => stop(id, seconds)), [stop]);
  return { start, stop, setVolume, fadeAll };
}

export default function App() {
  const [mix, setMix] = useState<Mix>(() => read('vibe-current', DEFAULT_MIX));
  const [saved, setSaved] = useState<Mix[]>(() => read('vibe-saved', []));
  const [favorites, setFavorites] = useState<string[]>(() => read('vibe-favorites', []));
  const [recent, setRecent] = useState<Mix[]>(() => read('vibe-recent', []));
  const [playing, setPlaying] = useState(false);
  const [timer, setTimer] = useState(0); const [timerMode, setTimerMode] = useState<'sleep' | 'pomodoro'>('sleep');
  const [timerInput, setTimerInput] = useState(30); const [timerOpen, setTimerOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false); const [saveName, setSaveName] = useState('');
  const [adding, setAdding] = useState(false); const [query, setQuery] = useState(''); const [category, setCategory] = useState('Все звуки');
  const [page, setPage] = useState('Студия'); const [toast, setToast] = useState(''); const [shareFallback, setShareFallback] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false); const [fadeSeconds, setFadeSeconds] = useState(() => read('vibe-fade-seconds', 12));
  const engine = useSoundEngine();
  const startedLayers = useRef(new Set<string>());
  const timerFadeOut = useRef(false);
  const liveLayers = mix.layers.filter(x => x.on);
  const composedMix = useMemo(() => ({ ...mix, layers: mix.layers }), [mix]);
  const activeList = page === 'Избранное' ? SOUNDS.filter(s => favorites.includes(s.id)) : SOUNDS;
  const searchResults = activeList.filter(s => (!query || `${s.name} ${s.category}`.toLowerCase().includes(query.toLowerCase())) && (category === 'Все звуки' || s.category === category));
  const notify = useCallback((message: string) => { setToast(message); window.setTimeout(() => setToast(''), 2600); }, []);
  useEffect(() => { localStorage.setItem('vibe-current', JSON.stringify(mix)); }, [mix]);
  useEffect(() => { localStorage.setItem('vibe-saved', JSON.stringify(saved)); }, [saved]);
  useEffect(() => { localStorage.setItem('vibe-favorites', JSON.stringify(favorites)); }, [favorites]);
  useEffect(() => { localStorage.setItem('vibe-recent', JSON.stringify(recent)); }, [recent]);
  useEffect(() => { localStorage.setItem('vibe-fade-seconds', JSON.stringify(fadeSeconds)); }, [fadeSeconds]);
  useEffect(() => {
    const encoded = new URLSearchParams(location.search).get('mix'); if (!encoded) return;
    try { const decoded = JSON.parse(decodeURIComponent(escape(atob(encoded)))) as Mix; if (decoded && Array.isArray(decoded.layers)) { setMix(decoded); setPlaying(false); notify('Микс из ссылки загружен'); } }
    catch { notify('Не удалось прочитать микс из ссылки'); }
    history.replaceState(null, '', location.pathname);
  // Only process a shared mix on initial load.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!playing) return;
    let cancelled = false;
    for (const layer of liveLayers) { const sound = SOUNDS.find(s => s.id === layer.id); if (sound) { startedLayers.current.add(layer.id); engine.start(sound, layer.volume).catch(() => { if (!cancelled) { startedLayers.current.delete(layer.id); setPlaying(false); notify('Браузер не смог запустить звук. Нажмите воспроизведение ещё раз.'); } }); } }
    return () => { cancelled = true; for (const id of startedLayers.current) engine.stop(id, timerFadeOut.current ? fadeSeconds : 0.35); startedLayers.current.clear(); timerFadeOut.current = false; };
  // Playback is started only by the user's play action; layer edits are applied below.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);
  useEffect(() => { if (!playing) return; for (const layer of mix.layers) { if (layer.on) { if (!startedLayers.current.has(layer.id)) { const sound = SOUNDS.find(s => s.id === layer.id); if (sound) { startedLayers.current.add(layer.id); engine.start(sound, layer.volume).catch(() => { startedLayers.current.delete(layer.id); setPlaying(false); notify('Не удалось запустить этот звук.'); }); } } else engine.setVolume(layer.id, layer.volume); } else if (startedLayers.current.has(layer.id)) { engine.stop(layer.id); startedLayers.current.delete(layer.id); } } for (const id of [...startedLayers.current]) if (!mix.layers.some(l => l.id === id)) { engine.stop(id); startedLayers.current.delete(id); } }, [mix, playing, engine, notify]);
  useEffect(() => { if (!timer) return; const tick = window.setInterval(() => setTimer(t => {
    if (t <= 1) { window.clearInterval(tick); timerFadeOut.current = true; setPlaying(false); notify('Таймер завершён — микс затихает'); return 0; } return t - 1;
  }), 1000); return () => window.clearInterval(tick); }, [timer > 0]);
  useEffect(() => { const onKey = (e: KeyboardEvent) => { const target = e.target as HTMLElement; if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); document.querySelector<HTMLInputElement>('.search-box input, .library-search input')?.focus(); return; } if (e.code === 'Space' && !['INPUT', 'TEXTAREA', 'BUTTON'].includes(target?.tagName)) { e.preventDefault(); setPlaying(p => !p); } }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); }, []);
  const togglePlay = () => { if (!liveLayers.length) { notify('Добавьте в микс хотя бы один звук'); return; } setPlaying(p => !p); };
  const updateLayer = (id: string, change: Partial<Layer>) => setMix(m => ({ ...m, layers: m.layers.map(l => l.id === id ? { ...l, ...change } : l) }));
  const addLayer = (id: string) => { if (mix.layers.some(l => l.id === id)) return; setMix(m => ({ ...m, layers: [...m.layers, { id, volume: 35, on: true }] })); setAdding(false); notify('Звук добавлен в микс'); };
  const loadMix = (next: Mix) => { setMix({ ...next, id: 'current' }); setPlaying(false); setPage('Студия'); setRecent(r => [{ ...next, savedAt: Date.now() }, ...r.filter(x => x.id !== next.id)].slice(0, 8)); notify(`Загружен микс «${next.name}»`); };
  const saveMix = () => { const name = saveName.trim(); if (!name) return; const item = { ...composedMix, id: `saved-${Date.now()}`, name, savedAt: Date.now() }; setSaved(s => [item, ...s]); setMix(m => ({ ...m, name })); setSaveName(''); setSaveOpen(false); notify('Микс сохранён'); };
  const shareMix = async () => { const data = btoa(unescape(encodeURIComponent(JSON.stringify(composedMix)))); const url = `${location.origin}${location.pathname}?mix=${data}`; try { await navigator.clipboard.writeText(url); notify('Ссылка на микс скопирована'); setShareFallback(''); } catch { setShareFallback(url); notify('Скопируйте ссылку из поля ниже'); } };
  const removeSaved = (id: string) => { setSaved(s => s.filter(x => x.id !== id)); notify('Микс удалён'); };
  const startTimer = () => { setTimer(Math.max(1, timerInput) * 60); setTimerOpen(false); notify(timerMode === 'sleep' ? 'Таймер сна запущен' : 'Сессия Помодоро началась'); };
  const timeLabel = `${String(Math.floor(timer / 60)).padStart(2, '0')}:${String(timer % 60).padStart(2, '0')}`;

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#studio" onClick={() => setPage('Студия')}><span className="brand-mark"><AudioLines size={20}/></span>VibeStream</a>
      <p className="side-label">ПРОСТРАНСТВО</p>
      <nav className="nav-list" aria-label="Главная навигация">
        {[["Студия", Headphones], ["Обзор звуков", AudioLines], ["Избранное", Heart], ["Недавние миксы", Clock3], ["Мои миксы", Bookmark]].map(([label, Ic]) => { const IconComp = Ic as typeof Headphones; return <button key={label as string} className={`nav-item ${page === label ? 'active' : ''}`} onClick={() => { setPage(label as string); if (label === 'Обзор звуков') { setCategory('Все звуки'); setQuery(''); } }}><IconComp size={18}/><span>{label as string}</span>{label === 'Мои миксы' && saved.length > 0 && <span className="nav-count">{saved.length}</span>}</button>; })}
      </nav>
      <div className="sidebar-spacer"/>
      <div className="sidebar-note"><span className="note-icon"><Sparkles size={16}/></span><b>Найдите свой ритм</b><p>Несколько слоёв — и пространство звучит по-новому.</p><button onClick={() => setPage('Обзор звуков')}>Выбрать звуки <span>↗</span></button></div>
      <div className="user-chip"><div className="avatar">V</div><div><b>Моя студия</b><span>Всё сохраняется здесь</span></div><MoreHorizontal size={18}/></div>
    </aside>
    <main className="main-content">
      <header className="topbar"><div className="mobile-brand"><span className="brand-mark"><AudioLines size={18}/></span>VibeStream</div><div className="crumb">Студия <span>/</span> <b>{page}</b></div><div className="top-actions"><button className="icon-btn" aria-label="Настройки" onClick={() => setSettingsOpen(true)}><Settings2 size={18}/></button><button className="profile-dot" aria-label="Профиль">V</button></div></header>
      <div className="page-wrap">
        {page === 'Студия' && <>
          <section className="welcome-row"><div><div className="eyebrow"><span className="live-dot"/>ВАША ТИХАЯ СТОРОНА</div><h1>Создайте своё<br className="desktop-break"/> пространство.</h1><p>Звуки, которые помогают настроиться на себя.</p></div><div className="search-box"><Search size={17}/><input aria-label="Поиск звуков" placeholder="Найти звук..." value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && query.trim()) { setPage('Обзор звуков'); setCategory('Все звуки'); } }}/><kbd>⌘ K</kbd></div></section>
          <section className="player-card"><div className="player-top"><div className="cover-mark"><AudioLines size={28}/></div><div className="track-info"><div className="track-kicker">ТЕКУЩАЯ АТМОСФЕРА</div><h2>{mix.name}</h2><p>{mix.description}</p></div><button className="save-current" onClick={() => { setSaveName(mix.name); setSaveOpen(true); }} aria-label="Сохранить микс"><Bookmark size={18}/></button></div>
            <div className={`sound-visual ${playing ? 'is-playing' : ''}`} aria-label={playing ? 'Воспроизведение' : 'Воспроизведение приостановлено'}>{Array.from({ length: 60 }, (_, i) => <span key={i} style={{ height: `${10 + ((i * 13 + 19) % 35)}%`, opacity: .35 + ((i * 7) % 60) / 100 }}/>)}</div>
            <div className="player-controls"><button className="play-btn" onClick={togglePlay} aria-label={playing ? 'Пауза' : 'Воспроизвести'}>{playing ? <Pause size={18} fill="currentColor"/> : <Play size={18} fill="currentColor"/>}</button><div className="playing-state"><span className={playing ? 'equalizer' : 'state-dot'}>{playing && <><i/><i/><i/></>}</span>{playing ? 'Звучит сейчас' : 'На паузе'} <span className="state-divider">·</span> {liveLayers.length} {liveLayers.length === 1 ? 'слой' : 'слоя'}</div><div className="player-right"><button className={`timer-pill ${timer ? 'timer-on' : ''}`} onClick={() => setTimerOpen(true)}><Clock3 size={15}/>{timer ? timeLabel : 'Таймер'}{timer > 0 && <span className="timer-remove" onClick={e => { e.stopPropagation(); setTimer(0); }}>×</span>}</button><button className="share-btn" onClick={shareMix}><Share2 size={15}/><span>Поделиться</span></button></div></div>
          </section>
          {shareFallback && <div className="fallback-link"><span>Скопируйте ссылку вручную</span><input value={shareFallback} readOnly onFocus={e => e.currentTarget.select()}/><button onClick={() => setShareFallback('')} aria-label="Закрыть"><X size={15}/></button></div>}
          <section className="mood-row"><div><span className="section-overline">МАЛЕНЬКИЙ РИТУАЛ</span><h2>Настроение дня</h2></div><span className="mood-date">СРЕДА, 3 ДЕКАБРЯ</span></section>
          <section className="preset-grid">{PRESETS.map((preset, i) => <button className={`preset-card mood-${i}`} key={preset.id} onClick={() => loadMix(preset)}><span className="preset-icon">{i === 0 ? <Sparkles size={17}/> : i === 1 ? <Coffee size={17}/> : <Moon size={17}/>}</span><span className="preset-title">{preset.name}</span><span className="preset-description">{preset.description}</span><span className="preset-play"><Play size={13} fill="currentColor"/></span></button>)}</section>
          <section className="mix-heading"><div><span className="section-overline">СЛОИ АТМОСФЕРЫ</span><h2>Ваш микс <span className="layer-count">{mix.layers.length}</span></h2></div><button className="add-btn" onClick={() => setAdding(v => !v)}><Plus size={16}/><span>Добавить звук</span><ChevronDown size={14}/></button></section>
          {adding && <div className="add-popover"><div className="popover-head"><b>Добавить в микс</b><button onClick={() => setAdding(false)} aria-label="Закрыть"><X size={15}/></button></div>{SOUNDS.filter(s => !mix.layers.some(l => l.id === s.id)).map(s => <button key={s.id} className="add-option" onClick={() => addLayer(s.id)}><span className="sound-icon small" style={{ color: s.color }}><Icon sound={s} size={17}/></span><span>{s.name}</span><Plus size={15}/></button>)}{mix.layers.length === SOUNDS.length && <p className="all-added">Все звуки уже в миксе</p>}</div>}
          <section className="layer-list">{mix.layers.length ? mix.layers.map(layer => { const sound = SOUNDS.find(s => s.id === layer.id)!; return <article className={`layer-row ${layer.on ? '' : 'muted-layer'}`} key={layer.id}><div className="sound-icon" style={{ color: sound.color, background: `${sound.color}12` }}><Icon sound={sound}/></div><div className="layer-name"><b>{sound.name}</b><span>{sound.category}</span></div><button className={`toggle ${layer.on ? 'checked' : ''}`} role="switch" aria-checked={layer.on} aria-label={`${layer.on ? 'Выключить' : 'Включить'}: ${sound.name}`} onClick={() => updateLayer(layer.id, { on: !layer.on })}><span/></button><div className="range-wrap"><input aria-label={`Громкость звука ${sound.name}`} type="range" min="0" max="100" value={layer.volume} style={{ '--range': `${layer.volume}%` } as React.CSSProperties} onChange={e => updateLayer(layer.id, { volume: Number(e.target.value) })}/></div><span className="volume-label">{layer.volume}<small>%</small></span><button className={`favorite-btn ${favorites.includes(sound.id) ? 'favorited' : ''}`} aria-label={favorites.includes(sound.id) ? 'Убрать из избранного' : 'В избранное'} onClick={() => setFavorites(f => f.includes(sound.id) ? f.filter(x => x !== sound.id) : [...f, sound.id])}><Heart size={16} fill={favorites.includes(sound.id) ? 'currentColor' : 'none'}/></button><button className="remove-btn" aria-label={`Удалить ${sound.name} из микса`} onClick={() => { engine.stop(layer.id); setMix(m => ({ ...m, layers: m.layers.filter(l => l.id !== layer.id) })); }}><X size={16}/></button></article>; }) : <div className="empty-card"><AudioLines size={22}/><b>Начните с чистого листа</b><span>Добавьте звук, чтобы собрать свою атмосферу.</span><button className="add-btn" onClick={() => setAdding(true)}><Plus size={16}/>Добавить звук</button></div>}</section>
          <div className="studio-hint"><span>i</span> Все звуки синтезируются в браузере — начните воспроизведение, чтобы услышать их.</div>
        </>}
        {page !== 'Студия' && <section className="library-page"><div className="eyebrow"><span className="live-dot"/>{page === 'Обзор звуков' ? 'ЗВУКОВАЯ ПАЛИТРА' : 'ВАША КОЛЛЕКЦИЯ'}</div><h1>{page}</h1><p className="library-intro">{page === 'Обзор звуков' ? 'Добавьте к своему миксу звучание, которое подходит именно вам.' : page === 'Избранное' ? 'Звуки, которые вы отметили сердцем.' : page === 'Мои миксы' ? 'Сохранённые атмосферы всегда под рукой.' : 'Недавно звучавшие пространства.'}</p>
          {(page === 'Обзор звуков' || page === 'Избранное') && <><div className="library-search"><Search size={17}/><input placeholder="Поиск звуков" value={query} onChange={e => setQuery(e.target.value)}/></div><div className="category-row">{CATEGORIES.map(c => <button key={c} className={category === c ? 'selected' : ''} onClick={() => setCategory(c)}>{c}</button>)}</div><div className="sound-library">{searchResults.map(sound => <div className="library-sound" key={sound.id}><div className="sound-icon" style={{ color: sound.color, background: `${sound.color}12` }}><Icon sound={sound}/></div><div><b>{sound.name}</b><span>{sound.category} · генеративный звук</span></div><button className={`favorite-btn ${favorites.includes(sound.id) ? 'favorited' : ''}`} onClick={() => setFavorites(f => f.includes(sound.id) ? f.filter(x => x !== sound.id) : [...f, sound.id])} aria-label="В избранное"><Heart size={16} fill={favorites.includes(sound.id) ? 'currentColor' : 'none'}/></button><button className="library-add" disabled={mix.layers.some(l => l.id === sound.id)} onClick={() => addLayer(sound.id)}>{mix.layers.some(l => l.id === sound.id) ? <Check size={16}/> : <Plus size={16}/>}</button></div>)}</div>{!searchResults.length && <div className="empty-card"><Heart size={22}/><b>Пока здесь тихо</b><span>{page === 'Избранное' ? 'Отмечайте сердцем звуки, которые вам нравятся.' : 'По вашему запросу ничего не нашлось.'}</span></div>}</>}
          {page === 'Мои миксы' && <div className="mix-library">{saved.length ? saved.map(item => <article className="saved-mix" key={item.id}><div className="saved-cover"><AudioLines size={22}/></div><div className="saved-info"><b>{item.name}</b><span>{item.layers.length} звука · {item.layers.filter(l => l.on).length} активны</span></div><button className="open-mix" onClick={() => loadMix(item)}><Play size={14} fill="currentColor"/> Открыть</button><button className="remove-btn" aria-label="Удалить микс" onClick={() => removeSaved(item.id)}><Trash2 size={16}/></button></article>) : <div className="empty-card"><Bookmark size={22}/><b>Сохранённых миксов пока нет</b><span>Соберите атмосферу и сохраните её здесь.</span><button className="add-btn" onClick={() => setPage('Студия')}>Перейти в студию</button></div>}</div>}
          {page === 'Недавние миксы' && <div className="mix-library">{recent.length ? recent.map(item => <article className="saved-mix" key={`${item.id}-${item.savedAt}`}><div className="saved-cover"><ListMusic size={22}/></div><div className="saved-info"><b>{item.name}</b><span>{item.layers.length} звука</span></div><button className="open-mix" onClick={() => loadMix(item)}><Play size={14} fill="currentColor"/> Открыть</button></article>) : <div className="empty-card"><Clock3 size={22}/><b>Пока нет недавних миксов</b><span>Загруженные пресеты появятся здесь.</span><button className="add-btn" onClick={() => setPage('Студия')}>Перейти в студию</button></div>}</div>}
        </section>}
        <footer className="footer-note"><span>VibeStream</span><span>Звучите в своём ритме <span className="footer-spark">✳</span></span><button onClick={() => setSettingsOpen(true)}>Настройки</button></footer>
      </div>
    </main>
    <nav className="mobile-nav" aria-label="Навигация"><button className={page === 'Студия' ? 'on' : ''} onClick={() => setPage('Студия')}><Headphones/><span>Студия</span></button><button className={page === 'Обзор звуков' ? 'on' : ''} onClick={() => { setPage('Обзор звуков'); setCategory('Все звуки'); }}><AudioLines/><span>Звуки</span></button><button className={page === 'Избранное' ? 'on' : ''} onClick={() => setPage('Избранное')}><Heart/><span>Избранное</span></button><button className={page === 'Мои миксы' ? 'on' : ''} onClick={() => setPage('Мои миксы')}><Bookmark/><span>Миксы</span></button></nav>
    {timerOpen && <div className="modal-backdrop" onClick={() => setTimerOpen(false)}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="timer-heading" onClick={e => e.stopPropagation()}><button className="modal-close" onClick={() => setTimerOpen(false)} aria-label="Закрыть"><X size={18}/></button><div className="modal-icon"><Clock3 size={19}/></div><span className="section-overline">ВРЕМЯ ДЛЯ СЕБЯ</span><h2 id="timer-heading">Таймер</h2><p>Пусть звук мягко завершит ваш ритуал.</p><div className="mode-switch"><button className={timerMode === 'sleep' ? 'selected' : ''} onClick={() => { setTimerMode('sleep'); setTimerInput(30); }}>Сон</button><button className={timerMode === 'pomodoro' ? 'selected' : ''} onClick={() => { setTimerMode('pomodoro'); setTimerInput(25); }}>Помодоро</button></div><label className="duration-label">Длительность <b>{timerInput} мин</b></label><input className="duration-range" type="range" min="5" max={timerMode === 'sleep' ? '120' : '60'} step="5" value={timerInput} onChange={e => setTimerInput(Number(e.target.value))}/><div className="duration-ticks"><span>5 мин</span><span>{timerMode === 'sleep' ? '2 часа' : '60 мин'}</span></div>{timer > 0 && <div className="timer-running"><span>Осталось</span><b>{timeLabel}</b><button onClick={() => setTimer(0)}>Остановить</button><button onClick={() => setTimer(timerInput * 60)}>Сбросить</button></div>}<button className="primary-action" onClick={startTimer}>{timer ? 'Перезапустить таймер' : 'Запустить таймер'}</button><span className="modal-footnote">По завершении звук плавно затихнет</span></div></div>}
    {saveOpen && <div className="modal-backdrop" onClick={() => setSaveOpen(false)}><div className="modal small-modal" role="dialog" aria-modal="true" aria-labelledby="save-heading" onClick={e => e.stopPropagation()}><button className="modal-close" onClick={() => setSaveOpen(false)} aria-label="Закрыть"><X size={18}/></button><div className="modal-icon"><Bookmark size={18}/></div><span className="section-overline">ВАША КОЛЛЕКЦИЯ</span><h2 id="save-heading">Сохранить микс</h2><p>Вернитесь к этой атмосфере в любое время.</p><label className="input-label" htmlFor="mix-name">Название микса</label><input id="mix-name" className="text-input" autoFocus value={saveName} maxLength={40} onChange={e => setSaveName(e.target.value)} onKeyDown={e => e.key === 'Enter' && saveMix()}/><button className="primary-action" disabled={!saveName.trim()} onClick={saveMix}>Сохранить</button></div></div>}
    {settingsOpen && <div className="modal-backdrop" onClick={() => setSettingsOpen(false)}><div className="modal small-modal" role="dialog" aria-modal="true" aria-labelledby="settings-heading" onClick={e => e.stopPropagation()}><button className="modal-close" onClick={() => setSettingsOpen(false)} aria-label="Закрыть"><X size={18}/></button><div className="modal-icon"><Settings2 size={18}/></div><span className="section-overline">ПОД ВАШ КОМФОРТ</span><h2 id="settings-heading">Настройки</h2><p>Настройте, как звучит завершение таймера.</p><label className="duration-label">Плавное затухание <b>{fadeSeconds} сек</b></label><input className="duration-range" type="range" min="4" max="30" step="2" value={fadeSeconds} onChange={e => setFadeSeconds(Number(e.target.value))}/><div className="duration-ticks"><span>4 сек</span><span>30 сек</span></div><div className="setting-note"><Check size={16}/> Настройки сохраняются автоматически</div><button className="primary-action" onClick={() => setSettingsOpen(false)}>Готово</button></div></div>}
    {toast && <div className="toast" role="status"><span><Check size={15}/></span>{toast}</div>}
  </div>;
}
