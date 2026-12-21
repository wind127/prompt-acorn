# Quick capture benchmark

On Windows 11 x64 (build 22631), a Ryzen 5 4600H and Electron 45.8.2, all 100 prepared prompts reached SQLite and focus returned to the source window. This measurement covers a resident app. The timer starts when the registered Ctrl+Alt+Space callback runs.

| Measured interval | Median | 95th percentile | Slowest | Target |
| --- | ---: | ---: | ---: | --- |
| Until the capture window has focus and accepts input | 28.96 ms | 38.68 ms | 65.86 ms | p95 ≤ 300 ms |
| Through entering prepared text, saving and returning focus | 46.47 ms | 60.40 ms | 89.72 ms | All ≤ 5,000 ms |

## Run it on Windows

Install the development dependencies, build the app, then use Python 3 to run the isolated desktop harness.

```powershell
npm ci
npm run build
python scripts/hotkey.py
```

The Python wrapper creates a private Windows desktop and a fresh profile in `work`. It never switches to that desktop. The test records each invocation in `samples.json` and reports nearest-rank percentiles in `summary.json`.

## How it works

1. Register the actual Electron shortcut. Attempt to switch to an occupied combination. Verify that the original shortcut stays registered.
2. Focus a synthetic source window. Invoke the registered callback, then check the quick window's visibility, focus, active text area and read-only state.
3. Insert a prepared English and Chinese sentence, send Ctrl+Enter directly to the capture renderer and wait for the source window to regain focus. Check the most recent entry against the exact sentence after stopping the timer.
4. Simulate a composing key event and verify that it does not submit the draft. Press Escape and confirm no new row appears.

## What changed

An early run wrote the first entry, but hiding the capture window alone left the source unfocused on the isolated desktop. The app now remembers the source window and requests a focus transfer before hiding. The test passed after this change.

The two windows in the timing test belong to the same Electron application. The test excludes cold startup, physical key delivery, human typing time, real IME candidate selection and cross-process focus transfer. The isolated desktop returned no system foreground window when tested with a second process. The benchmark does not claim cross-process results.

For another application, PromptAcorn keeps a Windows handle and thread ID in memory while the capture window is open. A hidden or reassigned target is skipped. Unit tests model those conditions with a substitute Windows API. The operating system can [decline a foreground change](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setforegroundwindow). If native focus support is unavailable, Windows chooses the next window.

<details>
<summary>100 observations from December 21, 2026, rounded to hundredths of a millisecond</summary>

```csv
sample,input_ms,round_trip_ms
1,20.70,89.72
2,27.46,43.88
3,28.96,43.97
4,34.23,48.53
5,34.86,49.25
6,42.45,57.05
7,43.65,58.44
8,42.14,58.35
9,35.92,52.81
10,38.12,58.05
11,38.33,58.80
12,28.01,46.79
13,28.83,50.12
14,35.54,56.78
15,20.16,49.81
16,28.63,39.25
17,28.49,43.64
18,21.60,41.27
19,20.55,35.92
20,21.96,39.24
21,23.52,45.77
22,29.05,54.54
23,28.61,53.19
24,65.86,78.23
25,30.39,44.37
26,27.11,44.43
27,36.20,59.53
28,29.38,44.16
29,27.09,43.50
30,23.92,36.48
31,23.58,37.72
32,18.36,37.05
33,29.42,44.44
34,26.06,39.04
35,27.51,40.96
36,31.89,61.85
37,21.78,34.58
38,24.72,39.88
39,30.19,44.18
40,26.80,43.45
41,21.92,38.53
42,34.72,50.15
43,37.53,56.40
44,31.43,47.58
45,35.07,52.67
46,31.08,47.69
47,36.78,54.36
48,34.87,53.57
49,33.75,51.69
50,31.48,46.27
51,31.14,46.73
52,23.09,42.16
53,28.94,45.61
54,35.40,54.62
55,22.17,37.58
56,23.14,40.97
57,29.96,52.73
58,38.68,54.19
59,36.89,63.19
60,30.72,57.58
61,24.90,42.05
62,31.20,47.60
63,32.75,47.28
64,32.53,46.71
65,26.07,42.02
66,31.12,52.36
67,28.34,46.49
68,33.07,50.03
69,28.38,43.47
70,34.55,50.31
71,34.99,51.59
72,18.55,34.19
73,33.24,46.42
74,17.26,55.52
75,29.43,44.35
76,17.11,32.23
77,18.09,35.18
78,34.37,47.12
79,24.58,41.19
80,26.19,39.40
81,20.33,38.97
82,29.35,44.03
83,31.99,46.47
84,26.73,44.99
85,22.87,45.10
86,24.06,38.41
87,28.60,45.73
88,24.26,41.04
89,25.22,40.16
90,28.07,43.03
91,29.61,48.03
92,22.59,43.89
93,34.23,66.65
94,29.55,52.29
95,30.42,54.67
96,25.80,60.02
97,44.24,60.40
98,21.82,51.90
99,30.95,47.04
100,23.71,44.04
```

</details>
