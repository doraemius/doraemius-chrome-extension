// One stylesheet for the side panel and for exported report files.
export const REPORT_CSS = `
:root{color-scheme:light dark;--bg:#fff;--fg:#1d1f24;--muted:#6b7080;--line:#e3e5ea;--accent:#2f6fde;--chip:#eef2fb;--warn:#fff6e0;--alert:#fdeceb;--ok:#e9f7ee}
@media (prefers-color-scheme:dark){:root{--bg:#17181c;--fg:#e8e9ec;--muted:#9a9fae;--line:#2c2e35;--accent:#7aa6ff;--chip:#232838;--warn:#3a3220;--alert:#3d2424;--ok:#1f3326}}
*{box-sizing:border-box}
body{margin:0;font:14px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans","Noto Sans CJK TC","PingFang TC","Hiragino Sans",sans-serif;background:var(--bg);color:var(--fg)}
body.export{max-width:900px;margin:0 auto;padding:24px}
a{color:var(--accent)}
h1{font-size:18px;margin:0 0 4px;line-height:1.3;word-break:break-word}
.muted{color:var(--muted)}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;word-break:break-all}
.rep-head{padding:12px 0 8px;border-bottom:1px solid var(--line);margin-bottom:8px}
.rep-head p{margin:0;font-size:12px;word-break:break-all}
.sec{border-bottom:1px solid var(--line);padding:6px 0}
.sec>summary{cursor:pointer;font-weight:600;padding:4px 0}
.sec-body{padding:4px 0 8px}
.kv{display:grid;grid-template-columns:max-content 1fr;gap:2px 12px;margin:4px 0}
.kv dt{color:var(--muted)}.kv dd{margin:0}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.chip{display:inline-block;background:var(--chip);border-radius:12px;padding:1px 8px;margin:2px 0}
.chip small{color:var(--muted)}
.summary li{margin-bottom:6px}
.outline{list-style:none;padding:0;margin:0}
.outline li{padding:1px 0}.outline .lvl2{padding-left:12px}.outline .lvl3{padding-left:24px}.outline .lvl4,.outline .lvl5,.outline .lvl6{padding-left:36px;font-size:13px}
.scroll{overflow-x:auto}
table{border-collapse:collapse;font-size:12px;margin:4px 0}
th,td{border:1px solid var(--line);padding:3px 6px;text-align:left;vertical-align:top}
th{background:var(--chip)}
.tbl{margin-bottom:12px}
h3{font-size:13px;margin:10px 0 4px}
.signals{list-style:none;padding:0;margin:0}.signals li{padding:6px 8px;margin:4px 0;border-radius:6px;border-left:4px solid var(--line)}
.sig-high{background:var(--alert);border-left-color:#c0392b!important}.sig-medium{background:var(--warn);border-left-color:#d68910!important}
.warn{background:var(--warn);padding:6px 10px;border-radius:6px;margin:8px 0}.warn p{margin:2px 0}
.alert{background:var(--alert);padding:6px 10px;border-radius:6px}
.ok{background:var(--ok);padding:6px 10px;border-radius:6px}
.actions{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}
.actions.top{margin:8px 0 4px}
button{font:inherit;font-size:13px;padding:4px 10px;border:1px solid var(--line);border-radius:6px;background:var(--chip);color:var(--fg);cursor:pointer}
button:hover{border-color:var(--accent)}
button.primary{background:var(--accent);color:#fff;border-color:var(--accent)}
button.small{font-size:11px;padding:1px 6px}
.group ul,.dup,.sec-body>ul{margin:4px 0;padding-left:18px}
.group li,.dup li{margin-bottom:4px;word-break:break-word}
.dup{border-left:3px solid var(--accent)}
footer{margin-top:24px;font-size:12px}
`;
