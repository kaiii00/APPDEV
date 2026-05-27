import { useEffect, useState, useRef, useCallback } from "react";
import SockJS from "sockjs-client";
import { Client } from "@stomp/stompjs";
import "./Chat.css";

const CHUNK_SIZE = 32 * 1024;
function fmtSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
function nowTime() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true });
}

const THEMES = {
  // App themes (UI look is mostly driven by Chat.css using data-theme selectors)
  light: {
    appBg: "#F3F6FB",
    nav: "#FFFFFF",
    list: "#FFFFFF",
    chat: "#FFFFFF",
    header: "#FFFFFF",
    inputArea: "#E8F1FF",
    msgOwn: "#2F80ED",
    msgOther: "#EAF1FF",
    textPrimary: "#1F2937",
    textSecondary: "#6B7280",
    border: "#E5E7EB",
    activeItem: "#EEF5FF",
    activeBorder: "#2F80ED",
    hover: "#F1F5F9",
    tabActive: "#2F80ED",
    sys: "#EFF3F8",
    sysText: "#94A3B8",
    inputBg: "rgba(255,255,255,0.8)",
    navIcon: "#6B7280",
    navActive: "#2F80ED",
    navActiveBg: "#EEF5FF",
  },
  // Dark + purple accent (matches your new screenshot vibe)
  dark: {
    appBg: "#0B1020",
    nav: "#121A2F",
    list: "#121A2F",
    chat: "#0E1629",
    header: "#121A2F",
    inputArea: "#0E1629",
    msgOwn: "#5B5CE6",
    msgOther: "#1A2440",
    textPrimary: "#E7ECF6",
    textSecondary: "#9AA6C1",
    border: "rgba(255,255,255,0.08)",
    activeItem: "rgba(91,92,230,0.16)",
    activeBorder: "#5B5CE6",
    hover: "rgba(255,255,255,0.06)",
    tabActive: "#B9B7FF",
    sys: "rgba(255,255,255,0.06)",
    sysText: "#A9B4CE",
    inputBg: "rgba(18,26,47,0.75)",
    navIcon: "#9AA6C1",
    navActive: "#B9B7FF",
    navActiveBg: "rgba(91,92,230,0.16)",
  },
};
const THEME_META = {
  light: { label: "Light", dot: "#2F80ED" },
  dark: { label: "Dark", dot: "#5B5CE6" },
  
};

function ThemeBackground({ theme }) {
  const canvasRef = useRef(null);
  const animRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let w = canvas.width = canvas.offsetWidth;
    let h = canvas.height = canvas.offsetHeight;
    const resize = () => { w = canvas.width = canvas.offsetWidth; h = canvas.height = canvas.offsetHeight; };
    window.addEventListener("resize", resize);
    const cfgs = {
      light: { count: 16, color: "rgba(124,58,237,", speed: .25, sz: [4, 14], op: [.03, .08] },
      dark: { count: 22, color: "rgba(167,139,250,", speed: .2, sz: [3, 10], op: [.04, .12] },
      
    };
    const c = cfgs[theme] || cfgs.light;
    const ps = Array.from({ length: c.count }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      r: c.sz[0] + Math.random() * (c.sz[1] - c.sz[0]),
      vx: (Math.random() - .5) * c.speed, vy: (Math.random() - .5) * c.speed,
      op: c.op[0] + Math.random() * (c.op[1] - c.op[0]),
      phase: Math.random() * Math.PI * 2, ps: .004 + Math.random() * .008,
    }));
    let t = 0;
    const draw = () => {
      ctx.clearRect(0, 0, w, h); t++;
      ps.forEach(p => {
        p.x += p.vx; p.y += p.vy;
        if (p.x < -p.r) p.x = w + p.r; if (p.x > w + p.r) p.x = -p.r;
        if (p.y < -p.r) p.y = h + p.r; if (p.y > h + p.r) p.y = -p.r;
        const op = p.op * (.8 + .2 * Math.sin(t * p.ps + p.phase));
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `${c.color}${op})`; ctx.fill();
      });
      animRef.current = requestAnimationFrame(draw);
    };
    draw();
    return () => { cancelAnimationFrame(animRef.current); window.removeEventListener("resize", resize); };
  }, [theme]);
  return <canvas ref={canvasRef} className="theme-bg-canvas" />;
}

function Lightbox({ items, startIndex, onClose }) {
  const [idx, setIdx] = useState(startIndex);
  const item = items[idx];
  useEffect(() => {
    const fn = e => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setIdx(i => Math.min(i + 1, items.length - 1));
      if (e.key === "ArrowLeft") setIdx(i => Math.max(i - 1, 0));
    };
    window.addEventListener("keydown", fn); return () => window.removeEventListener("keydown", fn);
  }, [items.length, onClose]);
  if (!item) return null;
  return (
    <div className="lightbox-overlay" onClick={onClose}>
      <button className="lightbox-close" onClick={onClose}><svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg></button>
      {idx > 0 && <button className="lightbox-nav lightbox-nav--prev" onClick={e => { e.stopPropagation(); setIdx(i => i - 1); }}><svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg></button>}
      <div onClick={e => e.stopPropagation()}>
        {item.type === "IMAGE" ? <img className="lightbox-img" src={item.mediaUrl} alt="" /> : <video className="lightbox-video" src={item.mediaUrl} controls autoPlay />}
      </div>
      {idx < items.length - 1 && <button className="lightbox-nav lightbox-nav--next" onClick={e => { e.stopPropagation(); setIdx(i => i + 1); }}><svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg></button>}
      <span className="lightbox-counter">{idx + 1} / {items.length}</span>
    </div>
  );
}

const ALL_EMOJIS = ["😀","😂","😭","😤","🥰","😱","❤️","🙏","🤣","😊","🥳","😜","🤩","😇","😏","🙄","💀","🤯","😬","🤗","😆","😋","🤭"];
function InputEmojiPicker({ onSelect, onClose }) {
  const ref = useRef();
  useEffect(() => { const fn = e => { if (ref.current && !ref.current.contains(e.target)) onClose(); }; document.addEventListener("mousedown", fn); return () => document.removeEventListener("mousedown", fn); }, [onClose]);
  return (
    <div ref={ref} className="emoji-picker">
      <p className="emoji-picker-label">Emoji</p>
      <div className="emoji-grid">{ALL_EMOJIS.map(e => <button key={e} className="emoji-btn-item" onClick={() => onSelect(e)}>{e}</button>)}</div>
    </div>
  );
}

const PALETTE = ["#7C3AED","#2563EB","#059669","#DC2626","#D97706","#DB2777","#0891B2","#65A30D"];
function Avatar({ src, name, size = 40, online = false }) {
  const bg = PALETTE[(name?.charCodeAt(0) || 0) % PALETTE.length];
  const dot = Math.max(8, Math.round(size * .24));
  return (
    <div className="avatar-wrap" style={{ width: size, height: size, minWidth: size }}>
      <div className="avatar-circle" style={{ width: size, height: size, background: bg, fontSize: Math.round(size * .4) }}>
        {src ? <img src={src} alt={name} /> : (name?.charAt(0).toUpperCase() || "?")}
      </div>
      {online && <span className="avatar-online-dot" style={{ width: dot, height: dot }} />}
    </div>
  );
}

function FileIcon({ name, isOwn }) {
  const ext = (name || "").split(".").pop().toLowerCase();
  const clr = ext === "pdf" ? "#EF4444" : (ext === "docx" || ext === "doc") ? "#2563EB" : "#059669";
  return (
    <div className={`file-icon file-icon--${isOwn ? "own" : "other"}`}>
      <svg width="20" height="20" fill="none" stroke={isOwn ? "#fff" : clr} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
        <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" /><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" />
      </svg>
    </div>
  );
}

function DeliveryIcon({ status, color }) {
  if (status === "sending") return <span className="sending-label">Sending…</span>;
  if (status === "sent") return <span className="delivery-icon" title="Sent"><svg width="13" height="13" fill="none" stroke={color || "#9CA3AF"} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg></span>;
  if (status === "delivered") return <span className="delivery-icon" title="Delivered"><svg width="18" height="13" fill="none" stroke="#7C3AED" viewBox="0 0 30 22"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M1 12l5 5L16 6" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 12l5 5L27 6" /></svg></span>;
  return null;
}

function JoinScreen({ onJoin }) {
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState(null);
  const fileRef = useRef();

  return (
    <div className="join-screen">
      <div className="join-layout">
        {/* Left column */}
        <div className="join-left">
          <div className="join-brand">
            <div className="join-brand-icon">
              <svg width="18" height="18" fill="none" stroke="rgba(160,150,255,0.9)" strokeWidth="1.8" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
            </div>
            <span className="join-brand-name">Convex</span>
          </div>

          <div className="join-hero">
            <h1>Join the<br /><span>conversation</span></h1>
            <p>A real-time space to connect, share, and collaborate with people who matter.</p>
            <div className="join-members-peek">
              {["A","B","C","D"].map((l, i) => (
                <div key={i} className={`peek-av peek-av--${i}`}>{l}</div>
              ))}
              <span className="peek-count"><span className="peek-online-dot" />12 online now</span>
            </div>
          </div>
        </div>

        {/* Right column */}
        <div className="join-right">
          <div className="join-eyebrow">set up profile</div>

          <div className="join-avatar-zone" onClick={() => fileRef.current.click()}>
            <div className="join-av-circle">
              {avatar
                ? <img src={avatar} alt="p" />
                : <svg width="20" height="20" fill="none" stroke="rgba(160,150,255,0.5)" strokeWidth="1.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
              }
              <div className="join-av-plus">+</div>
            </div>
            <div className="join-av-text">
              <p>Profile photo</p>
              <p>Optional — click to upload</p>
            </div>
          </div>
          <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }}
            onChange={e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = ev => setAvatar(ev.target.result); r.readAsDataURL(f); }} />

          <div className="join-field-label">Display name</div>
          <input
            className="join-field-input"
            placeholder="What should others call you?"
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => e.key === "Enter" && name.trim() && onJoin(name.trim(), avatar)}
          />

          <button className="join-cta-btn" disabled={!name.trim()} onClick={() => onJoin(name.trim(), avatar)}>
            Enter chat <span className="join-cta-arrow">→</span>
          </button>

          <div className="join-divider-or"><span>or</span></div>
          <button className="join-guest-btn" onClick={() => onJoin("Guest", null)}>Continue as guest</button>

          <p className="join-footer-note">By joining you agree to keep conversations respectful.</p>
        </div>
      </div>
    </div>
  );
}

function ProfileModal({ me, members, messages, connected, onClose, onUpdateAvatar }) {
  const myMsgs = messages.filter(m => m.sender === me?.name && m.type === "CHAT");
  const allMedia = messages.filter(m => m.type === "IMAGE" || m.type === "VIDEO");
  const fileRef = useRef(); const [lightbox, setLightbox] = useState(null);
  return (
    <div className="profile-overlay" onClick={onClose}>
      <div className="profile-card" onClick={e => e.stopPropagation()}>
        <div className="profile-banner">
          <div className="profile-banner-orb1" /><div className="profile-banner-orb2" /><div className="profile-banner-orb3" />
          <button className="profile-banner-close" onClick={onClose}><svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg></button>
        </div>
        <div className="profile-body">
          <div className="profile-avatar-outer">
            <div className="profile-avatar-img" onClick={() => fileRef.current.click()}>
              {me?.avatar ? <img src={me.avatar} alt="me" /> : <div className="profile-avatar-initials">{me?.name?.charAt(0).toUpperCase()}</div>}
            </div>
            <div className="profile-avatar-edit-badge" onClick={() => fileRef.current.click()}><svg width="13" height="13" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M15.232 5.232l3.536 3.536M9 13l6.5-6.5a2 2 0 012.828 2.828L11.828 15.828a2 2 0 01-2.828 0L9 13zm-2 6h10" /></svg></div>
            <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = ev => onUpdateAvatar(ev.target.result); r.readAsDataURL(f); }} />
          </div>
          <div className="profile-name-row">
            <h2 className="profile-display-name">{me?.name}</h2>
            <div className={`profile-status-pill profile-status-pill--${connected ? "online" : "offline"}`}><span className={`status-dot status-dot--${connected ? "online" : "error"}`} />{connected ? "Online" : "Offline"}</div>
          </div>
          <p className="profile-role-text">Member of Public Channel</p>
          <div className="profile-stats-row">
            {[{ label: "My Msgs", value: myMsgs.length }, { label: "Media", value: allMedia.length }, { label: "Members", value: members.length }].map(s => (
              <div key={s.label} className="profile-stat-card"><p className="profile-stat-num">{s.value}</p><p className="profile-stat-label">{s.label}</p></div>
            ))}
          </div>
          {allMedia.length > 0 && (
            <>
              <div className="profile-divider" />
              <div className="profile-media-head"><span className="profile-media-title">Shared Media ({allMedia.length})</span></div>
              <div className="profile-media-grid">{allMedia.map((m, i) => <div key={i} className="profile-media-thumb" onClick={() => setLightbox(i)}>{m.type === "IMAGE" ? <img src={m.mediaUrl} alt="" /> : <video src={m.mediaUrl} />}<div className="profile-media-thumb-overlay"><svg width="22" height="22" fill="none" stroke="#fff" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg></div></div>)}</div>
            </>
          )}
          <button className="profile-done-btn" onClick={onClose}>Close Profile</button>
        </div>
      </div>
      {lightbox !== null && <Lightbox items={allMedia} startIndex={lightbox} onClose={() => setLightbox(null)} />}
    </div>
  );
}

function MediaGallery({ messages, onClose }) {
  const media = messages.filter(m => m.type === "IMAGE" || m.type === "VIDEO");
  const [lb, setLb] = useState(null);
  return (
    <div className="media-gallery">
      <div className="media-gallery-header">
        <button className="media-back-btn" onClick={onClose}><svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg></button>
        <h2 className="media-gallery-title">Shared Media ({media.length})</h2>
      </div>
      {media.length === 0
        ? <div className="media-gallery-empty"><svg width="48" height="48" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg><span>No media shared yet</span></div>
        : <><div className="media-gallery-grid">{media.map((m, i) => <div key={i} className="media-thumb" onClick={() => setLb(i)}>{m.type === "IMAGE" ? <img src={m.mediaUrl} alt="" /> : <video src={m.mediaUrl} />}<div className="media-thumb-sender">{m.sender}</div></div>)}</div>{lb !== null && <Lightbox items={media} startIndex={lb} onClose={() => setLb(null)} />}</>
      }
    </div>
  );
}

function SettingsPanel({ settings, onChange, onClearHistory, onClose }) {
  return (
    <div className="settings-overlay" onClick={onClose}>
      <div className="settings-card" onClick={e => e.stopPropagation()}>
        <div className="settings-header"><h2>⚙️ Settings</h2><button className="settings-close-btn" onClick={onClose}><svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg></button></div>
        <div className="settings-body">
          <div className="settings-section">
            <p className="settings-section-title">Appearance</p>
            <div className="setting-row" style={{ flexDirection: "column", alignItems: "flex-start", gap: 10 }}>
              <div><div className="setting-label">Theme</div><div className="setting-sub">Pick your colour scheme</div></div>
              <div className="theme-grid">{Object.entries(THEME_META).map(([key, meta]) => <div key={key} className={`theme-swatch${settings.theme === key ? " active" : ""}`} onClick={() => onChange("theme", key)}><div className="theme-swatch-dot" style={{ background: meta.dot }} /><span className="theme-swatch-label">{meta.label}</span><div className="theme-swatch-check"><svg width="9" height="9" fill="none" stroke="#fff" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg></div></div>)}</div>
            </div>
            <div className="setting-row"><div><div className="setting-label">Compact mode</div><div className="setting-sub">Reduce spacing</div></div><label className="toggle"><input type="checkbox" checked={settings.compact} onChange={e => onChange("compact", e.target.checked)} /><div className="toggle-track" /><div className="toggle-thumb" /></label></div>
            <div className="setting-row" style={{ flexDirection: "column", alignItems: "flex-start", gap: 8 }}><div><div className="setting-label">Font size: {settings.fontSize}px</div><div className="setting-sub">Adjust message text size</div></div><input type="range" min={11} max={18} step={1} value={settings.fontSize} onChange={e => onChange("fontSize", Number(e.target.value))} className="font-slider" style={{ width: "100%" }} /></div>
          </div>
          <div className="settings-section">
            <p className="settings-section-title">Chat</p>
            <div className="setting-row"><div><div className="setting-label">Enter to send</div><div className="setting-sub">Shift+Enter for newline</div></div><label className="toggle"><input type="checkbox" checked={settings.enterToSend} onChange={e => onChange("enterToSend", e.target.checked)} /><div className="toggle-track" /><div className="toggle-thumb" /></label></div>
            <div className="setting-row"><div><div className="setting-label">Show timestamps</div><div className="setting-sub">Display send time</div></div><label className="toggle"><input type="checkbox" checked={settings.showTimestamps} onChange={e => onChange("showTimestamps", e.target.checked)} /><div className="toggle-track" /><div className="toggle-thumb" /></label></div>
            <div className="setting-row"><div><div className="setting-label">Show avatars</div></div><label className="toggle"><input type="checkbox" checked={settings.showAvatars} onChange={e => onChange("showAvatars", e.target.checked)} /><div className="toggle-track" /><div className="toggle-thumb" /></label></div>
          </div>
          <div className="settings-section">
            <p className="settings-section-title">Privacy</p>
            <div className="setting-row"><div><div className="setting-label">Clear chat history</div></div><button className="settings-danger-btn" onClick={() => { onClearHistory(); onClose(); }}>Clear History</button></div>
          </div>
        </div>
      </div>
    </div>
  );
}

const DEFAULT_SETTINGS = { theme: "dark", compact: false, fontSize: 13, enterToSend: true, showTimestamps: true, showAvatars: true };

export default function Chat() {
  const [me, setMe] = useState(null);
  const [joined, setJoined] = useState(false);
  const [connected, setConnected] = useState(false);
  const [messages, setMessages] = useState([]);
  const [members, setMembers] = useState([]);
  const [search, setSearch] = useState("");
  const [selectedMember, setSelectedMember] = useState(null);
  const [input, setInput] = useState("");
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [showInputEmoji, setShowInputEmoji] = useState(false);
  const [showMedia, setShowMedia] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [themeFlash, setThemeFlash] = useState(false);

  const chunkBuffer = useRef({});
  const clientRef = useRef(null);
  const endRef = useRef(null);
  const fileInputRef = useRef(null);
  const mediaInputRef = useRef(null);
  const msgIdRef = useRef(0);
  const sentChunkIds = useRef(new Set());

  const T = THEMES[settings.theme];

  const selectedProfile = selectedMember
    || members.find(m => m.name !== me?.name && m.online)
    || members.find(m => m.name !== me?.name)
    || (me ? { name: me.name, avatar: me.avatar, online: connected } : null);

  useEffect(() => {
    // If a selected member disappears, fall back to another available profile.
    if (!selectedMember) return;
    const stillThere = members.find(m => m.name === selectedMember.name);
    if (!stillThere) setSelectedMember(null);
  }, [members, selectedMember]);

  const changeSetting = useCallback((key, val) => {
    if (key === "theme") { setThemeFlash(true); setTimeout(() => setThemeFlash(false), 600); }
    setSettings(prev => ({ ...prev, [key]: val }));
  }, []);

  useEffect(() => {
    if (!joined || !me) return;
    const client = new Client({
      webSocketFactory: () => new SockJS("http://localhost:8080/ws"),
      reconnectDelay: 3000,
      onConnect: () => {
        setConnected(true);
        client.subscribe("/topic/channel1", frame => {
          const body = JSON.parse(frame.body);

          if (body.type === "CHUNK") {
            const { chunkId, chunkIndex, chunkTotal, data, sender, senderAvatar, mediaType, fileName, fileSize } = body;
            const isOwn = sentChunkIds.current.has(chunkId);
            if (!chunkBuffer.current[chunkId]) {
              chunkBuffer.current[chunkId] = { parts: new Array(chunkTotal), receivedCount: 0, total: chunkTotal, sender, senderAvatar, mediaType, fileName, fileSize };
            }
            const buf = chunkBuffer.current[chunkId];
            if (buf.parts[chunkIndex] === undefined) { buf.parts[chunkIndex] = data; buf.receivedCount++; }
            if (buf.receivedCount === buf.total) {
              const full = buf.parts.join("");
              const mt = buf.mediaType === "image" ? "IMAGE" : buf.mediaType === "video" ? "VIDEO" : "FILE";
              setMessages(prev => {
                const pi = prev.findIndex(m => m._chunkId === chunkId);
                const lr = pi >= 0 ? prev[pi]._localRef : `chunk-${chunkId}`;
                const a = { _id: pi >= 0 ? prev[pi]._id : ++msgIdRef.current, _chunkId: chunkId, _localRef: lr, sender: buf.sender, senderAvatar: buf.senderAvatar, type: mt, mediaUrl: full, fileName: buf.fileName, fileSize: buf.fileSize, timestamp: nowTime(), deliveryStatus: buf.sender === me?.name ? "sent" : undefined };
                if (pi >= 0) { const u = [...prev]; u[pi] = a; return u; }
                if (!isOwn) return [...prev, a];
                return prev;
              });
              delete chunkBuffer.current[chunkId];
              sentChunkIds.current.delete(chunkId);
            }
            return;
          }

          if (body.type === "CHAT" && body.sender === me?.name) return;

          const nm = { ...body, _id: ++msgIdRef.current, _localRef: `in-${Date.now()}-${Math.random()}`, timestamp: body.timestamp || nowTime() };
          setMessages(prev => [...prev, nm]);

          if (body.type === "JOIN") setMembers(prev => prev.find(m => m.name === body.sender) ? prev : [...prev, { name: body.sender, avatar: body.senderAvatar, online: true }]);
          if (body.type === "LEAVE") setMembers(prev => prev.map(m => m.name === body.sender ? { ...m, online: false } : m));
        });

        client.publish({ destination: "/app/chat", body: JSON.stringify({ sender: me.name, senderAvatar: me.avatar, content: "joined the chat", type: "JOIN" }) });
        setMessages(prev => prev.map(m => m.sender === me.name && m.deliveryStatus === "sent" ? { ...m, deliveryStatus: "delivered" } : m));
      },
      onDisconnect: () => { setConnected(false); setMembers(prev => prev.map(m => ({ ...m, online: false }))); },
    });
    client.activate();
    clientRef.current = client;
    return () => {
      try { client.publish({ destination: "/app/chat", body: JSON.stringify({ sender: me.name, content: "", type: "LEAVE" }) }); } catch (_) {}
      client.deactivate();
    };
  }, [joined, me]); // eslint-disable-line

  useEffect(() => {
    if (members.filter(m => m.online && m.name !== me?.name).length > 0)
      setMessages(prev => prev.map(m => m.sender === me?.name && m.deliveryStatus === "sent" ? { ...m, deliveryStatus: "delivered" } : m));
  }, [members]); // eslint-disable-line

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const sendMsg = () => {
    if (!clientRef.current?.connected || !input.trim()) return;
    const id = ++msgIdRef.current; const lr = `msg-${id}-${Date.now()}`; const ts = nowTime();
    const payload = { sender: me.name, senderAvatar: me.avatar, content: input, type: "CHAT", timestamp: ts };
    clientRef.current.publish({ destination: "/app/chat", body: JSON.stringify(payload) });
    setMessages(prev => [...prev, { ...payload, _id: id, _localRef: lr, deliveryStatus: "sent" }]);
    setInput("");
  };

  const handleFileInput = (e, kind) => {
    const file = e.target.files[0]; if (!file) return;
    const isImg = file.type.startsWith("image/"); const isVid = file.type.startsWith("video/");
    if (kind === "media" && !isImg && !isVid) return;
    if (kind === "file" && (isImg || isVid)) return;
    if (isVid && file.size > 20 * 1024 * 1024);
    const mt = isImg ? "image" : isVid ? "video" : "file";
    const id = ++msgIdRef.current; const lr = `media-${id}-${Date.now()}`; const ts = nowTime();
    const reader = new FileReader();
    reader.onload = ev => {
      const du = ev.target.result;
      const cid = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      sentChunkIds.current.add(cid);
      setMessages(prev => [...prev, { _id: id, _chunkId: cid, _localRef: lr, sender: me.name, senderAvatar: me.avatar, type: isImg ? "IMAGE" : isVid ? "VIDEO" : "FILE", mediaUrl: du, fileName: file.name, fileSize: fmtSize(file.size), timestamp: ts, deliveryStatus: "sending" }]);
      (async () => {
        const total = Math.ceil(du.length / CHUNK_SIZE);
        for (let i = 0; i < total; i++) {
          await new Promise(r => setTimeout(r, 30));
          clientRef.current.publish({ destination: "/app/chat", body: JSON.stringify({ sender: me.name, senderAvatar: me.avatar, type: "CHUNK", chunkId: cid, chunkIndex: i, chunkTotal: total, mediaType: mt, data: du.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE), fileName: file.name, fileSize: fmtSize(file.size) }) });
        }
        setTimeout(() => setMessages(prev => prev.map(m => m._id === id && m.deliveryStatus === "sending" ? { ...m, deliveryStatus: "sent" } : m)), 300);
      })();
    };
    reader.readAsDataURL(file); e.target.value = "";
  };

  if (!joined) return <JoinScreen onJoin={(n, a) => { setMe({ name: n, avatar: a }); setJoined(true); }} />;

  const sp = settings.compact ? 6 : 14;

  return (
    <div className={`app-root${themeFlash ? " theme-flash" : ""}`} data-theme={settings.theme} style={{ background: T.appBg }}>
      <ThemeBackground theme={settings.theme} />

      <div className="app-frame" style={{ borderColor: T.border }}>

        {/* MEMBERS LIST (left) */}
        <div className="members-list" style={{ background: T.list, borderRightColor: T.border }}>
          <div className="members-header" style={{ borderBottomColor: T.border }}>
            <div className="members-header-top">
              <div className="members-me">
                <Avatar name={me?.name} src={me?.avatar} size={42} online={connected} />
                <div className="members-me-meta">
                  <div className="members-me-name" style={{ color: T.textPrimary }}>{me?.name}</div>
                  <div className="members-me-sub" style={{ color: T.textSecondary }}>Senior Developer</div>
                </div>
              </div>
              <button className="members-edit-btn" title="Edit profile" onClick={() => setShowProfile(true)}>
                <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 20h9" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M16.5 3.5a2.121 2.121 0 113 3L7 19l-4 1 1-4 12.5-12.5z" />
                </svg>
              </button>
            </div>
            <div className="members-search">
              <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search Here..." />
            </div>
          </div>

          <div className="members-scroll">
            {/* Primary conversation (this demo is a shared channel) */}
            <div className="channel-item" style={{ background: T.activeItem, borderLeftColor: T.activeBorder }}>
              <div className="channel-icon"><svg width="22" height="22" fill="none" stroke="#fff" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg></div>
              <div className="channel-meta">
                <div className="channel-meta-row">
                  <span className="channel-name" style={{ color: T.textPrimary }}>Public Channel</span>
                  <span className="channel-time" style={{ color: T.textSecondary }}>{messages.length > 0 ? messages[messages.length - 1].timestamp || "" : ""}</span>
                </div>
                <p className="channel-preview" style={{ color: T.textSecondary }}>
                  {messages.length > 0
                    ? `${messages[messages.length - 1].sender}: ${messages[messages.length - 1].type === "IMAGE" ? "photo" : messages[messages.length - 1].type === "VIDEO" ? "video" : messages[messages.length - 1].type === "FILE" ? "file" : (messages[messages.length - 1].content?.substring(0, 28) || "")}`
                    : "No messages yet"}
                </p>
              </div>
              <div className="channel-badge">{Math.min(9, members.filter(m => m.online && m.name !== me?.name).length)}</div>
            </div>

            {members
              .filter(m => m.name !== me?.name)
              .filter(m => (search.trim() ? m.name.toLowerCase().includes(search.trim().toLowerCase()) : true))
              .map((m, i) => {
                const active = selectedProfile?.name === m.name;
                return (
                  <div
                    key={i}
                    className={`member-item${active ? " active" : ""}`}
                    onClick={() => setSelectedMember(m)}
                    style={active ? { background: T.activeItem } : undefined}
                  >
                    <Avatar name={m.name} src={m.avatar} size={46} online={m.online} />
                    <div className="member-meta">
                      <div className="member-name-row">
                        <span className="member-name" style={{ color: T.textPrimary }}>{m.name}</span>
                        {m.online && <span className="member-online-badge">•</span>}
                      </div>
                      <p className="member-status" style={{ color: T.textSecondary }}>
                        {m.online ? "Active now" : "Offline"}
                      </p>
                    </div>
                    <div className="member-time" style={{ color: T.textSecondary }}>10:35</div>
                  </div>
                );
              })}
          </div>
        </div>

        {/* CHAT AREA (center) */}
        <div className="chat-area" style={{ background: T.chat, borderRight: `1px solid ${T.border}` }}>
          <div className="chat-topbar" style={{ background: T.header, borderBottomColor: T.border }}>
            <div className="topbar-user">
              <Avatar name={selectedProfile?.name || "Public"} src={selectedProfile?.avatar} size={40} online={!!selectedProfile?.online} />
              <div>
                <p className="topbar-channel-name" style={{ color: T.textPrimary }}>{selectedProfile?.name || "Public Channel"}</p>
                <p className="topbar-channel-status" style={{ color: T.textSecondary }}>
                  <span className={`status-dot status-dot--${selectedProfile?.online ? "online" : "offline"}`} />
                  {selectedProfile?.online ? "Active now" : "Offline"}
                </p>
              </div>
            </div>
            <div className="topbar-spacer" />
            <button className="topbar-icon-btn" title="Search" style={{ color: T.textSecondary }}>
              <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
            </button>
            <button className="topbar-icon-btn" title="Favorite" style={{ color: T.textSecondary }}>
              <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" /></svg>
            </button>
            <button className="topbar-icon-btn" title="Notifications" style={{ color: T.textSecondary }}>
              <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0 1 18 14.158V11a6.002 6.002 0 0 0-4-5.659V5a2 2 0 1 0-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 17v1a3 3 0 0 0 6 0v-1" />
              </svg>
            </button>
            <button className="topbar-icon-btn" title="Settings" onClick={() => setShowSettings(true)} style={{ color: T.textSecondary }}>
              <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c0 .67.39 1.28 1 1.51.31.12.65.18 1 .18H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
            </button>
          </div>

          {/* MESSAGES */}
          <div className="messages-scroll">
          {messages.length === 0 && (
            <div className="empty-chat" style={{ color: T.textSecondary }}>
              <svg width="56" height="56" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>
              <p>No messages yet — say hi! 👋</p>
            </div>
          )}

          {messages.map((msg, idx) => {
            const isOwn = msg.sender === me?.name;

            if (msg.type === "JOIN" || msg.type === "LEAVE") return (
              <div key={idx} className="sys-msg">
                <span className="sys-msg-pill" style={{ background: T.sys, color: T.sysText }}>{msg.sender} {msg.type === "JOIN" ? "joined the chat 👋" : "left the chat"}</span>
              </div>
            );

            return (
              <div key={msg._id || idx} className={`msg-row msg-row--${isOwn ? "own" : "other"}`} style={{ marginBottom: sp, alignItems: "flex-start" }}>
                {!isOwn && settings.showAvatars && (
                  <Avatar name={msg.sender} src={msg.senderAvatar} size={36} online={members.find(m => m.name === msg.sender)?.online} />
                )}

                <div className={`msg-col msg-col--${isOwn ? "own" : "other"}`}>
                  {!isOwn && <span className="msg-sender-name" style={{ color: T.textSecondary }}>{msg.sender}</span>}

                  <div className={["msg-bubble", `msg-bubble--${isOwn ? "own" : "other"}`, msg.type === "IMAGE" || msg.type === "VIDEO" || msg.type === "FILE" ? "msg-bubble--media" : "", msg.deliveryStatus === "sending" ? "msg-bubble--sending" : ""].join(" ")}
                    style={{ fontSize: settings.fontSize, ...(isOwn ? { background: T.msgOwn } : { background: T.msgOther, color: T.textPrimary, border: `1px solid ${T.border}` }) }}>
                    {msg.type === "IMAGE" && msg.mediaUrl && <img src={msg.mediaUrl} alt="shared" onClick={() => window.open(msg.mediaUrl, "_blank")} />}
                    {msg.type === "VIDEO" && msg.mediaUrl && <video src={msg.mediaUrl} controls />}
                    {msg.type === "FILE" && msg.mediaUrl && (
                      <a href={msg.mediaUrl} download={msg.fileName} className={`file-attachment file-attachment--${isOwn ? "own" : "other"}`}>
                        <FileIcon name={msg.fileName} isOwn={isOwn} />
                        <div className="file-info">
                          <div className="file-name" style={{ color: isOwn ? "#fff" : T.textPrimary }}>{msg.fileName}</div>
                          <div className="file-size">{msg.fileSize}</div>
                        </div>
                      </a>
                    )}
                    {msg.content && (
                      <span style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", display: msg.type === "IMAGE" || msg.type === "VIDEO" || msg.type === "FILE" ? "block" : "inline", padding: msg.type === "IMAGE" || msg.type === "VIDEO" || msg.type === "FILE" ? "4px 6px 2px" : 0 }}>
                        {msg.content}
                      </span>
                    )}
                  </div>

                  {settings.showTimestamps && (
                    <div className="msg-meta">
                      <span className="msg-timestamp" style={{ color: T.textSecondary }}>{msg.timestamp}</span>
                      {isOwn && <DeliveryIcon status={msg.deliveryStatus} color={T.textSecondary} />}
                    </div>
                  )}
                </div>

                {isOwn && settings.showAvatars && <Avatar name={msg.sender} src={msg.senderAvatar} size={36} online={true} />}
              </div>
            );
          })}
          <div ref={endRef} />
          </div>

          {/* INPUT BAR */}
          <div className="input-bar" style={{ background: T.inputArea, borderTopColor: T.border }}>
            <div className="input-inner" style={{ background: T.inputBg, borderColor: T.border }}>

              {/* MIC (visual only, to match the reference) */}
              <button className="ibar-btn ibar-btn--mic" title="Voice">
                <span style={{ color: "#2F80ED" }}>
                  <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 1v0a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 10v1a7 7 0 0 1-14 0v-1" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 18v4" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 22h8" />
                  </svg>
                </span>
              </button>

              {/* Text input */}
              <input
                className="input-text"
                placeholder="Write Something..."
                value={input}
                style={{ color: T.textPrimary, fontSize: settings.fontSize }}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => { if (settings.enterToSend && e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMsg(); } }}
              />

              {/* PAPERCLIP — File attach */}
              <button className="ibar-btn ibar-btn--file" title="Attach file" onClick={() => fileInputRef.current.click()}>
                <span style={{ color: "#2F80ED" }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21.44 11.05l-9.19 9.19a5 5 0 01-7.07-7.07l10.6-10.6a3.5 3.5 0 014.95 4.95l-10.6 10.6a2 2 0 11-2.83-2.83l9.19-9.19" />
                  </svg>
                </span>
              </button>
              <input ref={fileInputRef} type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.csv,application/*" style={{ display: "none" }} onChange={e => handleFileInput(e, "file")} />

              {/* IMAGE/VIDEO upload */}
              <button className="ibar-btn ibar-btn--media" title="Image / Video" onClick={() => mediaInputRef.current.click()}>
                <span style={{ color: "#2F80ED" }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                    <circle cx="8.5" cy="8.5" r="1.5" />
                    <path d="M21 15l-5-5L5 21" />
                  </svg>
                </span>
              </button>
              <input ref={mediaInputRef} type="file" accept="image/*,video/*" style={{ display: "none" }} onChange={e => handleFileInput(e, "media")} />

              {/* Emoji picker */}
              <div className="emoji-wrapper">
                <button className="ibar-btn ibar-btn--emoji" title="Emoji" onClick={() => setShowInputEmoji(v => !v)}>
                  <span style={{ color: "#2F80ED" }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10" />
                      <circle cx="9" cy="10" r="1.2" fill="currentColor" stroke="none" />
                      <circle cx="15" cy="10" r="1.2" fill="currentColor" stroke="none" />
                      <path d="M8 15s1.5 2 4 2 4-2 4-2" />
                    </svg>
                  </span>
                </button>
                {showInputEmoji && <InputEmojiPicker onSelect={e => { setInput(p => p + e); setShowInputEmoji(false); }} onClose={() => setShowInputEmoji(false)} />}
              </div>

              {/* Send */}
              <button className="send-btn" onClick={sendMsg} disabled={!input.trim()} aria-label="Send">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                </svg>
              </button>
            </div>
          </div>

          {showMedia && <MediaGallery messages={messages} onClose={() => setShowMedia(false)} />}
        </div>

        {/* INFO PANEL (right) */}
        <div className="info-panel" style={{ background: T.list, borderLeftColor: T.border }}>
          <div className="info-search">
            <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0 1 14 0z" /></svg>
            <input placeholder="Search Here..." />
          </div>

          <div className="info-card">
            <div className="info-avatar">
              <Avatar name={selectedProfile?.name} src={selectedProfile?.avatar} size={92} online={!!selectedProfile?.online} />
            </div>
            <div className="info-name" style={{ color: T.textPrimary }}>{selectedProfile?.name || "—"}</div>
            <div className="info-role" style={{ color: T.textSecondary }}>Junior Developer</div>

            <div className="info-actions">
              <button className="info-action-btn" title="Chat">
                <span className="info-action-ic">
                  <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>
                </span>
                <span>Chat</span>
              </button>
              <button className="info-action-btn" title="Video Call">
                <span className="info-action-ic">
                  <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0 1 21 8.618v6.764a1 1 0 0 1-1.447.894L15 14M4 6h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z" /></svg>
                </span>
                <span>Video Call</span>
              </button>
            </div>

            <div className="info-links">
              <button className="info-link-btn">View Friends</button>
              <button className="info-link-btn">Add to Favorites</button>
            </div>

            <div className="info-attachments">
              <div className="info-attachments-title" style={{ color: T.textPrimary }}>Attachments</div>
              <div className="info-attachments-grid">
                {[
                  { k: "PDF", label: "PDF", icon: "📄" },
                  { k: "VIDEO", label: "VIDEO", icon: "🎬" },
                  { k: "MP3", label: "MP3", icon: "🎵" },
                  { k: "IMAGE", label: "IMAGE", icon: "🖼️" },
                ].map(a => (
                  <button key={a.k} className="att-tile">
                    <span className="att-ic">{a.icon}</span>
                    <span className="att-lbl">{a.label}</span>
                  </button>
                ))}
              </div>
              <button className="info-viewall">View All</button>
            </div>
          </div>
        </div>

      </div>

      {showProfile && <ProfileModal me={me} members={members} messages={messages} connected={connected} onUpdateAvatar={av => setMe(prev => ({ ...prev, avatar: av }))} onClose={() => { setShowProfile(false); }} />}
      {showSettings && <SettingsPanel settings={settings} onChange={changeSetting} onClearHistory={() => setMessages([])} onClose={() => { setShowSettings(false); }} />}
    </div>
  );
}
