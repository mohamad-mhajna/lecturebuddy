# 001 Token source file, one red, recorder on tokens
TOUCHES-DS: public/tokens.css (new source of truth), public/style.css, public/app.js
Problem: DS-2a red ×29, B-1 red ×1. Tokens were defined inside style.css and the recorder block (style.css:83–102) used raw cool greys (#111, #1a1a1d, #6b6b73, #7a7a82, #8a8a92, #9a9aa2, #F3F3F6, #fff) outside the warm palette, plus a second red (#E5402F next to --rec #C2382A). app.js:206 painted the waveform with #141418.
Target: tokens.css holds every colour. --rec = #E5402F (the logo red, one red only), --rec-soft = #FDEEEC, --on-ink = #FFFFFF. Recorder: text → var(--text), date/placeholder/state → var(--muted), hover fill → var(--raised), pill bg → var(--card). Canvas reads --text and --muted with getComputedStyle.
Steps: 1 move :root to tokens.css, link it before style.css. 2 replace raw values as above. 3 canvas colours from CSS.
Scope: no layout changes.
Verify: detector shows no B-1/DS-2a; screenshot recorder idle/recording/paused.
