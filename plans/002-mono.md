# 002 Monospace only for code; plain numerals
TOUCHES-DS: --mono usage, body numerals
Problem: KR-19 — .timer (style.css:88), .t time chips (157), .key-row input (126) use JetBrains Mono. TY-1 — body sets font-variant-numeric: tabular-nums (26).
Target: all three use var(--sans). body uses default numerals. .timer keeps tabular-nums only so the running clock does not shake (ST-4). <code> keeps mono.
Verify: timer digits do not shift width while running.
